import { ContributorCreditList } from "@/components/contributors/ContributorCredits";
import type { Schema } from "@/lib/api/wire";
import { assertNever } from "@/lib/assertNever";
import { creditName, selectMediaAuthors, type ContributorCredit } from "@/lib/contributors/credits";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import { itemMediaKind, resourceType, resourceTypeName } from "@/lib/resources/type";
import ResourceBody from "./ResourceBody";
import ResourceLink from "./ResourceLink";
import { ResourceTypeIcon } from "./ResourceType";
import styles from "./ResourceQuotation.module.css";

/** Supplied evidence and attribution; navigation never replaces captured content. */
export default function ResourceQuotation({ item }: { item: Schema<"ResourceItemOut"> }) {
  const { body, source } = item.preview;
  if (item.missing && body.kind === "named" && source === null
    && item.activation.unavailable_reason === "source_unavailable") {
    return <figure className={styles.quotation}><ResourceLink item={item} /></figure>;
  }

  let identity: { title: string; contributors: readonly ContributorCredit[] | null } | null = null;
  switch (body.kind) {
    case "named":
      identity = { title: body.title, contributors: body.contributors };
      break;
    case "media":
      identity = { title: body.media_summary.title, contributors: body.media_summary.contributors };
      break;
    case "passage":
    case "prose":
    case "images":
    case "reference":
      break;
    default:
      assertNever(body);
  }
  const ref = source ? source.ref : item.ref;
  const attributedRef = ref ? parseResourceRef(ref) : null;
  const type = attributedRef ? resourceType(attributedRef.scheme, itemMediaKind(item)) : null;
  const sourceTitle = source
    ? source.title?.trim() ? source.title : item.label
    : type ? resourceTypeName(type) : "source";
  const title = identity ? identity.title.trim() ? identity.title : item.label : sourceTitle;
  const authors = selectMediaAuthors(identity ? identity.contributors ?? [] : source?.contributors ?? [])
    .filter(credit => creditName(credit) !== null);
  const distinctSource = identity !== null && source !== null && source.ref !== item.ref;
  const sourceAuthors = selectMediaAuthors(distinctSource ? source.contributors ?? [] : [])
    .filter(credit => creditName(credit) !== null);
  // With neither identity nor source the title is the noun itself, so it takes no prefix.
  const glyph = type ? <span className={styles.glyph}>
    <ResourceTypeIcon type={type} />
    {identity === null && source === null ? null : <span className="sr-only">{resourceTypeName(type)}: </span>}
  </span> : null;
  const message = body.kind === "prose" ? body.message : null;
  const BodyContainer = body.kind === "passage" ? "blockquote" : "div";

  return <figure className={styles.quotation}>
    {identity === null ? <BodyContainer className={styles.body}><ResourceBody body={body} full /></BodyContainer> : null}
    <figcaption className={styles.attribution}>
      {source?.attribution_text ? <div className={styles.literalAttribution}>{source.attribution_text}</div> : null}
      <div className={styles.identity}>
        {!distinctSource ? glyph : null}
        <span className={styles.identityText}>
          <ResourceLink item={item} label={title} />
          {authors.length > 0 ? <> — <ContributorCreditList credits={authors} maxVisible={authors.length} /></> : null}
          {!distinctSource && source?.location_label?.trim() ? <> · {source.location_label}</> : null}
          {message ? <> · {message.role === "user" ? "you" : "librarian"}{message.status !== "complete" ? " · incomplete" : null}</> : null}
        </span>
      </div>
      {distinctSource ? <div className={styles.identity}>
        {glyph}
        <span className={styles.identityText}>
          {sourceTitle}
          {sourceAuthors.length > 0 ? <> — <ContributorCreditList credits={sourceAuthors} maxVisible={sourceAuthors.length} /></> : null}
          {source.location_label?.trim() ? <> · {source.location_label}</> : null}
        </span>
      </div> : null}
    </figcaption>
  </figure>;
}
