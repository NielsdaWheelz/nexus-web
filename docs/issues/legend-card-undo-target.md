# the card notice needs an exact undo target

[journey 6](../legend.md#proof-and-delivery) requires undo to remove the
card whose notice offers it. `OutlineHistory.captureLinkedNote` reserves
its group before commit. generic undo takes the top group at the time of
the tap. if the first notice remains when the second card is admitted,
its button can apply to the second card, even while that card is pending.

bind the action to its history group and have history reject an ineligible
group. qualify by holding a second card and tapping the first notice,
then repeat with the first group retired by ordinary history.
