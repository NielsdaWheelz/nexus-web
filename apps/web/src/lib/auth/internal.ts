// fastapi's internal auth endpoints: handoff codes and extension sessions.
// a rejected/absent code is null. unavailable dependencies throw AuthUnavailable
// so one-use redemption can distinguish an outage from a spent handoff.
import "server-only";

import { WIRE_HEADER } from "@/lib/api/client";
import type { SuccessJson } from "@/lib/api/wire";
import { WIRE_REVISION, type paths } from "@/lib/api/wire.gen";
import { createRandomId } from "@/lib/createRandomId";
import { getEnv } from "@/lib/env";
import { AuthUnavailable, type Tokens } from "@/lib/supabase/auth";

type AuthPath = "/auth/handoff-codes" | "/auth/handoff-codes/consume" | "/auth/extension-sessions";
type Post<Path extends AuthPath> = paths[Path]["post"];
type Body<Path extends AuthPath> = Post<Path> extends {
  requestBody: { content: { "application/json": infer Input } };
} ? Input : null;

async function post<Path extends AuthPath>(
  path: Path,
  body: Body<Path>,
  { accessToken, requestId }: { accessToken?: string; requestId?: string } = {},
): Promise<SuccessJson<Post<Path>> | null> {
  const { fastApiBaseUrl, internalSecret } = getEnv().internalApi;
  try {
    const response = await fetch(`${fastApiBaseUrl}${path}`, {
      method: "POST",
      headers: {
        "X-Request-ID": requestId ?? createRandomId(),
        [WIRE_HEADER]: String(WIRE_REVISION),
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(internalSecret ? { "X-Nexus-Internal": internalSecret } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(5_000),
    });
    if (response.status >= 500) throw new AuthUnavailable();
    if (!response.ok) return null;
    // justify-type-assertion: the same-deploy API validates this route's success body.
    return await response.json() as SuccessJson<Post<Path>>;
  } catch (error) {
    if (error instanceof TypeError || (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name))) throw new AuthUnavailable();
    throw error;
  }
}

// a single-use code bound to the native verifier's challenge (64 hex).
export async function mintHandoffCode(
  tokens: Tokens,
  challenge: string,
): Promise<string | null> {
  const reply = await post(
    "/auth/handoff-codes",
    {
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      challenge,
    },
    { accessToken: tokens.accessToken },
  );
  return reply?.data.code ?? null;
}

// expired, spent and wrong-verifier codes are one outcome (nothing leaks which).
export async function consumeHandoffCode(
  code: string,
  verifier: string,
): Promise<Tokens | null> {
  const reply = await post("/auth/handoff-codes/consume", { code, verifier });
  return reply && { accessToken: reply.data.access_token, refreshToken: reply.data.refresh_token };
}

// the extension's bearer for this viewer; requestId is echoed to the extension
// on failure.
export async function createExtensionSession(
  accessToken: string,
  requestId: string,
): Promise<string | null> {
  try {
    const reply = await post("/auth/extension-sessions", null, { accessToken, requestId });
    return reply?.data.token || null;
  } catch (error) {
    if (!(error instanceof AuthUnavailable)) throw error;
    return null;
  }
}
