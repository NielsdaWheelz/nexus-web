"use client";

import { useContext, useEffect, useRef, useState, type ComponentProps } from "react";
import type { ApiJson } from "@/lib/api/wire";
import { apiFetch, isApiError, type ApiError } from "@/lib/api/client";
import { modeledApiError, useFailedReadRepair, useThrowLater } from "@/lib/api/serverState";
import { Fact, Failed } from "@/components/feedback/Fact";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import { useAuthoredQuery } from "@/lib/notes/hooks";
import { isAuthoredStorageFailure } from "@/lib/notes/runtime";
import { authoredItem } from "@/lib/notes/presentation";
import { resolveResourceItem, type ResourceItem } from "@/lib/resources/items";
import { sourceTargetFromHref } from "@/lib/resources/sourceTarget";
import { resolvePaneRouteModel } from "@/lib/panes/paneRouteModel";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import {PreparedResourcesContext} from "@/lib/resources/preparedResources";
import ResourceBody from "./ResourceBody";
import ResourceQuotation from "./ResourceQuotation";

/** Matching capture evidence keeps its occurrence owner; unavailable responses own the whole item. */
function replaceExcerptBody(subject: ResourceItem, projected: ResourceItem): ResourceItem {
  if (projected.missing || projected.preview.body.kind !== "passage" || projected.preview.body.capture_revision === null) return projected;
  return { ...subject, label: projected.label, preview: { ...subject.preview, body: projected.preview.body } };
}

type ExcerptRecovery = { kind: "CaptureRefused" } | { kind: "Failed"; error: ApiError };

/** Retry keeps the admitted capture; only explicit reload accepts a newer one. A settled read
 * replaces its recovery outcome; choosing current evidence clears any prior failure. */
function useFullExcerpt(observed: ResourceItem) {
  const [subject, setSubject] = useState(observed);
  const local = subject.authored_by_viewer && /^(highlight|passage_anchor):/u.test(subject.ref);
  const body = subject.preview.body;
  const readingRef = observed.preview.body.kind === "passage" ? observed.preview.body.reading_ref : null;
  const query = useAuthoredQuery(local && body.kind === "passage" ? { kind: "excerpt", ref: subject.ref, reading_ref: readingRef } : null);
  const [request, setRequest] = useState<{ mode: "Capture" | "Reload"; attempt: number }>({ mode: "Capture", attempt: 0 });
  const [remote, setRemote] = useState<{ item: ResourceItem | null; recovery: ExcerptRecovery | null; pending: boolean }>({ item: null, recovery: null, pending: !local });
  const fail = useThrowLater();
  useEffect(() => {
    if (local || body.kind !== "passage" || body.capture_revision === null) return;
    const captureRevision = body.capture_revision;
    const controller = new AbortController();
    setRemote(previous => ({ ...previous, pending: true }));
    const load = async () => {
      if (request.mode === "Reload") return resolveResourceItem(subject.ref, controller.signal, readingRef);
      const parameters = new URLSearchParams({ excerpt_mode: "full", expected_capture_revision: captureRevision });
      if (readingRef !== null) parameters.set("reading_media_id", readingRef.replace(/^media:/u, ""));
      return (await apiFetch<ApiJson<"/resource-items/{resource_ref}", "get">>(`/api/resource-items/${encodeURIComponent(subject.ref)}?${parameters}`, { signal: controller.signal, cache: "no-store" })).data;
    };
    void load().then(projected => {
      if (controller.signal.aborted) return;
      const replacement = replaceExcerptBody(subject, projected);
      if (request.mode === "Reload" && !replacement.missing && replacement.preview.body.kind === "passage" && replacement.preview.body.capture_revision !== null) {
        setSubject(replacement);
        setRequest(previous => ({ mode: "Capture", attempt: previous.attempt + 1 }));
        setRemote({ item: replacement, recovery: null, pending: true });
      } else setRemote({ item: replacement, recovery: null, pending: false });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (request.mode === "Capture" && isApiError(error) && error.code === "E_RESOURCE_CONFLICT") {
        setRemote(previous => ({ ...previous, recovery: { kind: "CaptureRefused" }, pending: false }));
        return;
      }
      const failure = modeledApiError(error, fail);
      if (failure) setRemote(previous => ({ ...previous, recovery: { kind: "Failed", error: failure }, pending: false }));
    });
    return () => controller.abort();
  }, [subject, local, body, readingRef, request, fail]);
  const resource = query.data?.rows[0]?.resource;
  const conflict = local && resource !== undefined && body.kind === "passage" && resource.capture_revision !== body.capture_revision;
  const full = local ? !conflict && resource?.excerpt ? replaceExcerptBody(subject, authoredItem(resource, readingRef, subject.activation.href)) : null : remote.item;
  const retry = () => {
    if (local) query.retry();
    else {
      setRemote(previous => ({ ...previous, pending: true }));
      setRequest(previous => ({ ...previous, attempt: previous.attempt + 1 }));
    }
  };
  const reload = () => {
    if (local) {
      if (resource) setSubject(replaceExcerptBody(subject, authoredItem(resource, readingRef, subject.activation.href)));
      query.retry();
    } else {
      setRemote(previous => ({ ...previous, pending: true }));
      setRequest(previous => ({ mode: "Reload", attempt: previous.attempt + 1 }));
    }
  };
  useFailedReadRepair(remote.recovery !== null, remote.pending, retry);
  // Before the reading's scope hydrates, absent and not yet read look alike: the preview stands, silent.
  return { item: full ?? subject, conflict, recovery: local ? null : remote.recovery, absent: local && query.data?.scope_available === true && (resource === undefined || resource.excerpt === null),
    query, pending: local ? query.pending : remote.pending, retry, reload };
}

function LoadedExcerpt({ item, quotation }: { item: ResourceItem; quotation: boolean }) {
  const loaded = useFullExcerpt(item);
  const source = loaded.query.data?.rows[0]?.resource;
  const { activation } = loaded.item;
  let quoted = loaded.item;
  // Keep the chosen address. Only its canonical local source can withdraw this action.
  if (quotation && source?.local_source_available === false && activation.kind === "route"
    && activation.href !== null && activation.field === null && activation.resource_ref === source.ref) {
    const target = sourceTargetFromHref(activation.href);
    const owner = resolvePaneRouteModel(activation.href).locator;
    if (target?.kind === "resource" && target.resource_ref === source.ref
      && owner?.kind === "resource_ref" && owner.ref === source.source_ref) {
      quoted = { ...quoted, activation: { ...activation, kind: "none", href: null, unavailable_reason: "source_unavailable" } };
    }
  }
  // A storage failure speaks only while nothing full has shown; a defect throws whenever it comes.
  if (loaded.query.error !== null && !isAuthoredStorageFailure(loaded.query.error)) throw loaded.query.error;
  return <>
    {loaded.query.data === null ? <AuthoredReadFailure error={loaded.query.error} pending={loaded.query.pending} retry={loaded.query.retry} noun="the full excerpt" /> : null}
    {loaded.recovery?.kind === "CaptureRefused" ? <Fact line={{ fact: "couldn’t load the full excerpt." }} verbs={[
      { label: "retry", commandKey: `Excerpt.retry:${item.ref}`, run: loaded.retry, busy: loaded.pending },
      { label: "show current excerpt", commandKey: `Excerpt.reload:${item.ref}`, run: loaded.reload, busy: loaded.pending },
    ]} /> : <>
      {loaded.recovery?.kind === "Failed" ? <Failed error={loaded.recovery.error} noun="full excerpts" retry={{ run: loaded.retry, busy: loaded.pending }} /> : null}
      {loaded.conflict ? <Fact line={{ fact: "this excerpt has changed." }} verbs={[{ label: "show new version", commandKey: `Excerpt.reload:${item.ref}`, run: loaded.reload, busy: loaded.pending }]} />
      : loaded.absent ? <Fact line={{ fact: "no excerpt here for this reading." }} />
        : quotation ? <ResourceQuotation item={quoted} /> : <ResourceBody body={loaded.item.preview.body} full />}
    </>}
  </>;
}

/** Full ordinary bodies query frozen authored evidence; historical bodies stay supplied. */
export function FullResourceBody({ item, historical = false }: { item: ResourceItem; historical?: boolean }) {
  const body = item.preview.body;
  const resources = useContext(PreparedResourcesContext);
  if (body.kind === "passage" && body.reading_ref === null && !historical) {
    const full = resources?.get(item.ref)?.full;
    if (full && full.captureRevision === body.capture_revision) return full.excerpt === null ? <p>excerpt unavailable in this reading.</p>
      : <ResourceBody body={{...body, excerpt: full.excerpt}} full/>;
  }
  return body.kind === "passage" && !historical && body.capture_revision !== null
    ? <LoadedExcerpt key={`${item.ref}:${body.capture_revision}:${body.reading_ref}`} item={item} quotation={false} />
    : <ResourceBody body={body} full />;
}

/** The one excerpt reader: the disclosure's dialog, also opened by the palette's `show excerpt` verb. */
export function ExcerptDialog({ item, onClose, returnFocusTo }: { item: ResourceItem; onClose: () => void; returnFocusTo: () => HTMLElement | null }) {
  return <Dialog open title="excerpt" onClose={onClose} returnFocusTo={returnFocusTo}>
    <LoadedExcerpt item={item} quotation />
    <Button type="button" onClick={onClose}>hide excerpt</Button>
  </Dialog>;
}

/** A sibling action, never a listbox option or part of resource activation. */
export default function ExcerptDisclosure({ item, returnFocus, triggerAttributes }: { item: ResourceItem | null; returnFocus?: () => HTMLElement | null; triggerAttributes?: Pick<ComponentProps<typeof Button>, "tabIndex" | "onFocus" | "onBlur" | "aria-label"> }) {
  const [opened, setOpened] = useState<ResourceItem | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const candidate = item?.preview.body.kind === "passage" && item.preview.body.capture_revision !== null ? item : null;
  if (candidate === null && opened === null) return null;
  return <span onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
    <Button {...triggerAttributes} ref={trigger} type="button" aria-expanded={opened !== null} onKeyDown={event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); }} onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); setOpened(value => value ? null : candidate); }}>
      {opened ? "hide excerpt" : "show excerpt"}
    </Button>
    {opened ? <ExcerptDialog item={opened} onClose={() => setOpened(null)} returnFocusTo={returnFocus ?? (() => trigger.current)} /> : null}
  </span>;
}
