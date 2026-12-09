"use client";

import { Ramp } from "@/components/ui/Ramp";
import { nearestRateIndex, PLAYBACK_RATES, presentPlaybackRate } from "@/lib/player/playbackRate";
import * as Icon from "@/lib/ui/icons";
import styles from "./PlaybackRateEditor.module.css";

const stops = PLAYBACK_RATES.map(String);

/** The caller owns the requested or saved value. Opening never snaps a retained rate. */
export default function PlaybackRateEditor({ value, onChange, label }: {
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly label: string;
}) {
  const shown = presentPlaybackRate(value);
  const nearest = nearestRateIndex(value);
  return <div className={styles.editor}>
    <div className={styles.summary}>
      <span aria-hidden="true"><Icon.Speed size={56} rate={shown.rate} className={styles.dial} /></span>
      <div><div className={styles.eyebrow}>{label}</div><strong className={styles.rateValue}>{shown.label}</strong></div>
    </div>
    <Ramp layout="ladder" label={label} stops={stops} value={PLAYBACK_RATES[nearest] === value ? nearest : null}
      rest={nearest} valueText={shown.label} onChange={index => onChange(PLAYBACK_RATES[index])} />
  </div>;
}
