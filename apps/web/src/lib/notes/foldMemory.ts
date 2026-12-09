import type {AuthoredStore} from "@nexus/authored/types";
import {updateDeviceWork} from "@/lib/authored/deviceWork";
import type {Line} from "@/components/feedback/stage";

export interface FoldMemory {
  get(parent_ref: string, link_id: string): boolean | undefined;
  set(parent_ref: string, link_id: string, open: boolean): void;
}

export async function openFoldMemory(store: AuthoredStore, fail: (fact: Line) => void): Promise<FoldMemory> {
  const kept = new Map((await store.deviceRows("fold", {prefix: ""})).map(row => {
    const body = JSON.parse(row.body) as {open: boolean};
    return [row.key, body.open] as const;
  }));
  const writes = new Map<string, Promise<void>>();
  return {
    get: (parent_ref, link_id) => kept.get(`${parent_ref}/${link_id}`),
    set(parent_ref, link_id, open) {
      const key = `${parent_ref}/${link_id}`;
      kept.set(key, open);
      const write = (writes.get(key) ?? Promise.resolve()).then(async () => {
        await updateDeviceWork(store, "fold", key, () => ({value: {open}, status: "clean"}));
      }).catch(() => fail({fact: "couldn’t keep that fold."})).finally(() => {
        if (writes.get(key) === write) writes.delete(key);
      });
      writes.set(key, write);
    },
  };
}
