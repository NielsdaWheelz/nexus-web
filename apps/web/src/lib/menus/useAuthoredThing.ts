"use client";

import type { ResourceProjection, WorkIndexItem } from "@nexus/authored/types";
import { useOptionalAuthoredStore } from "@/lib/authored/provider";
import { useAccountToday } from "@/lib/notes/accountDay";
import { useWordsAtRisk, useWritingRuntime } from "@/lib/notes/hooks";
import type { OutlineHistory } from "@/lib/notes/structure";
import { useInvokingWorkHistory } from "@/lib/notes/work";
import { usePaneWorkHistory, type PaneMenu } from "@/lib/panes/paneChrome";
import { directLinkSource } from "@/lib/resourceGraph/links";
import type { AuthoredEditorBinding, AuthoredResource, AuthoredThing } from "./authored";
import type { Thing } from "./subject";

export function isOwnedAuthoredResource(record: ResourceProjection): record is AuthoredResource {
  return record.visible && record.authored_by_viewer && record.kind !== "source";
}

function useAuthoredMenuOwner(history: OutlineHistory | null) {
  const store = useOptionalAuthoredStore();
  const today = useAccountToday();
  return {
    thing(record: AuthoredResource | WorkIndexItem, pending: boolean, editor?: AuthoredEditorBinding): AuthoredThing {
      return { kind: "Authored", record, pending, today, history, editor };
    },
    revalidate: () => store?.wake(),
  };
}

export function useAuthoredThingReader(history?: OutlineHistory) {
  const writing = useWritingRuntime();
  const invoking = useInvokingWorkHistory();
  const pane = usePaneWorkHistory();
  const owner = useAuthoredMenuOwner(history ?? invoking ?? pane);
  return (record: ResourceProjection | WorkIndexItem | null) => {
    const local = record !== null && ("label" in record || isOwnedAuthoredResource(record)) ? record : null;
    return {
      owned: local !== null,
      thing(editor?: AuthoredEditorBinding): Thing {
        if (local === null) return { kind: "Ref" };
        const state = writing.snapshot();
        return owner.thing(local, state.error !== null && state.error_refs.includes(local.ref), editor);
      },
      revalidate: owner.revalidate,
    };
  };
}

export function useAuthoredThing(record: ResourceProjection | WorkIndexItem | null, history?: OutlineHistory) {
  return useAuthoredThingReader(history)(record);
}

export function useAuthoredPaneMenu(record: ResourceProjection | null, label: string, history: OutlineHistory | null): PaneMenu {
  const owner = useAuthoredMenuOwner(history);
  const pending = useWordsAtRisk(record ? [record.ref] : []);
  return {
    thing: record && isOwnedAuthoredResource(record) ? owner.thing(record, pending) : { kind: "Ref" },
    link: directLinkSource(record?.visible ? record.ref : null, label),
    here: [],
    revalidate: owner.revalidate,
  };
}
