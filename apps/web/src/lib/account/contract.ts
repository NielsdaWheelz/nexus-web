export interface AuthenticatedAccount {
  accountId: string;
  calendarTimeZone: string;
  cardsNewPerDay: number;
  cardsPacingPending?: boolean;
}
