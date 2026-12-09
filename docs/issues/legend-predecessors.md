# the legend needs the foot, player stow and the seat on main

on 2026-12-09, `git ls-remote origin refs/heads/main` returned `8af5dd060`.
it has the old selection band and no `viewport.seatRef`. the latest local
foot and stow tips, `41bbc523d` and `d89122564`, conflict in
`SelectionDock.tsx` and `NexusButton.tsx` under `git merge-tree --write-tree`.
the seat tip `fe250121c` contains the spec and its baseline blocker.

the legend's brow, row beside the disc and retained player behavior depend
on the combined result. resume [proof step 0](../legend.md#proof-and-delivery)
after foot g, stow 2 and seat d are on `origin/main`. close this issue once
the brow, seat band row and nexus strip are verified on that revision.
