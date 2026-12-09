# refusals earn a sentence too often

deferred from [the foot](../foot.md), 2026-12-09. unapproved proposal; the owner
has not ruled on it.

the stage is mostly an errata channel. at `ecb19f703` about 170 lines outside
`components/feedback` call `say(` or `.fail(`; by a rough reading of those call
sites three quarters are refusals and failures, most of the rest are unsettled
writes, and a handful are confirmations. the count is a grep, not a census.

impact: the foot makes each notice cheaper to bear without reducing how many
there are. a refused outdent of a top-level line still costs a sentence and
2.5 s, for a fact the caret already shows.

proposal: sort every producer into three bins and move it accordingly.

- **felt only.** the act had no effect and the reason is evident at the locus
  (an outdent at the margin, a move past the first line). a `Tick` and no row.
  this needs a refusal path that reaches `feel` without `say`.
- **at the locus.** the reason belongs to one control or field (`Field`, `Fact`).
- **at the foot.** background failures, unsettled and at-risk writes, and
  refusals whose reason the locus cannot show.

evidence to gather first: the real census by bin, from the call sites.

resolved when each producer is assigned a bin, the owner has ruled on the
felt-only bin, and the foot carries only the third.
