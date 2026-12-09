"use client";

import { useRef, useState } from "react";
import { Fact } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import { useOutcome } from "@/components/feedback/Feedback";
import Button from "@/components/ui/Button";
import ChoiceField from "@/components/ui/ChoiceField";
import ResourceList from "@/components/ui/ResourceList";
import ResourceRow from "@/components/ui/ResourceRow";
import { usePins } from "@/lib/offline/PinProvider";
import { localMutation, useLocalContent } from "@/lib/offline/localContent";
import type { PinRow } from "@/lib/offline/pins";
import { usePaneReturnReady } from "@/lib/workspace/paneReturnMemento";
import styles from "./downloads.module.css";

function status(pin: PinRow) {
  if (pin.error === "unverified_access") return "waiting to verify access";
  switch (pin.state) {
    case "queued": return "queued";
    case "downloading": return pin.manifest_id ? "updating · saved version available" : "downloading";
    case "ready": return pin.selection === "transcript" ? "transcript saved" : "downloaded";
    case "partial": return "saved · some content missing";
    case "failed": return pin.manifest_id ? "update failed · saved version available"
      : pin.error === "storage" || pin.error === "Storage" ? "couldn’t save to device storage" : "download failed";
  }
}

export default function DownloadsPaneBody() {
  const { rows, error, loading, available, mutate } = usePins();
  const native = useLocalContent().index;
  const [busy, setBusy] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { say } = useOutcome();
  usePaneReturnReady(!loading);
  if (loading) return <Ruling />;
  if (error) return <Fact line={{ fact: "couldn’t read downloads on this device." }} speak />;
  if (!available) return <Fact line={{ fact: "downloads need a prepared offline workspace and protected storage." }} />;

  async function change(pin: PinRow, op: "retry_pin" | "unpin", button: HTMLButtonElement) {
    if (!mutate || busy !== null) return;
    setBusy(pin.intent_id);
    try {
      await mutate(op, { ref: pin.ref, selection: pin.selection }, pin.title, pin.intent_id);
      if (op === "unpin" && document.activeElement === button) heading.current?.focus();
    } catch {
      say({ fact: `couldn’t change the download of “${pin.title}”.` });
    } finally { setBusy(null); }
  }

  return <div className={styles.body}>
    <h1 ref={heading} tabIndex={-1}>downloads</h1>
    {native === null ? null : <ChoiceField label="download over mobile data" checked={native.policy === "AnyConnected"}
      onChange={allow => {
        if (allow && !window.confirm("allow mobile data downloads on this device?")) return;
        void localMutation("policy", { value: allow ? "AnyConnected" : "UnmeteredOnly" }).catch(() =>
          say({ fact: "couldn’t change the download network setting." }));
      }} />}
    {!rows?.length ? <Fact line={{ fact: "no downloads yet." }} /> : <ResourceList ariaLabel="downloads">
      {rows.map(pin => {
        const id = pin.ref.slice(pin.ref.indexOf(":") + 1);
        const href = pin.ref.startsWith("media:") ? `/media/${id}` : `/x/captures/${id}`;
        return <ResourceRow key={pin.intent_id} title={pin.title} primary={{ kind: "link", href }}
          content={{ kind: "Details", body: <div className={styles.actions}>
            <span role="status" className={styles.status}>{status(pin)}</span>
            {pin.state === "failed" || pin.state === "partial" ? <Button disabled={busy === pin.intent_id}
              onClick={event => void change(pin, "retry_pin", event.currentTarget)}>
              {pin.state === "partial" ? "retry missing content" : pin.manifest_id ? "retry update" : "retry download"}
            </Button> : null}
            <Button disabled={busy === pin.intent_id} onClick={event => void change(pin, "unpin", event.currentTarget)}>
              {pin.manifest_id === null && pin.state !== "failed" ? "cancel download" : "remove download"}
            </Button>
          </div> }} />;
      })}
    </ResourceList>}
  </div>;
}
