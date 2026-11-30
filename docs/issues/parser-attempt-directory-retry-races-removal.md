# parser attempt directory can disappear during a same-job retry

observed with the unchanged `python/nexus/services/parser_temp.py:47–69` from
`a60937109`. two executions share the job id directory and own distinct run
subdirectories. the exiting execution can remove the shared parent before the
entering execution has created its subdirectory. the new execution fails before
entering the parser or index work.

reproduce with the real context manager and a temporary parser root. enter
execution a, then start b with the same job uuid. pause b immediately before
`Path.chmod(attempt_root, 0o700)`, after its `mkdir(exist_ok=True)` and directory
check. exit a so its finally removes its run subdirectory and calls
`attempt_root.rmdir()`. resume b. the macbook check reproduced
`FileNotFoundError` with errno 2 at the chmod. its barrier controlled only
scheduling. different job ids use different roots. actual lease recovery overlap
has not been observed in this check.

the race belongs to attempt-directory admission and cleanup. changing the
index spool files within one run leaves this interleaving possible.
resolved when b enters with its own working directory under this schedule,
a removes only its own files, and the shared parent can be retired after both
executions finish.
