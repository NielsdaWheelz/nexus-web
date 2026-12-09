# the card reminder says only "cards due"

noted 2026-12-09 while auditing notices for [the foot](../foot.md); left out of
that cut by the owner.

`apps/android/app/src/main/java/app/nexus/android/CardReminderReceiver.kt:171`
posts the app's one os notification with the title `cards due` and no text. the
receiver has the day's count in hand (`counts.optInt(date, 0)`, `:162`) and
discards it.

impact: the notification cannot be triaged from the shade. three cards and
ninety read the same.

not established: whether the forecast count at fire time is trustworthy enough
to print (it is the last synced forecast, not a live read), and whether the
owner wants a number on the lock screen.

resolved when the notification states what is due in the print lexicon, or the
owner rules that the bare title stands.
