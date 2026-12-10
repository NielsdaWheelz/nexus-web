# a released lab slot can retain a listening port

on macbook on 2026-12-09, `scripts/lab` acquired slot 1 and failed host
admission because loopback port 31000 was still listening. later red playback
and android rehearsals acquired slot 2 and failed on port 31010. docker
desktop owned the listener seen on 31000. the affected tests stopped before
their drivers ran.

the locker chooses the first unleased slot and only then probes its ports.
one unavailable layout can strand a run beside a usable slot. the macbook
rehearsals were `red-playback`, `red-playback-02` and `talkback-02` in the
generation-imprint qualification.

on 2026-12-10 after a macbook reboot, the apparatus rehearsal
`20261210-121037-fbbbea5e251c` leased slot 1 and stopped before its driver.
docker desktop had restarted `supabase_db_lab-auth-d6734e815e95` for an
independent footnotes run. its `unless-stopped` policy restored the port
31005 listener after the allocator lock had been released by the reboot.
the apparatus run left that container alone.

resolve when lab admission probes candidate layouts under their existing
locks, can use a healthy slot beside a bound one, and reports occupied ports
when all layouts are unavailable. reproduce by binding the first port of a
free slot on loopback and launching the ordinary lab with another slot free.
