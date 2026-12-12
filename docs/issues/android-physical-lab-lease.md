# physical android labs can overlap on one handset

the apparatus run `20261210-151916-193e2001fd47` acquired its handset lease.
its admission snapshot already showed another debug package, a forward to
its browser debugger and two mappings for lab slot 5. those foreign entries
were gone at teardown. the apparatus used its own package and slot 1 routes.
the physical run's first cold arrival stopped before a reader mounted. the
evidence establishes overlapping device use. its effect on that mount is
unconfirmed.

the before and after snapshots and cleanup record are in
`apparatus-physical-calibrated-8177/phone-host` in private macbook evidence.
resolve when two tests targeting the same physical device take one common
lease before installation and mapping, and one waits until the other's
cleanup completes. separate emulators may still run concurrently.
