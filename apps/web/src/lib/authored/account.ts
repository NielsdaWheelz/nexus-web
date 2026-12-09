"use client";

import {createContext, useContext} from "react";

export const AccountContext = createContext<string | null>(null);

export function useAuthoredAccountId(): string {
  const accountId = useContext(AccountContext);
  if (accountId === null) throw new Error("authored account is not open");
  return accountId;
}
