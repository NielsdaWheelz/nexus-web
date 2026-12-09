"use client";

import { useEffect } from "react";
import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { useOptionalAuthoredStore } from "@/lib/authored/provider";
import { shiftLocalDate } from "@/lib/localDate";
import { useAccountToday } from "@/lib/notes/accountDay";
import { useAuthoredQuery } from "@/lib/notes/hooks";
import { writeCardsForecast } from "./client";

export default function CardsReminderForecast() {
  const { accountId, calendarTimeZone, cardsNewPerDay, cardsPacingPending } = useAuthenticatedAccount();
  const today = useAccountToday();
  const store = useOptionalAuthoredStore();
  const due = useAuthoredQuery(today === null || cardsPacingPending ? null : {
    kind: "cards_due", local_date: today, new_per_day: cardsNewPerDay,
  });
  const revision = due.data?.store_revision;

  useEffect(() => {
    if (!store || today === null || revision === undefined) return;
    let retired = false;
    const dates = Array.from({ length: 7 }, (_, offset) => shiftLocalDate(today, offset));
    void Promise.all(dates.map(local_date => store.query({
      kind: "cards_due", local_date, new_per_day: cardsNewPerDay,
    }))).then(results => {
      if (retired || results.some(result => result.store_revision !== revision)) return;
      const counts = Object.fromEntries(results.map((result, index) => [dates[index], result.cards_due.total]));
      return writeCardsForecast({ account_id: accountId, zone: calendarTimeZone, counts });
    }).catch(error => { if (!retired) reportError(error); });
    return () => { retired = true; };
  }, [accountId, calendarTimeZone, cardsNewPerDay, revision, store, today]);

  return null;
}
