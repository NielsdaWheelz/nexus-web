import { WIRE_REVISION } from "./wire.gen";
import { createRandomId } from "@/lib/createRandomId";

export const WIRE_HEADER = "X-Nexus-Wire";
export type StartedGet = ReturnType<typeof startGet>;

/** A document may start these GETs before the app module loads. The regular
 * caller owns decoding, account validation, errors and adoption of the result. */
export function startGet(path: `/api/${string}`, account: string | null, signal: AbortSignal) {
  const requestId = createRandomId();
  const headers = new Headers({[WIRE_HEADER]: String(WIRE_REVISION), "X-Request-ID": requestId});
  if (account !== null) headers.set("X-Nexus-Account",account);
  const response = fetch(path,{headers,signal,cache:"no-store"});
  void response.catch(() => {});
  return {path, account, wire: WIRE_REVISION, requestId, response};
}
