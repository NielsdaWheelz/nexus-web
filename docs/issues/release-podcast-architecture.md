# release podcast catalogue and library architecture

status: local implementation and acceptance complete; deployment pending. contracts live in
the podcast module, libraries
and read authority.

local qualification covers catalogue/tools without saving, protected memberships,
exact bulk destinations, keep/remove lifetimes, guarded uncertainty, batch state/undo
and the 0317→0318 data cutover. real publisher history and an explicit unsaved
transcript passed. android api 34 passed native saved-catalogue validation, cold
offline browsing with blocked writes, coherent live reconnect and restored actions.
web and native checks use wire 17; static checks pass. temporary scenarios are
removed after independent acceptance; the pr holds detailed proof.

release still requires the stopped-writer backup, paired api/web/native activation,
actual 0318/wire 17 verification and post-cutover checks on the deployed data.
resolve this issue only after those deployment steps.
