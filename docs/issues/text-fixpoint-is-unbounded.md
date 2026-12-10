# fixpoint bounds neither the tree it builds nor the time to build it

`rust/text`'s `fixpoint` parses the whole string before it checks anything, and two shapes make that parse cost far more than the string.

- **growth.** html reopens every open formatting element in each later list item. `<ul><li>` + k distinct `<b id=i>` + n × `<li>X</li>` builds k × n elements: 23 KB becomes 6 MB, 46 KB becomes 25 MB and 851 MB of memory. the shape is well nested and survives lxml and both sanitizers, which keep `id`: one epub chapter of 3,648 bytes came back as 192,648. it needs hostile markup, since without distinct attributes html caps identical elements at three.
- **foster parenting.** `markup5ever_rcdom` scans a parent's children to find a sibling, so `<table>` + n × `<i></i>` is quadratic: 2 MiB takes 24.3 s, against 0.094 s in lxml. upstream calls that crate an unsupported dom for its own tests. it is pinned at `=0.40.1` and brings `xml5ever` into the lockfile unused.

depth alone is quadratic too (`<div>` × 20,000 takes 1.15 s), but libxml2 caps a stored tree at 254 levels, so nothing stored reaches it.

**impact.** none in pr 1: its only caller is the read-only census, over sanitized strings, run by the owner. coordinates pr 4 puts every writer behind `fixpoint`, on a host with no swap, where one captured page of the first shape can exhaust memory.

**evidence.** measured through the python binding on 2026-12-09, in the review of coordinates pr 1.

**resolved when** `fixpoint` refuses in time and memory linear in its input: the 46 KB case and the 2 MiB table case each return within a second under a fixed memory ceiling, by a budget on the nodes the sink may build or by a sink of the crate's own with linked siblings, and rule 6 names the refusal beside the pass cap and the depth. owner: coordinates pr 4, before its first writer.
