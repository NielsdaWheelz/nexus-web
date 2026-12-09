# a returning phone pane can save its old place over a newer one

recorded 2026-12-09 at `c48802be1`, from the second review of [the position](../reader-position.md). read in the code, not run.

## problem

a phone mounts only the active pane (`WorkspaceHost.tsx:105`). when a reader pane comes back, the runtime restores its remembered visit ahead of the saved place and does not compare them (`runtime.ts:409-413`); the visit holds no revision. the hosted progress port has meanwhile loaded the server's current place and revision (`hostedReader.ts:87-91`). the first scroll saves against that current revision (`progress.ts:217-218`) and succeeds.

## impact

read to one place on the phone, switch pane, read further on another device, switch back and scroll: the newer place is overwritten with the older, and no handoff is offered. a visit restored on an excursion does not report, and a leased edition's port gets a stale answer and a handoff, so the loss is a hosted work in reading mode.

## resolved when

the position's rule 10 lands (pr 2) and its journey 8 passes: the returning pane opens at the newer place, or holds it when it returns to an excursion.
