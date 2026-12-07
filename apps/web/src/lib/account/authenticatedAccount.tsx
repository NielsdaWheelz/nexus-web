"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthenticatedAccount } from "@/lib/account/contract";

interface AuthenticatedAccountContextValue extends AuthenticatedAccount {
  setCalendarTimeZone: (timeZone: string) => void;
  setCardsNewPerDay: (limit: number) => void;
}

const AuthenticatedAccountContext =
  createContext<AuthenticatedAccountContextValue | null>(null);

export function AuthenticatedAccountProvider({
  account,
  children,
}: {
  account: AuthenticatedAccount;
  children: ReactNode;
}) {
  const [calendarTimeZone, setStoredCalendarTimeZone] = useState(
    account.calendarTimeZone,
  );
  useEffect(() => setStoredCalendarTimeZone(account.calendarTimeZone), [account.calendarTimeZone]);
  const setCalendarTimeZone = useCallback((timeZone: string) => {
    if (timeZone.length === 0) {
      throw new TypeError("calendar time zone must not be empty");
    }
    setStoredCalendarTimeZone(timeZone);
  }, []);
  const [pacing, setPacing] = useState({ binding: account.cardsNewPerDay, value: account.cardsNewPerDay });
  if (pacing.binding !== account.cardsNewPerDay) {
    setPacing({ binding: account.cardsNewPerDay, value: account.cardsNewPerDay });
  }
  const setCardsNewPerDay = useCallback((value: number) => setPacing(previous => ({ ...previous, value })), []);
  const value = useMemo(
    () => ({
      accountId: account.accountId,
      calendarTimeZone,
      setCalendarTimeZone,
      cardsNewPerDay: pacing.value,
      cardsPacingPending: account.cardsPacingPending,
      setCardsNewPerDay,
    }),
    [account.accountId, account.cardsPacingPending, calendarTimeZone, setCalendarTimeZone, pacing.value, setCardsNewPerDay],
  );
  return (
    <AuthenticatedAccountContext.Provider value={value}>
      {children}
    </AuthenticatedAccountContext.Provider>
  );
}

export function useAuthenticatedAccount(): AuthenticatedAccountContextValue {
  const account = useContext(AuthenticatedAccountContext);
  if (account === null) {
    throw new Error(
      "useAuthenticatedAccount must be used inside AuthenticatedAccountProvider",
    );
  }
  return account;
}

export function useOptionalAuthenticatedAccount(): AuthenticatedAccountContextValue | null {
  return useContext(AuthenticatedAccountContext);
}
