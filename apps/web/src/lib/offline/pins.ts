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
