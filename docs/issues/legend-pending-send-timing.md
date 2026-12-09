# legend timing when a commit is still running

[rule 13](../legend.md#rules) gives a send 400 ms to close the bar or show
its notice. journey 10 holds a local commit. defer that reply past 400 ms:
the bar still owns its draft, and a failure notice would misstate the
outcome.

specify the pending result for a held send. a truthful busy notice outside
the bar can meet the deadline while custody is unresolved. qualify with
a reply withheld beyond 400 ms, then test settlement, recovery after a
failure and stationary sign boxes. new highlight ink still needs its own
400 ms sample on the target platforms.
