# docker desktop has no free store space for the nexus lab

on 2026-12-07, the old and candidate library-index rehearsals both stopped before browser bootstrap. the owned postgres container exited as it initialized its data directory. a separate stock postgres 17 container reproduced the cause at `pg_wal`, with `No space left on device`. the diagnostic container and its volume were removed. macbook evidence is in `~/.local/state/dev-server/evidence/nexus-rust-library-index/docker-diagnostic.log`.

close when macbook can complete a disposable lab on the exact candidate with the declared postgres, auth and storage containers and the real web proxy. retain the existing shared docker resources or use an isolated engine that has enough capacity. reopen the journey and cleanup receipts and verify their hashes.

[lab entry point](../../scripts/lab) · [library index acceptance](../rust-library-index.md#acceptance-in-order)
