# a habit's circle on a past day shows today's check

found 2026-11-17 at ef44ba92d, reviewing a notes redesign against the code. read in
the source; not reproduced in a lab.

## problem

a habit row's checkbox is checked when `work.habit_dates` includes TODAY, wherever
the row stands. in an older day's outline the same note therefore shows today's
state, not that day's record.

## impact

the journal sets each day as its own place. a checked circle under Saturday reads
as "done on Saturday" when it means "done today", and an unchecked one reads as a
missed day when Saturday's record may exist. the control's accessible name is
honest (`mark done today`, `clear today's check`); its picture is not.

## evidence

- `apps/web/src/lib/notes/work.ts:85` checks `work.habit_dates.includes(today)`,
  and the command uses the same date.
- `apps/web/src/components/notes/OutlineEditorRow.tsx:56` supplies today to the
  check in the journal. the containing page date is absent from this interface.

## open question

this may be intended: a habit is one note, and its checkbox is today's control.
if so, the fix is in the drawing, not the rule.

## resolved when

one of these holds, by the owner's ruling:

- in a dated page, a habit row reflects that page's date (and writes to it), or
- in a dated page other than today, a habit row draws no check state, or
- the owner confirms the control always shows today and the row makes that scope visible.
