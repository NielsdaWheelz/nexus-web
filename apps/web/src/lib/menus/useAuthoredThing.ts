"use client";

import type { ResourceProjection } from "@nexus/authored/types";
import { useOptionalAuthoredStore } from "@/lib/authored/provider";
import { useAccountToday } from "@/lib/notes/accountDay";
import { useWritingRuntime } from "@/lib/notes/hooks";
import { useInvokingWorkHistory } from "@/lib/notes/work";
import { usePaneWorkHistory } from "@/lib/panes/paneChrome";
import type { AuthoredThing } from "./authored";
import type { Thing } from "./subject";

function owned(record: ResourceProjection): record is AuthoredThing["record"] {
  return record.visible && record.authored_by_viewer && record.kind !== "source";
}

export function useAuthoredThing(record: ResourceProjection) {
  const store = useOptionalAuthoredStore();
  const writing = useWritingRuntime();
  const today = useAccountToday();
  const invoking = useInvokingWorkHistory();
  const pane = usePaneWorkHistory();
  const local = owned(record) ? record : null;
  return {
    owned: local !== null,
    thing(): Thing {
      if (local === null) return { kind: "Ref" };
      const state = writing.snapshot();
      return { kind: "Authored", record: local, pending: state.error !== null && state.error_refs.includes(local.ref), today, history: invoking ?? pane };
    },
    revalidate: () => store?.wake(),
  };
}
