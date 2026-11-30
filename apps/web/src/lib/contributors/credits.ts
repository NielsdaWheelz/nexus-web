// The one web owner of credit presentation: the role vocabulary and its
// labels, author selection, role grouping and the handle grammar.

import type { Schema } from "@/lib/api/wire";

export type ContributorCredit = Schema<"ContributorCreditOut">;
type Role = ContributorCredit["role"];

/** Byline order (authors first) and singular/plural labels. */
const ROLE_LABELS: Readonly<Record<Role, readonly [string, string]>> = {
  author: ["Author", "Authors"],
  editor: ["Editor", "Editors"],
  translator: ["Translator", "Translators"],
  host: ["Host", "Hosts"],
  guest: ["Guest", "Guests"],
  narrator: ["Narrator", "Narrators"],
  creator: ["Creator", "Creators"],
  producer: ["Producer", "Producers"],
  publisher: ["Publisher", "Publishers"],
  channel: ["Channel", "Channels"],
  organization: ["Organization", "Organizations"],
  unknown: ["Contributor", "Contributors"],
};

export const CONTRIBUTOR_ROLES: ReadonlySet<string> = new Set(
  Object.keys(ROLE_LABELS),
);

export function contributorRoleLabel(role: Role, count: number): string {
  return ROLE_LABELS[role][count === 1 ? 0 : 1];
}

export interface CreditName {
  readonly label: string;
  readonly href?: string;
}

interface CreditGroup {
  readonly role: Role;
  readonly label: string;
  readonly credits: readonly CreditName[];
}

/** Author-role credits in credit order; other roles never stand in for authors. */
export function selectMediaAuthors(
  credits: readonly ContributorCredit[],
): readonly ContributorCredit[] {
  return credits.filter((credit) => credit.role === "author");
}

/** The credited name (else the canonical name), linked when the credit has a person. */
export function creditName(credit: ContributorCredit): CreditName | null {
  const label =
    credit.credited_name.trim() || credit.contributor_display_name?.trim();
  if (!label) return null;
  const handle = credit.contributor_handle;
  const href = credit.href ?? (handle ? `/authors/${handle}` : null);
  return href ? { label, href } : { label };
}

/** Person and role identify a credit; discovery text has no actionable identity. */
export function contributorCreditKey(credit: ContributorCredit, position: number): string | number {
  const href = creditName(credit)?.href;
  return href ? `${credit.role}:${href}` : position;
}

export function creditNamesForRole(credits: readonly ContributorCredit[], role: Role): readonly CreditName[] {
  return credits.flatMap(credit => credit.role === role ? creditName(credit) ?? [] : []);
}

/** Credits grouped under role labels, in byline order. */
export function groupContributorCredits(
  credits: readonly ContributorCredit[],
): readonly CreditGroup[] {
  return (Object.keys(ROLE_LABELS) as Role[]).flatMap((role) => {
    const names = creditNamesForRole(credits, role);
    if (names.length === 0) return [];
    return [
      { role, label: contributorRoleLabel(role, names.length), credits: names },
    ];
  });
}

export type ContributorHandle = string & { readonly __contributorHandle: unique symbol };

/** The handle grammar, for contributor route identities. */
export function isContributorHandle(value: string): value is ContributorHandle {
  return (
    value.length >= 3 &&
    value.length <= 80 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
  );
}
