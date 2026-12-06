# cards paired cut is pending

on 2026-12-06 the production read-only preflight found nexus api and workers
at `90f3c444f`, before the todo-completion change in `3c41aad57`. the jarvis
release pointer was `e132b79f`. postgres was at `0363` with 12 format-8 and
three format-3 replica rows. the [daily-work release record](release-daily-work.md)
describes three retired format-3 replicas. the repeatable-read census confirmed
each is its account’s reserved `uuid5(account_id, "authored:server")` migration
seed. all client-capable registrations were format 8. preserve the three seeds
and verify device outboxes separately.

the [cards cut](../cards.md#hard-cut-and-acceptance) requires the installed
todo-completion flow, a drained outbox for each device, and a format-8
preflight. the owner’s physical phone was unavailable for the reminder and
in-place update checks. a retained format-8 browser profile still needs an
in-place update. the macbook rehearsal verified the database migration, the
old protocol refusal, and an in-place apk update from a seeded format-8
store on an emulator.

resolve by verifying the installed todo workflow, each active device outbox,
and the handset and retained browser checks. preserve the old replica identities
and their receipts. then drain writers, reopen the verified backup, activate nexus and
jarvis in one window, and verify the rebuilt browser and phone before cards are
created on the account.

the read-only evidence is `production-preflight.txt` in the macbook
`nexus-cards` evidence directory. sha-256
`0af0cbce5c05cb342d0e0b9e4cffa5609dbbeb178dde9864d953979f964f4f93`.
