"use client";

import type { ResourceProjection, WorkIndexItem } from "@nexus/authored/types";
import { useOptionalAuthoredStore } from "@/lib/authored/provider";
import { useAccountToday } from "@/lib/notes/accountDay";
import { useWritingRuntime } from "@/lib/notes/hooks";
import type { OutlineHistory } from "@/lib/notes/structure";
import { useInvokingWorkHistory } from "@/lib/notes/work";
import { usePaneWorkHistory } from "@/lib/panes/paneChrome";
import type { AuthoredResource } from "./authored";
import type { HereChoice, Thing } from "./subject";

export function isOwnedAuthoredResource(record: ResourceProjection): record is AuthoredResource {
  return record.visible && record.authored_by_viewer && record.kind !== "source";
}

export function useAuthoredThingReader(history?: OutlineHistory) {
  const store = useOptionalAuthoredStore();
  const writing = useWritingRuntime();
  const today = useAccountToday();
  const invoking = useInvokingWorkHistory();
  const pane = usePaneWorkHistory();
  return (record: ResourceProjection | WorkIndexItem | null) => {
    const local = record !== null && ("label" in record || isOwnedAuthoredResource(record)) ? record : null;
    return {
      owned: local !== null,
      thing(openAnnotation?: HereChoice["run"]): Thing {
        if (local === null) return { kind: "Ref" };
        const state = writing.snapshot();
        return { kind: "Authored", record: local, pending: state.error !== null && state.error_refs.includes(local.ref),
          today, history: history ?? invoking ?? pane, openAnnotation };
      },
      revalidate: () => store?.wake(),
    };
  };
}

export function useAuthoredThing(record: ResourceProjection | WorkIndexItem | null, history?: OutlineHistory) {
  return useAuthoredThingReader(history)(record);
}
