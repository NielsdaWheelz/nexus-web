import type { CSSProperties, ReactNode } from "react";
import { useMobileChromeState } from "@/lib/mobileShell/chrome";
import { useTypingSuppressed } from "@/lib/mobileShell/viewport";
import { barClock, miniKeys, playerStatus, type BarClock } from "@/lib/player/barModel";
import { usePlayerPresentation } from "@/lib/player/presentation";
import { usePlayedFraction } from "./PlayerRule";
import { useBarMode } from "./useBarMode";
import styles from "./PlayerWitness.module.css";

export function PlayerWitness({ paletteOpen, children }: {
  readonly paletteOpen: boolean;
  readonly children: (disc: { witness?: ReactNode; description?: string }) => ReactNode;
}) {
  const { visible, sheet } = usePlayerPresentation();
  const typing = useTypingSuppressed();
  const chrome = useMobileChromeState();
  const { mode, session } = useBarMode();
  if (paletteOpen || sheet !== null || chrome === "Hidden" || (visible && !typing) || miniKeys(mode) === null) return children({});
  const { failed, description } = playerStatus(session);
  return children({
    witness: failed ? <span className={styles.fault} aria-hidden="true" /> : <PlayedArc clock={barClock(mode)} />,
    description: description ?? "player bar hidden",
  });
}

function PlayedArc({ clock }: { readonly clock: BarClock }) {
  const fraction = usePlayedFraction(clock);
  return <span className={styles.arc} aria-hidden="true" data-cold={clock.cold}>
    {fraction !== null ? <span className={styles.played} style={{ "--played": fraction } as CSSProperties} /> : null}
  </span>;
}
