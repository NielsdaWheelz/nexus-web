# discovery filing can lose the canonical media after a redirect

an admitted article can show as unavailable even though the user can read it.
the browser reads the source attempt and then separately checks its media id.
between these reads, redirect deduplication can transfer the holdings to an
existing article and delete the provisional row. the resulting 404 stops
observation of the accepted attempt.

the two reads live in `apps/web/src/lib/imports/ingest.ts`.
`python/nexus/services/source_runner.py` reassigns the source attempt during
deduplication. this interleaving follows from the source. the ordinary browse
admission and replay checks do not force it.

resolved when a delayed provisional-media response still hands off the
surviving canonical id without another admission, while loss of access to the
surviving item still produces unavailable feedback. qualify both cases through
a browse action.
