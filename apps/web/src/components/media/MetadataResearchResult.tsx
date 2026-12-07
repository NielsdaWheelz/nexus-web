import { Fragment } from "react";
import type { MetadataOperation } from "@/lib/media/mediaMetadataOperations";
import { METADATA_FIELD_LABELS } from "@/lib/media/mediaMetadataCopy";
import { truncateText } from "@/lib/display/format";
import { suppressSelectionActivation } from "@/lib/ui/targetActivation";

/** A run's published edits, the fields it confirmed and what it read.
 *  Runs published before edits were recorded name only their changed fields. */
export default function MetadataResearchResult({ operation }: { readonly operation: MetadataOperation | null }) {
  if (operation?.status !== "completed" || operation.outcome.purpose !== "bibliography") return null;
  const { changed_fields: fields, edits } = operation.outcome;
  if (edits === null) {
    return <p>{fields.length === 0 ? "metadata unchanged" : `changed: ${fields.map(field => METADATA_FIELD_LABELS[field]).join(", ")}`}</p>;
  }
  const confirmed = edits.confirmed_fields.map(field => METADATA_FIELD_LABELS[field]).join(", ");
  return <>
    {edits.changes.length === 0
      ? <p>{confirmed ? `no change · research confirmed ${confirmed}` : "no change · research established nothing"}</p>
      : <ul role="list" aria-label="metadata changes">
        {edits.changes.map(change => <li key={change.field}>
          {METADATA_FIELD_LABELS[change.field]}: {change.before === null ? "none" : truncateText(change.before, 160)} → {truncateText(change.after, 160)}
        </li>)}
      </ul>}
    {edits.changes.length > 0 && confirmed ? <p>confirmed: {confirmed}</p> : null}
    <p>{edits.sources.length === 0 ? "no source opened" : <>read: {edits.sources.map((source, index) => <Fragment key={index}>
      {index > 0 ? ", " : null}
      {source.kind === "url"
        ? <a href={source.url} onClick={suppressSelectionActivation}>{new URL(source.url).hostname}</a>
        : "this item"}
    </Fragment>)}</>}</p>
  </>;
}
