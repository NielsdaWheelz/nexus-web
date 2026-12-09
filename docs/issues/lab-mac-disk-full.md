# macbook disk exhaustion stops the inline image lab

the `final-exact-38b` rehearsal ended before android timing. the disposable disk-full test first reported less than 2 gib available. an owned service then exited. an exact-label cleanup reached docker desktop but failed to remove the lab’s containers because its metadata database was on a read-only filesystem. macbook reported 3.3 gib free after the attempt.

the evidence directory is `nexus-inline-images-20261208-final-exact-38b`. `live.log` records the driver failure. `disk-failure-fixture-cleanup.log` records the failed removal. the retained namespaces are `nexus-lab-20261208-231703-a49c6132b64e` and `lab-auth-a49c6132b64e`.

resolved when macbook has room for the rehearsal, docker accepts writes, both namespaces are empty after scoped cleanup, and the same image lab completes without an infrastructure failure. keep its named evidence and report checkout cleanup separately.
