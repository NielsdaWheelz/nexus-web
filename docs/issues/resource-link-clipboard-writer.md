# unused resource-link clipboard writer

the tracked web clients have no caller of `copyResourceLink` in
`lib/ui/copyText.ts`. its custom copy handler still shares the plain-text
fallback, including focus and selection restoration. the outline also reads
the custom reference format from incoming pastes in `lib/notes/clipboard.ts`.

remove the unused writer after checking plain copy, fallback failure, restored
selection and outline paste of an externally supplied reference. a reference
and its annotation field must keep their meaning through save and reopen.
