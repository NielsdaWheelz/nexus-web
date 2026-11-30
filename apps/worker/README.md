# Nexus Worker

One process per lane. Each loop cycle enqueues the lane's due periodic slots
(once cluster-wide), dead-letters or claims one due job, runs it, and settles it;
an idle worker waits for a notify on its kinds, its next due row, or 5 s.

`WORKER_LANE=interactive` owns the five user-waiting kinds and runs handlers
in-process. `WORKER_LANE=background` owns the fourteen retrieval, repair,
teardown and periodic kinds and runs every handler in a fresh child bounded by
the lane's 448 MiB cgroup. Each kind's lane is its registry row
(`python/nexus/jobs/registry.py`).
