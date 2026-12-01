import { createContext, useEffect, useRef, useState } from "react";
import { usePins } from "./PinProvider";
import type { EditionLease } from "./pins";

export const EditionOverlay = createContext<EditionLease | null>(null);

export function useEditionOverlay(opened: EditionLease | null): EditionLease | null {
  const pins = usePins();
  const current = pins.rows?.find(row => row.ref === opened?.manifest.ref && row.selection === opened?.manifest.selection);
  const next = useRef({ current, lease: pins.lease });
  next.current = { current, lease: pins.lease };
  const [adopted, setAdopted] = useState<{ opened: EditionLease; overlay: EditionLease } | null>(null);
  useEffect(() => {
    const { current, lease } = next.current;
    if (!opened || !current?.manifest_id || !lease || current.overlay === opened.manifest.overlay) return;
    let live = true;
    void lease(current).then(candidate => {
      if (!live || candidate.manifest.publication_identity !== opened.manifest.publication_identity) {
        candidate.release();
        return;
      }
      setAdopted({ opened, overlay: candidate });
    }, () => { /* A refused overlay leaves the previously checked edition in view. */ });
    return () => { live = false; };
  }, [opened, current?.manifest_id]);
  useEffect(() => () => { adopted?.overlay.release(); }, [adopted]);
  useEffect(() => {
    setAdopted(previous => previous?.opened === opened ? previous : null);
  }, [opened]);
  if (adopted?.opened === opened && !pins.retired.has(adopted.overlay.id)) return adopted.overlay;
  return opened;
}
