export type PinRef = `media:${string}` | `x_capture:${string}`;
export type PinSelection = "publication" | "episode" | "transcript";
export interface PinKey {
  readonly ref: PinRef;
  readonly selection: PinSelection;
}

export interface PinHead {
  readonly edition: string;
  readonly overlay: string;
  readonly scope: string;
  readonly manifest_id: string;
}

export interface PinMember {
  readonly key: string;
  readonly role: string;
  readonly source: string;
  readonly coverage: "present" | "absent" | "external" | "unavailable";
  readonly mime: string | null;
  readonly byte_count: number | null;
  readonly digest: string | null;
}

export interface PinManifest extends PinKey, PinHead {
  readonly format: number;
  readonly account_id: string;
  readonly publication_identity: string | null;
  readonly title: string;
  readonly components: readonly PinMember[];
}

export interface PinRow extends PinKey {
  readonly intent_id: string;
  readonly title: string;
  readonly edition: string | null;
  readonly overlay: string | null;
  readonly scope: string | null;
  readonly manifest_id: string | null;
  readonly state: "queued" | "downloading" | "ready" | "partial" | "failed";
  readonly error: string | null;
}

export interface PinCheck extends PinKey {
  readonly status: "changed" | "unchanged" | "pending" | "withdrawn";
  readonly installed_scope_allowed: boolean | null;
  readonly head: PinHead | null;
}

export interface EditionLease {
  readonly id: string;
  readonly manifest: PinManifest;
  memberUrl(key: string): string;
  release(): void;
}

export const PIN_ROUTE = "/_nexus/device/pins/";

export function pinRoute(leaseId: string, edition: string): string {
  return `${PIN_ROUTE}${encodeURIComponent(leaseId)}/${encodeURIComponent(edition)}`;
}

export function pinSelection(kind: string): PinSelection {
  if (kind === "podcast_episode") return "episode";
  if (kind === "video") return "transcript";
  return "publication";
}

export const PIN_OPERATIONS = {
  Download: "pin", DownloadTranscript: "pin", RetryDownload: "retry_pin", RetryUpdate: "retry_pin",
  RetryMissing: "retry_pin", CancelDownload: "unpin", RemoveDownload: "unpin",
} as const;
export type PinVerb = keyof typeof PIN_OPERATIONS;
type NewPinVerb = "Download" | "DownloadTranscript";
export type PinOffer = {
  readonly selection: PinSelection;
  readonly reason: string | undefined;
  readonly waiting: boolean;
} & (
  | { readonly kind: NewPinVerb; readonly intentId: null }
  | { readonly kind: Exclude<PinVerb, NewPinVerb>; readonly intentId: string }
);

/** Entitlement admits a new download; a saved row alone identifies its local mutations. */
export function pinOffers({
  ref, rows, available, loading, online, busy, entitlement,
}: {
  readonly ref: PinRef;
  readonly rows: readonly PinRow[] | null;
  readonly available: boolean;
  readonly loading: boolean;
  readonly online: boolean;
  readonly busy: boolean;
  readonly entitlement: { readonly selection: PinSelection; readonly blocked: string | null } | null;
}): readonly PinOffer[] {
  const row = rows?.find(candidate => candidate.ref === ref);
  const busyReason = busy ? "in progress." : undefined;
  if (!row) {
    if (entitlement === null) return [];
    const { selection } = entitlement;
    const reason = busyReason ?? (loading ? "still loading." : !available ? "not available on this device."
      : entitlement.blocked ?? (online ? undefined : "needs a connection."));
    return [{ kind: selection === "transcript" ? "DownloadTranscript" : "Download",
      selection, intentId: null, reason, waiting: busy }];
  }
  const operands = { selection: row.selection, intentId: row.intent_id, reason: busyReason, waiting: busy };
  const offers: PinOffer[] = [];
  if (row.state === "failed") offers.push({ kind: row.manifest_id ? "RetryUpdate" : "RetryDownload", ...operands });
  else if (row.state === "partial") offers.push({ kind: "RetryMissing", ...operands });
  const kind = !row.manifest_id && (row.state === "downloading" || row.state === "queued") ? "CancelDownload" : "RemoveDownload";
  offers.push({ kind, ...operands });
  return offers;
}

export function validateManifest(manifest: PinManifest, accountId: string, key: PinKey, head: PinHead): void {
  if (manifest.format !== 1 || manifest.account_id !== accountId ||
      manifest.ref !== key.ref || manifest.selection !== key.selection ||
      manifest.manifest_id !== head.manifest_id || manifest.edition !== head.edition ||
      manifest.overlay !== head.overlay || manifest.scope !== head.scope)
    throw new Error("download manifest changed");
  const keys = new Set<string>();
  for (const member of manifest.components) {
    if (!/^[a-f0-9]{64}$/.test(member.key) || keys.has(member.key))
      throw new Error("invalid download member");
    keys.add(member.key);
    if (member.coverage === "present" && (
      member.digest === null || !/^[a-f0-9]{64}$/.test(member.digest) ||
      member.mime === null || member.byte_count === null ||
      !Number.isSafeInteger(member.byte_count) || member.byte_count < 0))
      throw new Error("invalid download bytes");
  }
}
