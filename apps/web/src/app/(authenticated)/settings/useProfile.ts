"use client";

import { useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { useChangeStamp } from "@/lib/api/changes";
import { useServerValue, type Visit } from "@/lib/api/serverState";
import type { ApiJson } from "@/lib/api/wire";
import { usePaneReturnReady, type PaneVisitDataKey } from "@/lib/workspace/paneReturnMemento";

type Profile = ApiJson<"/me", "get">["data"];

/** Independent field replies can arrive after another field or its refetch. */
function newest(previous: Profile | null, next: Profile): Profile {
  if (previous === null || previous.user_id !== next.user_id) return next;
  return {
    ...next,
    ...(BigInt(previous.display_name_version) > BigInt(next.display_name_version) && { display_name: previous.display_name, display_name_version: previous.display_name_version }),
    ...(BigInt(previous.calendar_time_zone_version) > BigInt(next.calendar_time_zone_version) && { calendar_time_zone: previous.calendar_time_zone, calendar_time_zone_version: previous.calendar_time_zone_version }),
    ...(BigInt(previous.cards_new_per_day_version) > BigInt(next.cards_new_per_day_version) && { cards_new_per_day: previous.cards_new_per_day, cards_new_per_day_version: previous.cards_new_per_day_version }),
    ...(BigInt(previous.reading_brief_version) > BigInt(next.reading_brief_version) && { reading_brief: previous.reading_brief, reading_brief_version: previous.reading_brief_version }),
  };
}

/** A save's answer stands until a later /me read accepts a new generation. */
export function useProfile(visit: PaneVisitDataKey<Visit<Profile>>): {
  profile: Profile | null;
  failure: { error: unknown; retry(): void; retrying: boolean } | null;
  accept(profile: Profile): void;
  reload(): void;
} {
  const stamp = useChangeStamp("Chats");
  const account = useServerValue({
    key: "/me", stale: stamp, visit,
    load: async signal => (await apiFetch<ApiJson<"/me", "get">>("/api/me", { signal })).data,
  });
  const [saved, setSaved] = useState<{ profile: Profile; over: number } | null>(null);
  const read = useRef(account);
  read.current = account;
  usePaneReturnReady(account.status !== "loading");
  const reload = () => { void account.refetch(); };
  return {
    profile: account.status !== "ready" ? null : saved?.over === account.generation ? newest(account.data, saved.profile) : newest(saved?.profile ?? null, account.data),
    failure: account.status === "failed" ? { error: account.error, retry: reload, retrying: account.retrying } : null,
    accept: profile => {
      // Callers mount field owners only after the profile is ready.
      const current = read.current;
      if (current.status !== "ready") throw new Error("cannot accept a profile before its read is ready");
      setSaved(previous => ({ profile: newest(newest(previous?.profile ?? null, current.data), profile), over: current.generation }));
      reload();
    },
    reload,
  };
}
