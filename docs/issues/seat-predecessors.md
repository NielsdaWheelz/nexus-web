# the seat needs both predecessors on main

on 2026-12-09, `origin/main` was `8af5dd060`. it lacks the foot's dock brows and `.footAnchor`, and the player's stow behavior. local `feat/foot` was `41bbc523d` and `feat/player-stow` was `535099112`.

`git merge-tree --write-tree 41bbc523d 535099112` reported conflicts in `SelectionDock.tsx` and `NexusButton.tsx`. both features edit the selection dock. the foot replaces the disc's swipe chip with a foot anchor, while stow gives the same button a playback witness. the final combined behavior is unknown.

red qualification here would exercise the wrong notice and player contracts. resume [seat proof step 0](../seat.md#proof-and-delivery) after both the foot pr g and player stow pr 2 reach `origin/main`. confirm the merged registrations, boxes, brows and gap consumers before running red.
