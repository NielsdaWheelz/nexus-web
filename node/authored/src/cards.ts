import type { CardReview, CardView, Grade } from "./types.ts";

const w = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194,
  0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629,
  1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
] as const;

const day_ms = 86_400_000;
const decay = -w[20];
const factor = 0.9 ** (1 / decay) - 1;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const initialDifficulty = (grade: Grade) => w[4] - Math.exp(w[5] * (grade - 1)) + 1;

/** FSRS-6 over account civil days. A lapse stays due in the current sitting. */
export function cardSchedule(reviews: readonly CardReview[]): Omit<CardView, "answer"> {
  const ordered = reviews.filter(row => row.grade.value !== null).sort((a, b) =>
    (a.local_date < b.local_date ? -1 : a.local_date > b.local_date ? 1 : 0) ||
    a.at_ms - b.at_ms || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const first = ordered[0];
  if (first === undefined) return {due_on: null, first_on: null, last_on: null, last_at_ms: null};

  let stability: number = w[first.grade.value! - 1]!;
  let difficulty = clamp(initialDifficulty(first.grade.value!), 1, 10);
  let last = first;
  let last_ms = Date.parse(first.local_date);
  for (const review of ordered.slice(1)) {
    const grade = review.grade.value!;
    const review_ms = Date.parse(review.local_date);
    const days = (review_ms - last_ms) / day_ms;
    if (days === 0) {
      const gain = Math.exp(w[17] * (grade - 3 + w[18])) * stability ** -w[19];
      stability *= grade === 1 ? gain : Math.max(1, gain);
    } else {
      const recall = (1 + factor * days / stability) ** decay;
      if (grade === 1) {
        const lapse = w[11] * difficulty ** -w[12] * ((stability + 1) ** w[13] - 1) * Math.exp(w[14] * (1 - recall));
        stability = Math.min(lapse, stability / Math.exp(w[17] * w[18]));
      } else {
        const gain = Math.exp(w[8]) * (11 - difficulty) * stability ** -w[9] * (Math.exp(w[10] * (1 - recall)) - 1);
        stability *= 1 + gain * (grade === 2 ? w[15] : grade === 4 ? w[16] : 1);
      }
    }
    stability = clamp(stability, 0.001, 36_500);
    const next = difficulty - w[6] * (grade - 3) * (10 - difficulty) / 9;
    difficulty = clamp(w[7] * initialDifficulty(4) + (1 - w[7]) * next, 1, 10);
    last = review;
    last_ms = review_ms;
  }
  const interval = last.grade.value === 1 ? 0 : clamp(Math.round(stability), 1, 36_500);
  const due_on = new Date(Math.min(Date.UTC(9999, 11, 31), last_ms + interval * day_ms)).toISOString().slice(0, 10);
  return {due_on, first_on: first.local_date, last_on: last.local_date, last_at_ms: last.at_ms};
}
