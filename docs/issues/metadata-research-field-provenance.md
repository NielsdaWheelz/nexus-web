# metadata research hides what changed and why

a completed bibliography job reports only `changed_fields`
(`MetadataBibliographyCompletedOutcome`). the web says `changed: title,
language, description` or `metadata unchanged`. it keeps no prior value and no
per-field source. the findings schema carries none either.

impact: the editor cannot check a correction (`year 1998 → 1999`) against its
source, or tell "sources agree" from "found nothing". an overwritten value is
gone. the only provenance is the generation's tool calls, which an operator can
read and a reader cannot.

evidence: the 2026-12-05 lanes 5+7 rehearsal
(`~/.local/state/dev-server/evidence/agy-native-implementation-20261205.380t7zr2/app/content-design.md`)
overwrote `sea-glass` with `Sea Glass` and stored only the field names. codex
research publishes the same outcome; the route does not matter.

resolved when a completed outcome carries each changed field's prior value and
the source it rests on, the result view renders `field: before → after
(source)`, and an unchanged result says whether the sources agreed.
