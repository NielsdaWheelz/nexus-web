# compose validation at merge time

on december 1, 2026 the library rollout hit a duplicate worker group key
after stopping nexus writers. the previous release was restored at schema
0349. [pr 1197](https://github.com/NielsdaWheelz/nexus-web/pull/1197)
fixed the key and moved compose validation ahead of the stop.

the merge checks still accept a release manifest that docker compose rejects.
add a merge-time render with dummy values for the required variables and all
release profiles. resolve when an intentionally duplicated key fails that
check and the unchanged production manifest passes.
