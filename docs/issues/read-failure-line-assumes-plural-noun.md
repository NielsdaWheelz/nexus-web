# the offline read line breaks on a singular noun

open · found 2026-11-12 at `09c14e68f` · callers checked 2026-11-19 at `30e8c13c0dd3`

`TRANSPORT_LINES.Offline.read` builds `${noun} load when you’re back online.` and
documents itself as taking a plural noun (`apps/web/src/lib/api/failure.ts:59,66`).
the draft reference passes `noun="this quote"` at `components/chat/ReferenceFigure.tsx:130`.
the work detail, reader end line and import inspector pass `noun="record"` at
`app/(authenticated)/stats/Stack.tsx:81`, `app/(authenticated)/media/[id]/HereEnds.tsx:30`
and `components/imports/ImportInspector.tsx:238`. caller paths are under `apps/web/src/`.

on an offline read these callers produce “this quote load when you’re back online.”
or “record load when you’re back online.”

resolved when the shared offline sentence agrees in number at each affected call site.
