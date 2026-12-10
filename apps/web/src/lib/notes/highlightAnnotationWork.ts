import {resourceDraftOwnerId} from "@/lib/resourceGraph/useResourceDraft";

export const annotationDraftName = (occurrenceKey: string) => `Highlight.Annotation:${occurrenceKey}`;
export const annotationInputName = (occurrenceKey: string) => `Highlight.Input:${occurrenceKey}`;

export function annotationWorkOwners(visitId: string, occurrenceKey: string): string[] {
  return [resourceDraftOwnerId(visitId, annotationDraftName(occurrenceKey)),
    resourceDraftOwnerId(visitId, annotationInputName(occurrenceKey))];
}
