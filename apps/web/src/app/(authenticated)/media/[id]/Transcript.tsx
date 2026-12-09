"use client";
import { UNKNOWN_OUTCOME_REASON } from "@/lib/api/failure";

// Transcript admission, publisher notes, and the thin hosted playback binding.
// Only the small bindings observe the engine clock; the shared reader sees cue changes.
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type KeyboardEvent } from "react";
import { Hold, useOutcome, useResendFeedback } from "@/components/feedback/Feedback";
import { useActiveRegion } from "@/components/feedback/stage";
import { Fact } from "@/components/feedback/Fact";
import { StageAnchor } from "@/components/feedback/Slips";
import HtmlRenderer from "@/components/HtmlRenderer";
import YouTubeEmbedFrame, { isAllowedYoutubeEmbedUrl } from "@/components/media/YouTubeEmbedFrame";
import Button from "@/components/ui/Button";
import PaneSection from "@/components/ui/PaneSection";
import { apiFetch, isApiError, isRefusal, outcomeUnknown } from "@/lib/api/client";
import type { ApiJson } from "@/lib/api/wire";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import { registerActivityObserver } from "@/lib/consumption/capture";
import DocumentReaderView, { useReaderState, type DocumentReaderViewProps, type Reader } from "@/lib/documentReader/DocumentReader";
import { transcriptUnitAtTime } from "@/lib/documentReader/model";
import { activateReaderDestination } from "@/lib/documentReader/navigation";
import { workspaceTargetActivationIntent, type TargetActivationEvent } from "@/lib/ui/targetActivation";
import type { MediaDetail } from "@/lib/media/mediaDetail";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { usePlayerSession, usePlayerTimeline } from "@/lib/player/playerRuntime";
import styles from "./media.module.css";

/** Admission requests work; the mounted processing stream owns its subsequent state. A request
 * is idempotent (queued or running work answers as accepted), so an unknown outcome is held and
 * retried with the same press until the stream moves the state on. */
export function TranscriptState({ media, holdFocus }: {
  readonly media: MediaDetail;
  readonly holdFocus: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [unknown, setUnknown] = useState<number | null>(null);
  const [noCaptions, setNoCaptions] = useState(false);
  const { fail } = useOutcome();
  const speak = useActiveRegion();
  const resendFeedback = useResendFeedback();
  const owner = useRef<HTMLDivElement>(null);
  const active = useRef(speak);
  active.current = speak;
  useLayoutEffect(() => {
    const element = owner.current;
    return () => {
      if (active.current && element?.contains(document.activeElement)) holdFocus();
    };
  }, [holdFocus]);
  async function request() {
    if (busy) return;
    // The control becomes busy, then disappears at queued. The pane root survives both.
    if (active.current && owner.current?.contains(document.activeElement)) holdFocus();
    setBusy(true);
    try {
      await apiFetch<ApiJson<"/media/{media_id}/transcript/request", "post">>(
        `/api/media/${media.id}/transcript/request`,
        { method: "POST", body: JSON.stringify({ reason: "episode_open" }) },
      );
      setUnknown(null);
    } catch (error) {
      if (handleUnauthenticatedApiError(error)) return;
      if (isApiError(error) && error.code === "E_TRANSCRIPT_UNAVAILABLE") setNoCaptions(true);
      else if (isRefusal(error)) { fail(error, "couldn’t start transcription.", retry); }
      else if (outcomeUnknown(error)) setUnknown(attempt => (attempt ?? -1) + 1);
      else fail(error, "couldn’t start transcription.", retry);
    } finally {
      setBusy(false);
    }
  }
  const retry = { label: "retry", commandKey: "RetryTranscription", run: () => void request(), busy };
  const state = media.transcript_state;
  const requestable = !noCaptions && (state === "not_requested" || state === "failed_provider");
  return <div ref={owner}>
    {state === "not_requested" && requestable
      ? <Button aria-busy={busy} aria-disabled={busy} onClick={() => void request()}>transcribe</Button>
      : state === "failed_provider" && requestable ? <Fact line={{ fact: "couldn’t transcribe this episode." }} speak={speak} verbs={[retry]} />
      : <Fact speak={speak} line={{ fact: noCaptions ? "this video has no captions." : state === "queued" ? "transcript queued."
        : state === "running" ? "transcribing." : state === "unavailable" ? "no transcript is available for this episode." : "preparing the transcript." }} />}
    {unknown !== null && requestable ? <Hold id={`transcription:${media.id}`} attempt={unknown}
      {...resendFeedback({ line: { fact: "not sure transcription started.", reason: UNKNOWN_OUTCOME_REASON }, resend: retry })} /> : null}
  </div>;
}

/** Confirmed engine source time, projected only onto the displayed transcript publication. */
function useTranscriptPlayback(mediaId: string, reader: Reader, expectedKey: string | null) {
  const { state } = usePlayerSession();
  const { positionMs } = usePlayerTimeline();
  const doc = useReaderState(reader, (view) => view.document.status === "ready" ? view.document.doc : null);
  const loaded = state.kind === "Loaded" && state.source.descriptor.media_id === mediaId;
  const unit = loaded && !state.playbackFailed && doc?.kind === "text" && doc.format === "transcript"
    && (expectedKey === null || doc.transcriptNavigation?.key === expectedKey)
    ? transcriptUnitAtTime(doc.units, positionMs) : null;
  const identity = unit !== null && doc !== null ? doc.identity : null;
  const unitId = unit?.id ?? null;
  const warm = loaded && !state.playbackFailed && (state.phase === "Playing" || state.phase === "Buffering");
  const playback = useMemo(() => identity !== null && unitId !== null ? { identity, unit: unitId, warm } : null, [identity, unitId, warm]);
  return { loaded, playback };
}

const ReaderView = memo(DocumentReaderView);

/** Clock ticks stop here unless their covered cue changes. */
export function HostedReaderView({ mediaId, transcriptReaderKey, ...props }: Omit<DocumentReaderViewProps, "playback" | "brow"> & {
  readonly mediaId: string;
  readonly transcriptReaderKey: string | null;
}) {
  const { playback } = useTranscriptPlayback(mediaId, props.reader, transcriptReaderKey);
  const paneId = usePaneRuntime()?.paneId;
  const brow = useMemo(() => paneId ? <StageAnchor kind="Pane" paneId={paneId} /> : undefined, [paneId]);
  return <ReaderView {...props} playback={playback} brow={brow} />;
}

function PlaybackPosition({ mediaId, reader, transcriptReaderKey }: {
  readonly mediaId: string;
  readonly reader: Reader;
  readonly transcriptReaderKey: string | null;
}) {
  const { loaded, playback } = useTranscriptPlayback(mediaId, reader, transcriptReaderKey);
  const reasonId = useId();
  if (!loaded) return null;
  return <div>
    <Button disabled={playback === null} aria-describedby={playback === null ? reasonId : undefined}
      onClick={() => {
        if (playback !== null) void reader.inspect({ target: { kind: "point", point: { kind: "text", unit: playback.unit, offset: 0 } } });
      }}>
      show playback position
    </Button>
    {playback === null ? <span id={reasonId} className={styles.menuStatus}>no transcript at this time.</span> : null}
  </div>;
}

/** Show notes as html with their `m:ss` / `h:mm:ss` times as seek buttons. */
function showNotes(media: { readonly title: string; readonly description_html: string | null; readonly description_text: string | null }, hrefForTime: (ms: number) => string | null): string | null {
  const html =
    media.description_html?.trim() ||
    (media.description_text?.trim()
      ? media.description_text
          .split(/\r?\n+/)
          .filter((line) => line.trim())
          .map((line) => {
            const p = document.createElement("p");
            p.textContent = line.trim();
            return p.outerHTML;
          })
          .join("")
      : null);
  if (!html) return null;
  const root = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html").body.firstElementChild!;
  if (!root.textContent?.trim()) return null;
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    if (!node.parentElement?.closest("a,button")) texts.push(node as Text);
  for (const node of texts) {
    const parts = node.data.split(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/);
    if (parts.length === 1) continue;
    node.replaceWith(
      ...parts.map((part, index) => {
        if (index % 2 === 0) return part;
        const units = part.split(":").map(Number);
        const ms = units.reduce((total, unit) => total * 60 + unit, 0) * 1000;
        const href = hrefForTime(ms);
        const button = root.ownerDocument.createElement(href ? "a" : "button");
        if (button instanceof HTMLAnchorElement) { button.href = href!; button.dataset.workspaceRichTarget = "true"; }
        else button.type = "button";
        button.className = styles.seek;
        button.dataset.seekMs = String(ms);
        button.setAttribute("aria-label", `play ${media.title} at ${part}`);
        button.textContent = part;
        return button;
      }),
    );
  }
  return root.innerHTML;
}

/** One publisher-notes presenter for live and downloaded sources; documents stay with their source owner. */
export function PublisherNotes({ title, html, text = null, hrefForTime, onOpenTime }: {
  readonly title: string;
  readonly html: string | null;
  readonly text?: string | null;
  readonly hrefForTime: (ms: number) => string | null;
  readonly onOpenTime: (event: TargetActivationEvent, ms: number) => void;
}) {
  const notes = useMemo(() => showNotes({ title, description_html: html, description_text: text }, hrefForTime), [title, html, text, hrefForTime]);
  if (notes === null) return null;
  const activate = (event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
    const ms = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-seek-ms]")?.dataset.seekMs : null;
    if (ms !== null && ms !== undefined) onOpenTime(event, Number(ms));
  };
  return <PaneSection title="show notes" className={styles.showNotes} onClick={activate} onKeyDown={activate}>
    <HtmlRenderer htmlSanitized={notes} headingLevelOffset={2} className={styles.showNotesBody} />
  </PaneSection>;
}

/** Publisher notes remain expanded host content; video retains its embed behavior. */
export function TranscriptChrome({ media, connected, paneActive, videoAt, onSeek, reader, transcriptReaderKey }: {
  readonly connected: boolean;
  readonly media: MediaDetail;
  readonly paneActive: boolean;
  readonly videoAt: number | null;
  readonly onSeek: (ms: number) => void;
  readonly reader: Reader;
  readonly transcriptReaderKey: string | null;
}) {
  const identity = useReaderState(reader, (view) => view.document.status === "ready" ? view.document.doc.identity : null);
  const { say } = useOutcome();
  const speak = useActiveRegion();
  const openTime = (event: TargetActivationEvent, ms: number) => {
    const play = () => {
      const document = reader.getState().document;
      if (media.kind === "podcast_episode" && document.status === "ready" && document.doc.kind === "text") {
        const unit = transcriptUnitAtTime(document.doc.units, ms);
        if (unit !== null) reader.readFrom({ kind: "text", unit: unit.id, offset: 0 });
      }
      onSeek(ms);
    };
    if (identity !== null) {
      activateReaderDestination(reader, { source_identity: identity, target: { kind: "time", ms } }, event, play);
      return;
    }
    const activation = workspaceTargetActivationIntent(event);
    if (activation.kind === "Unowned") return;
    event.preventDefault();
    if (activation.kind === "Consume") return;
    if (activation.intent === "new_pane") say({ fact: "this timestamp can’t open in a new pane." });
    else play();
  };
  const [videoFailed, setVideoFailed] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const source = media.playback_source;
  const embed = connected && source?.kind === "external_video" && source.embed_url && isAllowedYoutubeEmbedUrl(source.embed_url) ? source.embed_url : null;
  // A visible, loaded video in the active pane is watching time.
  useEffect(() => {
    const iframe = frame.current;
    if (!iframe || !embed) return;
    const observation = (eligible: boolean) => ({
      deviceClass: window.matchMedia("(max-width: 768px)").matches ? ("Mobile" as const) : ("Desktop" as const),
      eligible,
    });
    const activity = registerActivityObserver(media.id, "Viewing", observation(false));
    let visible = false;
    const update = () =>
      activity.observe(
        observation(visible && paneActive && !videoFailed && document.visibilityState === "visible" && (document.hasFocus() || document.activeElement === iframe)),
      );
    const observer = new IntersectionObserver(([entry]) => {
      visible = (entry?.intersectionRatio ?? 0) >= 0.5;
      update();
    }, { threshold: [0, 0.5] });
    observer.observe(iframe);
    for (const [target, name] of [[document, "visibilitychange"], [window, "focus"], [window, "blur"]] as const)
      target.addEventListener(name, update);
    return () => {
      observer.disconnect();
      for (const [target, name] of [[document, "visibilitychange"], [window, "focus"], [window, "blur"]] as const)
        target.removeEventListener(name, update);
      activity.close();
    };
  }, [embed, media.id, paneActive, videoFailed]);

  return <div className={styles.transcriptChrome}>
    {media.kind === "video" ? embed && !videoFailed
      ? <YouTubeEmbedFrame ref={frame} embedUrl={embed} seekTargetMs={videoAt} className={styles.video} onError={() => setVideoFailed(true)} />
      : <Fact line={{ fact: connected ? "this video can’t play here." : "connect to play video." }} speak={speak} /> : null}
    {(media.kind === "video" || !media.playerDescriptor) && (source?.source_url || media.canonical_source_url) ?
      <a href={source?.source_url || media.canonical_source_url!} target="_blank" rel="noopener noreferrer" className={styles.textButton}>open in source</a> : null}
    {media.kind === "podcast_episode" && identity !== null ? <PlaybackPosition mediaId={media.id} reader={reader} transcriptReaderKey={transcriptReaderKey} /> : null}
    <PublisherNotes title={media.title} html={media.description_html} text={media.description_text}
      hrefForTime={ms => identity === null ? null : reader.navigation?.href({ source_identity: identity, target: { kind: "time", ms } }) ?? null}
      onOpenTime={openTime} />
  </div>;
}
