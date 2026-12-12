"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Announcement } from "@/components/feedback/Announcement";
import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import { ClipboardWriteUnavailableError } from "@/lib/ui/copyText";
import * as Icon from "@/lib/ui/icons";
import { Fact, Failed } from "@/components/feedback/Fact";
import { useOutcome } from "@/components/feedback/Feedback";
import { useActiveRegion, type Verbs } from "@/components/feedback/stage";
import { isRefusal } from "@/lib/api/client";
import Button from "@/components/ui/Button";
import { MarkdownMessage, TextPreview } from "./MarkdownMessage";
import type { Schema } from "@/lib/api/wire";
import { sourceEntries, type SourceEntry } from "@/lib/chat/sources";
import { suppressSelectionActivation } from "@/lib/ui/targetActivation";
import { useLiveReferenceLink } from "./LiveReference";
import type { CitationPassages } from "@/lib/chat/markdownPassages";
import ContextualActionMenu from "@/components/resources/ContextualActionMenu";
import {directLinkSource} from "@/lib/resourceGraph/links";
import { useFailedReadRepair } from "@/lib/api/serverState";
import { cancelTurn, chooseTurnPermission, readTurn, reconcileTurn, startFreshTurn } from "@/lib/chat/commands";
import { openRunTail } from "@/lib/chat/stream";
import { emptyLive, foldLive, type Live } from "@/lib/chat/runTail";
import { liveText, turnFace, type Stop, type TurnNotice } from "@/lib/chat/turnFace";
import { readFailureOf, type Turn } from "@/lib/chat/wire";
import { truncateText } from "@/lib/display/format";
import type { ActionDescriptor } from "@/lib/ui/actionDescriptor";
import { canonicalResourceRef } from "@/lib/sharing/targets";
import AssistantTrust from "./AssistantTrust";
import MessageDetails from "./MessageDetails";
import ReferenceFigure from "./ReferenceFigure";
import styles from "./ChatSurface.module.css";
import inspection from "./messageInspection.module.css";

/** Tailing paints one pending turn. A terminal read alone adopts its final text,
 * citations, trust trail and capabilities; stream loss never implies failure. */
export default function ChatTurn({ turn, retried, passage, refresh, onInspect, onRetry, retryBlocked, day, imprint, retry, time, inlineAttachments, citationPassages, onReadTurn, onRevealReferences }: {
  turn: Turn;
  passage: { messageId: string; start: number; end: number } | null;
  day: { label: string; full: string } | null;
  imprint: string;
  retry: string | null;
  retried: boolean;
  time: string;
  retryBlocked: string | null;
  inlineAttachments: boolean;
  citationPassages: CitationPassages;
  refresh(): void;
  onRetry(): void;
  onReadTurn(turn: Turn): void;
  onInspect(trigger: HTMLElement): void;
  onRevealReferences(messageId: string, trigger: HTMLElement, keyboard: boolean): void;
}) {
  const saved = turn;
  const [live, setLive] = useState<Live | null>(null);
  const [reconnect, setReconnect] = useState(0);
  const [defect, setDefect] = useState<{ error: unknown } | null>(null);
  const [stopState, setStop] = useState<Stop>("Idle");
  const face = useMemo(() => turnFace(saved, live, stopState, retried), [saved, live, stopState, retried]);
  const message = saved.assistant_message;
  const pending = face.kind === "Pending";
  const question = saved.user_message;
  const renderedCitations = message.citations.filter(citation => citationPassages.has(String(citation.ordinal)));
  const referenceMessage = renderedCitations.length ? message.id : question.attachments.length ? question.id : null;
  const [copyDefect, setCopyDefect] = useState<{ error: unknown } | null>(null);
  const copyAnswer = useCopyFeedback(face.text);
  const copyQuestion = useCopyFeedback(question.content);
  const isAntigravity = face.antigravity;
  useEffect(() => {
    if (!pending) { setLive(null); return; }
    let retire: (() => void) | null = null;
    const followVisible = () => {
      if (isAntigravity && document.visibilityState !== "visible") {
        retire?.();
        retire = null;
        setDefect(null);
        return;
      }
      if (retire) return;
      let active = true;
      setDefect(null);
      setLive(emptyLive(saved.run_id));
      const close = openRunTail(saved.run_id, {
        event: event => { if (active) setLive(previous => foldLive(previous ?? emptyLive(saved.run_id), event)); },
        end: () => {
          void readTurn(saved.run_id).then(current => {
            if (!active) return;
            onReadTurn(current);
            if (turnFace(current, null, "Idle", false).kind !== "Pending") refresh();
            else setLive(previous => previous && ({ ...previous, execution: current.execution, link: { kind: "Lost" } }));
          }).catch(error => {
            if (!active) return;
            const failure = readFailureOf(error);
            if (failure.kind === "Defect") setDefect({ error });
            else if (failure.kind === "Failed") setLive(previous => previous && ({ ...previous, link: { kind: "Failed", error: failure.error } }));
          });
        },
      });
      retire = () => { active = false; close(); };
    };
    followVisible();
    if (isAntigravity) document.addEventListener("visibilitychange", followVisible);
    return () => {
      if (isAntigravity) document.removeEventListener("visibilitychange", followVisible);
      retire?.();
    };
  }, [saved.run_id, pending, reconnect, refresh, onReadTurn, isAntigravity]);
  const check = useCallback(() => setReconnect(value => value + 1), []);
  useFailedReadRepair(face.notices.some(notice => notice.failedRead || notice.verbs?.[0] === "Check"), false, check);
  const [undone, setUndone] = useState<ReadonlySet<string>>(new Set());
  const markUndone = useCallback((id: string) => setUndone(previous => new Set(previous).add(id)), []);
  const [details, setDetails] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const slips = useOutcome();
  const speak = useActiveRegion();
  const stop = async () => {
    setStop("Sending");
    try { await cancelTurn(saved.run_id); setStop("Sent"); }
    catch (error) {
      const refused = isRefusal(error);
      if (refused) setStop("Idle");
      slips.fail(error, refused ? "couldn’t cancel this turn." : "couldn’t confirm cancellation.");
    }
  };
  const [permissionInFlight, setPermissionInFlight] = useState<string | null>(null);
  const choose = async (id: string, option: string) => {
    setPermissionInFlight(id);
    try { await chooseTurnPermission(saved.run_id, id, option); }
    catch (error) {
      slips.fail(error, "couldn’t record this permission.", { label: "retry", commandKey: `permission ${id}`, run: () => choose(id, option) });
    }
    finally { setPermissionInFlight(null); }
  };
  const resolve = async (decision: "release" | "discard" | "fresh") => {
    try {
      if (decision === "fresh") {
        await startFreshTurn(saved.run_id);
        slips.say({ fact: "your next antigravity message will start a fresh session." });
      } else {
        await reconcileTurn(saved.run_id, decision);
      }
      onReadTurn(await readTurn(saved.run_id));
      refresh();
    } catch (error) {
      slips.fail(error, "couldn’t update this turn.", { label: "retry", commandKey: `resolve ${saved.run_id}`, run: () => resolve(decision) });
    }
  };
  const drawNotice = (notice: TurnNotice) => {
    const first = notice.verbs?.[0];
    const permit = notice.permit;
    const sign = notice.weight === "Held" ? "unsettled" : notice.weight === "Risk" ? "at risk" : null;
    const retry = { label: "retry", commandKey: `retry ${saved.run_id}`, disabledReason: retryBlocked ?? undefined, run: onRetry };
    const fresh = { label: "start a fresh antigravity session", commandKey: `fresh ${saved.run_id}`, run: () => resolve("fresh") };
    const verbs: Verbs | undefined = first === "Check" ? [{ label: "check", commandKey: `check ${saved.run_id}`, run: check }]
      : first === "Release" ? [
        { label: "send the held turns", commandKey: `release ${saved.run_id}`, run: () => resolve("release") },
        { label: "discard them", commandKey: `discard ${saved.run_id}`, run: () => resolve("discard") },
      ] : first === "Fresh" ? [fresh] : first === "Retry" ? notice.verbs?.[1] === "Fresh" ? [retry, fresh] : [retry] : undefined;
    return <div key={permit?.id ?? notice.line?.fact ?? "ReadFailed"} className={styles.notice} data-weight={notice.weight}>
      {sign ? <span className={styles.noticeSign} role="img" aria-label={sign}>
        {notice.weight === "Held" ? <Icon.Obelus aria-hidden="true" /> : <Icon.Diesis aria-hidden="true" />}
      </span> : null}
      {notice.failedRead ? <Failed error={notice.failedRead} noun="live updates" retry={{ run: check, busy: false }} />
        : permit ? <div role="group" aria-label="Antigravity permission">
          <Fact line={notice.line} speak={speak} />
          <div className={styles.permissionOptions}>{permit.options.map(option =>
            <Button key={option.id} disabled={permissionInFlight === permit.id} onClick={() => void choose(permit.id, option.id)}>{option.label}</Button>)}</div>
        </div>
        : <Fact line={notice.line} verbs={verbs} speak={speak} />}
    </div>;
  };
  const { text, actions } = face;
  const longQuestion = saved.user_message.content.length > 280 || /\r?\n[ \t]*\r?\n/.test(saved.user_message.content);
  const Question = longQuestion ? "p" : "h2";
  // A terminal index read can land in the same batch as a failed tail read.
  if (pending && defect) throw defect.error;
  if (copyDefect) throw copyDefect.error;
  const copy = async (answer: boolean) => {
    try {
      if (answer) await copyAnswer.copy(text);
      else await copyQuestion.copy(question.content);
    } catch (error) {
      if (!(error instanceof ClipboardWriteUnavailableError)) { setCopyDefect({ error }); return; }
      const id = answer ? message.id : question.id;
      slips.say({ fact: answer ? "couldn’t copy the answer." : "couldn’t copy the question.", reason: "copying isn’t available here." }, [{
        label: "select text", commandKey: `select ${id}`, run: () => {
          const body = trigger.current?.closest("article")?.querySelector(`[data-message-id="${CSS.escape(id)}"] [data-message-content]`);
          if (!body) return;
          const range = document.createRange();
          range.selectNodeContents(body);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
        },
      }]);
    }
  };
  const turnActions: ActionDescriptor[] = [];
  if (pending ? liveText(text).trim() : text) turnActions.push({ kind: "command", id: "CopyAnswer", icon: null, label: "copy answer", onSelect: () => void copy(true) });
  turnActions.push({ kind: "command", id: "CopyQuestion", icon: null, label: "copy question", onSelect: () => void copy(false) });
  if (referenceMessage) turnActions.push({
    kind: "command", id: "References", icon: null, label: "references", restoreFocusOnClose: false,
    onSelect: ({ triggerEl }) => { if (triggerEl) onRevealReferences(referenceMessage, triggerEl, true); },
  });
  if (message.trust_trail) turnActions.push({
    kind: "command", id: "HowMade", icon: null, label: "how it was made", state: { kind: "toggle", pressed: details },
    onSelect: ({ triggerEl }) => {
      if (triggerEl) onInspect(triggerEl);
      setDetails(open => !open);
    },
  });
  if ((face.kind === "Cut" || face.kind === "Failed") && face.retry) turnActions.push({
    kind: "command", id: "Retry", icon: null, label: "retry", disabled: retryBlocked !== null,
    disabledReason: retryBlocked ?? undefined, onSelect: onRetry,
  });
  const ref = canonicalResourceRef({ scheme: "message", id: message.id });
  return <article className={styles.leaf}>
    <div className={styles.message} data-message-id={saved.user_message.id} data-role="user" role="group" aria-label="your message">
      {day ? <div className={styles.day}>
        <time className={styles.dayTime} dateTime={saved.user_message.created_at} aria-label={day.full}>{day.label}</time>
        <span className={styles.imprint}>{imprint}</span>
      </div> : imprint ? <p className={styles.imprint}>{imprint}</p> : null}
      {retry ? <p className={styles.retry}>{retry}</p> : null}
      <div className={styles.questionLine}>
        {longQuestion ? <h2 className="sr-only"><TextPreview content={saved.user_message.content} /></h2> : null}
        <Question className={styles.question} data-message-content="true">{passage?.messageId === saved.user_message.id
          ? <>{saved.user_message.content.slice(0, passage.start)}<mark className={inspection.literal} data-message-passage="true"
              data-message-source-start={passage.start} data-message-source-end={passage.end}>{saved.user_message.content.slice(passage.start, passage.end)}</mark>{saved.user_message.content.slice(passage.end)}</>
          : saved.user_message.content}</Question>
        <ContextualActionMenu className={styles.time} label={time} title="turn actions" subjectKey={ref} resourceRef={ref}
          linkSource={pending ? null : directLinkSource(ref, truncateText(text, 120) || "librarian answer")} navigation={null}
          omitResourceActions={["RetryTurn"]} sections={[{ id: "Occurrence", actions: turnActions }]}
          triggerRef={node => { trigger.current = node; }} renderTrigger={binding => <button {...binding} className={styles.timeButton}>
            <time dateTime={question.created_at}>{time}</time>
          </button>} />
      </div>
      {copyAnswer.occurrence ? <Announcement text="copied" level="Polite" occurrence={copyAnswer.occurrence} /> : null}
      {copyQuestion.occurrence ? <Announcement text="copied" level="Polite" occurrence={copyQuestion.occurrence} /> : null}
      {question.attachments.length > 0 && inlineAttachments ? <div className={styles.inlineReferences} data-type-role="margin">
        {saved.user_message.attachments.map((value, index) => <div className={styles.attachment} key={index} data-reference-key={`${saved.user_message.id}:attachment:${index}`}>
          <ReferenceFigure value={value} />
        </div>)}
      </div> : null}
      {message.trust_trail ? <MessageDetails message={message} actions={actions} open={details} undone={undone} trigger={trigger} onInspect={onInspect} /> : null}
    </div>
    <div className={styles.message} data-message-id={message.id} data-role="assistant" role="group" aria-label="librarian answer">
      {text || pending || face.kind === "Cut" ? <div className={face.kind === "Cut" ? `${styles.answer} ${styles.cut}` : styles.answer}
        data-message-content={text || pending ? "true" : undefined} aria-busy={pending || undefined}>
        {text || pending ? <MarkdownMessage content={text} citations={message.citations} live={pending} citationPreview={inlineAttachments}
          citationPassages={citationPassages} passage={passage?.messageId === message.id ? passage : null} /> : null}
      </div> : null}
      {face.kind === "Pending" && face.ruling ? <div className={styles.pendingRuling} data-lines={face.ruling} aria-hidden="true" /> : null}
      {face.notices.map(drawNotice)}
      {face.kind === "Pending" ? <>
        {face.act || face.cancel !== "None" ? <div className={styles.pendingControls}>
          {face.act ? <span className={styles.pendingAct}>{face.act}</span> : null}
          {face.cancel !== "None" ? <Button className={styles.cancel} tone="accent" disabled={face.cancel === "Requested"} onClick={() => void stop()}>cancel</Button> : null}
        </div> : null}
        <Announcement text={face.spoken} level={speak && face.notices.length === 0 ? "Polite" : "None"} />
      </> : <AssistantTrust messageId={message.id} actions={actions} undone={undone} onUndone={markUndone} />}
      {face.kind === "Settled" && renderedCitations.length ? <SourceLine citations={renderedCitations} /> : null}
    </div>
  </article>;
}

function SourceLine({ citations }: { citations: readonly Schema<"ChatCitationOut">[] }) {
  return <p className={styles.sources} data-leaf="sources">
    {sourceEntries(citations).map((entry, index) => {
      const n = <span className={styles.sourceOrdinal}>{entry.ordinal}</span>;
      return <Fragment key={entry.ordinal}>{index ? " " : null}<span className={styles.sourceEntry}>
        {entry.kind === "Gone" ? <>{n} {entry.status}</>
          : entry.kind === "Web" ? <a href={entry.url} onClick={suppressSelectionActivation}>{n} {entry.host}</a>
          : <SourceDoor {...entry.door}>{n} {entry.ibid ? "ibid."
              : <>{entry.author ? <><span className={styles.sourceAuthor}>{entry.author}</span>, </> : null}<i>{entry.title}</i></>}
              {entry.place ? `, ${entry.place}` : null}</SourceDoor>}
      </span></Fragment>;
    })}
  </p>;
}

function SourceDoor({ reference, item, children }: Extract<SourceEntry, { kind: "Work" }>["door"] & { children: React.ReactNode }) {
  const link = useLiveReferenceLink({ reference, item });
  return link ? <a {...link}>{children}</a> : <>{children}</>;
}
