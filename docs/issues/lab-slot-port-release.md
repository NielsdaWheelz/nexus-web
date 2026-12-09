# a released lab slot can still have a busy port

macbook rehearsals on 2026-12-09 acquired slot 6 and then refused port
`31051` in `profile-v1`, and acquired slot 3 and refused port `31020` in
`priority-v1`. both checks exited 125 before the driver. docker desktop
still held `31051` when inspected. a later paired rehearsal acquired slot 6
and provisioned normally.

evidence is under `~/.local/state/dev-server/evidence/nexus-leaf-20261208/`
on macbook. see each rehearsal's log and receipt. repeated starts during
heavy lab use can lose an entire checkout and dependency setup to this gap.

resolve when admission checks each candidate's ports while holding the slot
lock, then keeps looking or waits if a port is busy. preserve the preflight
refusal before starting any service on the occupied slot.
