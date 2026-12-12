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

resolve when lab admission probes candidate layouts under their existing
locks, can use a healthy slot beside a bound one, and reports occupied ports
when all layouts are unavailable. reproduce by binding the first port of a
free slot on loopback and launching the ordinary lab with another slot free.

on 2026-12-10, the colloquy browser rehearsal `20261210-130749-e356a7b5424f`
acquired slot 2 and stopped before its driver on 31014. docker showed
`supabase_kong_lab-auth-256c74b76cb9` still listening there. a disposable
launcher held the unavailable slot's lock without deleting that container.
the unchanged lab then ran on another slot. this is operator evidence, not
an allocator fix.
