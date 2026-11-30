# qualify repeated and stale passage choices

the live picker’s repeated-occurrence and stale-publication journeys remain unverified. the graph rewrite checked replication, anchor identity and replay for one prepared passage. it did not exercise picker admission. incorrect admission could hide an eligible occurrence or link a different one.

`python/nexus/services/search/pickers.py` resolves exact words with prefix and suffix before looking up the saved binding. `apps/web/src/lib/resourceGraph/links.ts` prepares the device binding from the returned capture. `apps/web/src/components/resources/ItemLink.tsx` compares the exact result with the displayed passage revision before accepting it.

resolve using the ordinary picker and exact item-link action. give two occurrences identical words and distinguishing context. confirm each yields its own stable anchor and existing link on lookup after sync. make the context indistinguishable and verify the ambiguous candidate is unavailable. change the displayed passage proof before exact lookup and verify the stale action creates no link or substitution. chat selections belong to their turn.
