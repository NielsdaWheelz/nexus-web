# find can take several seconds in a cap-sized article

**problem.** after entering a search in a large single-unit article, the next-match button can stay disabled for several seconds. the same query and document can answer in under 250 ms on another open.

**reproduction.** publish this 2,095,294-byte web article as one reader unit. it has 2,091,023 canonical scalars.

```python
head = "<p>" + "0123456789" * 7
head += " coda<br><br><em>ochre\u00a0\u00a0cafe\u0301</em> and afterwards the long margin ends. <em>offline mark proof</em></p>"
paragraph = "<p>" + "another small paragraph for measuring a painted unit. " * 64 + "</p>"
html = head + paragraph * ((2_097_152 - len(head.encode())) // len(paragraph.encode()))
```

restart chromium with a signed-in profile, open the article, select `ochre café`, and press escape to leave the passage controls. open find and enter `ochre`. time until next match is enabled. repeat across cold opens. the pre-merge quote branch also saved the mark before opening find.

**evidence.** on 2026-12-09, the baseline at `dd9f891d6` recorded 223, 7,205, 6,971 and 233 ms. in the two long samples, playwright's fill calls took 19 and 24 ms and the next-match waits took 7,121 and 6,889 ms. the pre-merge quote branch recorded 6,917, 147 and 135 ms from the input event. the archived timing json and browser traces are under `~/.local/state/nexus-web/reader/coordinates-2/red/release-full/` and `green/release-full/` under the same root.

five cold retries with the highlight saved before the first query took 174–234 ms at `821835309` and 169–182 ms after the merge. the long stall did not recur in those retries.

**resolved when** repeated cold and warm opens of that article reach an enabled next-match button within 400 ms. record the input event and the enabled result in the same pane and report the longest sample.
