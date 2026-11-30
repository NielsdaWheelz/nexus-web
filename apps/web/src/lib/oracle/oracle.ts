// Oracle admission; authoritative finite reads own subsequent state.

import { apiFetch } from "@/lib/api/client";
import type { ApiJson, Schema } from "@/lib/api/wire";

export type OracleReading = Schema<"OracleReadingOut">;
export type OracleReadingSummary = Schema<"OracleReadingSummaryOut">;
export type OraclePlate = Schema<"OraclePlateOut">;

export const QUESTION_MAX = 280;

/** The server trims Unicode White_Space at the edges. U+0085 goes; U+FEFF stays. */
export function canonicalQuestion(question: string): string {
  return question.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, "");
}

/** Plates are static assets; a key never changes its bytes. */
export function platePath(plate: OraclePlate): string {
  return `/oracle-plates/${plate.key}.jpg`;
}

/** A logical attempt keeps its resource id across delivery retries; first creation wins. */
export async function createReading(attempt: { readonly id: string; readonly question: string }): Promise<string> {
  const body = await apiFetch<ApiJson<"/oracle/readings", "post">>(
    "/api/oracle/readings",
    {
      method: "POST",
      body: JSON.stringify(attempt),
    },
  );
  return body.data.reading_id;
}
