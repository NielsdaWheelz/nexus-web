"use client";
import * as Icon from "@/lib/ui/icons";
import type { ReactNode, RefObject } from "react";
import { Announcement } from "@/components/feedback/Announcement";
import { Hold, useOutcome } from "@/components/feedback/Feedback";
import CreateLibraryPanel from "@/components/switchboard/CreateLibraryPanel";
import Button from "@/components/ui/Button";
import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import { useThrowLater } from "@/lib/api/serverState";
import type { NexusPage } from "@/lib/nexus/model";
import { prepareActionSelect } from "@/lib/ui/actionDescriptor";
import { ClipboardWriteUnavailableError } from "@/lib/ui/copyText";
import ImportPage from "./ImportPage";
import type { NexusController } from "./useNexusController";
import styles from "@/components/switchboard/Switchboard.module.css";

/** A page's header: back and title. */
function Header({ title, subtitle, onBack }: { title: string; subtitle?: ReactNode; onBack?: () => void; mobile: boolean }) {
  return (
    <header className={styles.header}>
      {onBack ? (
        <Button iconOnly icon={<Icon.Left />} className={styles.iconButton} aria-label="back" onClick={onBack} />
      ) : null}
      <div className={styles.heading}>
        <h2 tabIndex={-1} data-switchboard-heading>
          {title}
        </h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
    </header>
  );
}

function Page({ controller, mobile, scrollRef }: { controller: NexusController; mobile: boolean; scrollRef?: RefObject<HTMLElement | null> }) {
  const { page } = controller;
  switch (page.kind) {
    case "Root":
      return null;
    case "UseText":
    case "ChooseCreate":
    case "ChooseBrowse":
      return (
        <section className={styles.page}>
          <Header
            title={page.kind === "UseText" ? "use this text" : page.kind === "ChooseCreate" ? "create" : "browse"}
            onBack={controller.back}
            mobile={mobile}
          />
          {(page.kind === "UseText" ? page.text : page.kind === "ChooseCreate" ? page.draft : page.query) ? <p className={styles.textPreview}>{page.kind === "UseText" ? page.text : page.kind === "ChooseCreate" ? page.draft : page.query}</p> : null}
          <div className={styles.choices}>
            {controller.choices.map((row) => {
              const activate = (event: import("@/lib/ui/targetActivation").TargetActivationEvent) => {
                const detail = prepareActionSelect(event, null);
                if (detail) controller.activate(row.action, { disposition: { kind: detail.openIntent === "new_pane" ? "Fork" : "Follow" } });
              };
              return (
              <button
                key={row.key}
                type="button"
                data-nexus-control={row.key}
                aria-disabled={row.action.kind === "Unavailable" || undefined}
                onClick={activate}
                onKeyDown={activate}
              >
                <row.icon size={20} aria-hidden="true" />
                <span>
                  {row.label}
                  {row.action.kind === "Unavailable" ? <small>{row.action.reason}</small> : null}
                </span>
              </button>
            ); })}
          </div>
        </section>
      );
    case "CaptureWriting":
      return <CaptureWriting page={page} controller={controller} mobile={mobile} />;
    case "CreateLibrary":
      return (
        <CreateLibraryPanel
          mobile={mobile}
          name={page.name}
          submit={page.submit}
          onName={controller.setLibraryName}
          onBack={controller.back}
          onSubmit={controller.submitLibrary}
        />
      );
    case "Import":
      // The phone task stays mounted while closed: it must not count as showing lines.
      return controller.open ? <ImportPage controller={controller} page={page} mobile={mobile} scrollRef={scrollRef} /> : null;
  }
}

export default function NexusPages({ controller, mobile, scrollRef }: { controller: NexusController; mobile: boolean; scrollRef?: RefObject<HTMLElement | null> }) {
  return <>
    <Page controller={controller} mobile={mobile} scrollRef={scrollRef} />
    <Announcement text={controller.announcement} level={controller.open ? "Polite" : "None"}
      label="Nexus status" occurrence={controller.announcementOccurrence} onPublish={controller.publishedAnnouncement} />
  </>;
}

/** Retain the words and the same local command until the writer acknowledges them. */
function CaptureWriting({ page, controller, mobile }: { mobile: boolean; page: Extract<NexusPage, { kind: "CaptureWriting" }>; controller: NexusController }) {
  const copy = useCopyFeedback(page.text);
  const { say } = useOutcome();
  const throwLater = useThrowLater();
  const running = page.submit.kind === "Running";
  const failed = page.submit.kind === "Running" || page.submit.kind === "Retryable" ? page.submit : null;
  const atRisk = failed?.failure?.kind === "AtRisk";
  const pageTitle = page.destination.kind === "Page";
  const retry = controller.retryCapture;
  const copyText = () => void copy.copy(page.text).catch((error: unknown) => {
    if (error instanceof ClipboardWriteUnavailableError) say({ fact: "copying isn’t available here.", reason: "select the text and copy it." });
    else throwLater({ error });
  });
  return (
    <section className={styles.page}>
      <Header title={pageTitle ? "new page" : "note to today"} onBack={controller.back} mobile={mobile} />
      <p>{page.text}</p>
      <Button aria-busy={running || undefined} aria-disabled={page.submit.kind !== "Retryable" || undefined} onClick={retry}>retry</Button>
      {atRisk ? <Hold id={page.id} attempt={failed?.failures} risk line={{ fact: pageTitle ? "this page isn’t saved yet." : "this note isn’t saved yet." }} verbs={[
        { label: "retry", commandKey: `retry capture ${page.id}`, run: retry, busy: running },
        { label: pageTitle ? "copy title" : "copy text", commandKey: `copy capture ${page.id}`, run: copyText, copied: copy.occurrence ?? undefined },
      ]} /> : null}
    </section>
  );
}
