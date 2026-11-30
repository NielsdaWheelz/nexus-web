# an epub contents link can disagree with its section

a published epub node may name an existing section and an existing fragment point that differs from that section’s start. the foreign keys check each identity separately. changing only a linked node’s target offset from zero to one commits. the navigation reader then rejects the publication with `epub toc section linkage disagrees with its target`. the same mismatch fails for landmarks and page-list rows.

resolved when the publisher and database agree on linked section coordinates through insertion, navigation replacement and restore. ordinary unlinked points and unresolved destinations must continue to work.
