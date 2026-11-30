"use client";

// Wrapping credit lines and the shared name renderer. A credit with a person
// links to its author pane; a text fact is plain text. Names keep dir="auto"
// and credited spelling; the calling presenter owns wrapping or truncation.

import { Fragment } from "react";
import {
  contributorCreditKey,
  creditName,
  groupContributorCredits,
  type ContributorCredit,
} from "@/lib/contributors/credits";
import type { PaneHeaderCredit } from "@/lib/panes/paneHeaderModel";
import { cx } from "@/lib/ui/cx";
import styles from "./ContributorCredits.module.css";

/** A credited name that opens its subject's pane: an author's, or an episode's show. */
export function CreditLink({ href, label, title, className }: {
  readonly href: string;
  readonly label: string;
  readonly title: string;
  readonly className?: string;
}) {
  return (
    <a
      href={href}
      className={cx(styles.link, className)}
      title={title}
      dir="auto"
      data-pane-label-hint={label}
    >
      {label}
    </a>
  );
}

export function ContributorName({ credit, className }: {
  readonly credit: ContributorCredit;
  readonly className?: string;
}) {
  const name = creditName(credit);
  if (name === null) return null;
  const canonical = credit.contributor_display_name?.trim();
  const title =
    canonical && canonical !== name.label
      ? `${name.label} (${canonical})`
      : name.label;
  return name.href ? (
    <CreditLink href={name.href} label={name.label} title={title} className={className} />
  ) : (
    <span className={cx(styles.name, className)} title={title} dir="auto">
      {name.label}
    </span>
  );
}

/** A dense comma-separated credit line with a compact "+N" overflow. */
export function ContributorCreditList({
  credits,
  className,
  maxVisible = 3,
  overflowNoun = "contributors",
}: {
  readonly credits: readonly ContributorCredit[] | null | undefined;
  readonly className?: string;
  readonly maxVisible?: number;
  readonly overflowNoun?: string;
}) {
  if (!credits?.length) return null;
  const visible = credits.slice(0, Math.max(1, Math.floor(maxVisible)));
  const overflow = credits.length - visible.length;
  return (
    <span className={cx(styles.list, className)}>
      {visible.map((credit, index) => (
        <Fragment key={contributorCreditKey(credit, index)}>
          {index > 0 ? ", " : null}
          <ContributorName credit={credit} />
        </Fragment>
      ))}
      {overflow > 0 ? (
        <span className={styles.overflow}>
          <span aria-hidden="true">, +{overflow}</span>
          <span className="sr-only">
            , {overflow} more {overflowNoun}
          </span>
        </span>
      ) : null}
    </span>
  );
}

/** Plain role-group names share punctuation and links across the feed and media facts. */
export function CreditNames({ names, linkClassName }: {
  readonly names: readonly PaneHeaderCredit[];
  readonly linkClassName?: string;
}) {
  return names.map((name, index) => (
    <Fragment key={name.href ?? index}>
      {index > 0 ? ", " : null}
      {name.href
        ? <a dir="auto" className={linkClassName} href={name.href}>{name.label}</a>
        : <span dir="auto">{name.label}</span>}
    </Fragment>
  ));
}

/** A wrapping byline grouped under role labels, authors first (podcast detail). */
export function ContributorRoleGroups({
  credits,
  className,
}: {
  readonly credits: readonly ContributorCredit[] | null | undefined;
  readonly className?: string;
}) {
  const groups = groupContributorCredits(credits ?? []);
  if (groups.length === 0) return null;
  return (
    <div className={cx(styles.groups, className)}>
      {groups.map((group) => (
        <div key={group.role}>
          <span className={styles.eyebrow}>{group.label}</span>
          <div className={styles.names}>
            <CreditNames names={group.credits} linkClassName={styles.link} />
          </div>
        </div>
      ))}
    </div>
  );
}
