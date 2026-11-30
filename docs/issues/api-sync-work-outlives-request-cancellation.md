# synchronous api work can outlive request cancellation

release recurrence, 2026-11-05: the canonical c6c90343c cutover stopped the
restored e505 api at 02:26:39 utc. uvicorn cancelled four tasks after its
20-second grace, including an active `POST /authored/scope-inputs` and media
streams. application shutdown completed, but docker killed the process at
02:27:09 with exit 137 and `OOMKilled=false`. repeated scope-input reads had
continued about once per second during the intended no-use window. the
controller refused before candidate mutation and canonical original-cohort
recovery restored service. close the remaining client sessions and establish
an actual quiet boundary before retrying; the cancellation defect remains open.

status: open · origin: 2026-10-13 production release and restored-copy shutdown control · area: api / database / lifecycle

on source `16763c3cd4a7cb0b54520e99ec388fb82d573b9d`, an actual
`GET /lectern/suggestions` remained active after uvicorn's proposed 20-second
grace cancelled the asgi task. the metadata stream and lifespan closed at
20.14 seconds, but the synchronous worker survived until docker killed the
process at 30.23 seconds (exit 137, no oom). one active database session was
still visible immediately after the kill and subsequently disappeared.

`python/nexus/db/session.py:get_db` owns the dependency; its shielded rollback
and close (`_release`) can wait for a psycopg query already running in another
thread. cancelling the asgi task neither stops that thread nor prevents its
later statements. calling rollback or close from a second owner is not a
safe cancellation protocol.

historical shutdown receipt sha256 `ca95797c2cd6cde2e71217a7aefec061ba70088193442bd185e3b934418ac797`.
the measured similarity-query repair and finite-request/stream shutdown
control qualify that release workload; they do not establish a bound for
every synchronous request. the deployer's nonzero-exit refusal remains in
force.

browser search and the json and streaming target pickers now share the async
request owner in `api/search_operation.py:run_search_operation`. it watches
the client and the aggregate deadline, cancels the active read and joins it.
the admitted ranked read owns its repeatable-read snapshot and waits for its
postgres backend to retire. controlled disconnects verified retirement and
provider cancellation. during a stopped native passage helper, a signed-in
profile still completed. disconnect and a shared 3.5-second fixture deadline
each killed and joined the child, retired the original backend and released
search admission. the server sent one verified passage before the terminal
timeout frame.

fix: define cancellation ownership across the request, synchronous handler
and database session before changing cleanup. preserve one session owner,
transaction atomicity and honest uncertain-commit handling. do not treat an
asgi cancellation acknowledgement as proof that database work stopped.

acceptance: a controlled active read and a transactional write crossing
request cancellation and sigterm leave no executing query, later statement,
session ownership race or ambiguous success claim; process cleanup finishes
inside the configured container grace. retain ordinary successful-request
and persistent-stream controls.
