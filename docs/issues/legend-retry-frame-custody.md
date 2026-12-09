# retry and settlement need to preserve the draft revision

`useSelectionComposer.submit` captures an authored frame. commit retry
uses that exact frame and completion clears only the revision it captured.
the legend model checks retry command kind and availability after clearing
the field. it abstracts the frame and post-submit edits. the new card
command must preserve the shipped contract.

extend journey 10 with a note and a card held after admission. edit the
field, fail the commit, retry and verify the exact command commits once
and the later edits remain editable. clear the field after failure and
verify that retry still uses the submitted frame.
