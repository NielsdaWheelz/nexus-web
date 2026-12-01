import type { AuthoredStore, DeviceLane, DeviceRow } from "@nexus/authored/types";

/** Each successful compare-and-swap changes the revision, including a local edit during upload. */
export async function updateDeviceWork<T>(
  store: AuthoredStore, lane: DeviceLane, key: string,
  change: (old: T | null) => { value: T; status: DeviceRow["status"] } | null,
): Promise<T | null> {
  for (;;) {
    const [row] = await store.deviceRows(lane, {key});
    const before: T | null = row ? JSON.parse(row.body) : null;
    const next = change(before);
    if (next === null) return before;
    const write = {body: JSON.stringify(next.value), status: next.status, revision: crypto.randomUUID()};
    if (await store.deviceChange(lane, key, row?.revision ?? null, write)) return next.value;
  }
}
