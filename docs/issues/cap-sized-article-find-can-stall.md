# find can stall while another pane opens a cap-sized article

**problem.** find can take several seconds in a short article while a large single-unit article opens in another pane. the same query can answer in under 250 ms on another open.

**reproduction.** publish this 2,095,294-byte web article as one reader unit. it has 2,091,023 canonical scalars.

```python
head = "<p>" + "0123456789" * 7
head += " coda<br><br><em>ochre\u00a0\u00a0cafe\u0301</em> and afterwards the long margin ends. <em>offline mark proof</em></p>"
paragraph = "<p>" + "another small paragraph for measuring a painted unit. " * 64 + "</p>"
html = head + paragraph * ((2_097_152 - len(head.encode())) // len(paragraph.encode()))
```

publish a second article from `head` alone. leave it open in the workspace and restart chromium with the signed-in profile. open the large article. while it loads, select `ochre café` in the short article, press escape to leave the passage controls, and enter `ochre` in the short article’s find field. time until next match is enabled. the pre-merge quote branch also saved the mark before opening find.

**evidence.** on 2026-12-09, the baseline at `dd9f891d6` recorded 223, 7,205, 6,971 and 233 ms. in the two long samples, playwright's fill calls took 19 and 24 ms and the next-match waits took 7,121 and 6,889 ms. the pre-merge quote branch recorded 6,917, 147 and 135 ms from the input event. the browser traces show the short article was active during the query on both builds. the archived timing json and traces are under `~/.local/state/nexus-web/reader/coordinates-2/red/release-full/` and `green/release-full/` under the same root.

a separate run searched the cap-sized article directly after saving a highlight. five cold trials took 174–234 ms at `821835309` and 169–182 ms after the merge. those trials exercised the large article’s own find path.

**resolved when** find in the short article reaches an enabled next-match button within 400 ms during repeated cold and warm opens of the large article. record the input event and the enabled result in the short article’s pane and report the longest sample.
