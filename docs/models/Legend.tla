------------------------------- MODULE Legend -------------------------------
(* The reader's passage instrument on a phone: a legend of five signs over a
   field. One pane, one subject. docs/legend.md states the rules; this checks
   that they are consistent and that three tempting shortcuts are not.

   Abstracted: colours, why a capture fails, the first note's own draft in the
   slip (not modelled; the guard that protects the field's words protects it),
   the desktop surface (the same machine
   with the field always open), the nexus slip, wall time. *)
EXTENDS TLC

CONSTANTS
  Banded,   \* mutation: a refusal or failure takes a row inside the bar
  Silent,   \* mutation: a tap that cannot act does nothing and says nothing
  Loose     \* mutation: a touch on the reader releases the bar even with words

VARIABLES
  subject,   \* "None" | "Fresh" (a selection, captured here) | "Reopened" (a mark tapped)
  frozen,    \* the passage is fixed; FALSE while the native selection is still live
  marked,    \* a highlight exists for the subject
  noted,     \* that highlight has a note
  field,     \* "Closed" | "Note" | "Card": the draft field and the sign that lit it
  words,     \* "Empty" | "Some": the draft
  noteOpen,  \* a reopened mark's own note is open in the slip
  over,      \* "None" | "Fan" | "Menu": what floats above the legend
  mode,      \* "Legend" | "Adjust": five signs, or apply and cancel
  op,        \* "Idle" | "Mark" | "Note" | "Card": the commit in flight
  failed,    \* "No" | "Commit" (retry stands on the brow) | "Orphan" (the mark under the words was deleted)
  pointer,   \* "Up" | "Down": a finger on the bar
  band,      \* a feedback row inside the bar (only under Banded)
  told       \* the last sign that answered with a reason instead of an act; "Discarded" after a confirmed loss

vars == <<subject, frozen, marked, noted, field, words, noteOpen, over, mode, op, failed, pointer, band, told>>

TypeOK ==
  /\ subject \in {"None", "Fresh", "Reopened"}
  /\ frozen \in BOOLEAN /\ marked \in BOOLEAN /\ noted \in BOOLEAN
  /\ field \in {"Closed", "Note", "Card"}
  /\ words \in {"Empty", "Some"}
  /\ noteOpen \in BOOLEAN
  /\ over \in {"None", "Fan", "Menu"}
  /\ mode \in {"Legend", "Adjust"}
  /\ op \in {"Idle", "Mark", "Note", "Card"}
  /\ failed \in {"No", "Commit", "Lost", "Orphan"}
  /\ pointer \in {"Up", "Down"}
  /\ band \in BOOLEAN
  /\ told \in {"None", "Highlight", "Note", "Ask", "Card", "More", "Discarded"}

Init ==
  /\ subject = "None" /\ frozen = FALSE /\ marked = FALSE /\ noted = FALSE
  /\ field = "Closed" /\ words = "Empty" /\ noteOpen = FALSE
  /\ over = "None" /\ mode = "Legend" /\ op = "Idle" /\ failed = "No"
  /\ pointer = "Up" /\ band = FALSE /\ told = "None"

(* What takes room. The fan and the menu float; they are not in it. *)
Slip == IF subject = "Reopened" /\ (noted \/ noteOpen) THEN "Note"
        ELSE IF subject # "None" /\ field # "Closed" THEN "Passage" ELSE "None"
Layout == <<subject, mode, field # "Closed", Slip, band>>

Busy == op # "Idle" \/ failed # "No"
Can == frozen /\ ~Busy          \* a sign may commit

(* The bar leaves. *)
Leave(why) ==
  /\ subject' = "None" /\ frozen' = FALSE /\ marked' = FALSE /\ noted' = FALSE
  /\ field' = "Closed" /\ words' = "Empty" /\ noteOpen' = FALSE
  /\ over' = "None" /\ mode' = "Legend" /\ op' = "Idle" /\ failed' = "No"
  /\ pointer' = "Up" /\ band' = FALSE /\ told' = why
Gone == Leave("None")

(* A sign answers with its reason. Under Banded the reason takes a row. *)
Tell(sign) ==
  /\ told' = sign /\ pointer' = "Up" /\ band' = (band \/ Banded)
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, over, mode, op, failed>>

\* the reader

Open(kind, hasNote) ==
  /\ pointer = "Up" /\ words = "Empty" /\ op = "Idle" /\ mode = "Legend"
  /\ subject' = kind /\ frozen' = (kind = "Reopened") /\ marked' = (kind = "Reopened")
  /\ noted' = hasNote /\ field' = "Closed" /\ noteOpen' = FALSE /\ over' = "None"
  /\ failed' = "No" /\ band' = FALSE /\ told' = "None"
  /\ UNCHANGED <<words, mode, op, pointer>>
Select == Open("Fresh", FALSE)
TapMark == \E n \in BOOLEAN : Open("Reopened", n)

(* The native selection collapses before anything of the bar was touched. *)
Collapse == subject = "Fresh" /\ ~frozen /\ pointer = "Up" /\ Gone

(* A touch on the reader. It closes what floats, else releases a bar with nothing at stake. *)
TouchCloses ==
  /\ pointer = "Up" /\ over # "None" /\ over' = "None"
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, mode, op, failed, pointer, band, told>>
Release ==
  /\ subject # "None" /\ frozen /\ pointer = "Up" /\ over = "None" /\ mode = "Legend"
  /\ op = "Idle" /\ (words = "Empty" \/ Loose)
  /\ Gone
EscapeDiscard ==   \* escape, and the existing loss confirmation answered yes
  /\ subject # "None" /\ pointer = "Up" /\ over = "None" /\ mode = "Legend" /\ op = "Idle" /\ words = "Some"
  /\ Leave("Discarded")

\* the bar

Press ==   \* pointerdown on the bar fixes the passage before focus can collapse it; a bad range does not fix
  /\ subject # "None" /\ pointer = "Up"
  /\ pointer' = "Down" /\ frozen' \in (IF frozen THEN {TRUE} ELSE {TRUE, FALSE})
  /\ UNCHANGED <<subject, marked, noted, field, words, noteOpen, over, mode, op, failed, band, told>>

Signs == pointer = "Down" /\ mode = "Legend" /\ over = "None"
Lift == pointer' = "Up"

TapHighlight ==
  /\ Signs
  /\ \/ /\ Can /\ ~marked /\ op' = "Mark" /\ Lift
        /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, over, mode, failed, band, told>>
     \/ /\ Can /\ marked /\ over' = "Fan" /\ Lift
        /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, mode, op, failed, band, told>>
     \/ ~Can /\ ~Silent /\ Tell("Highlight")
Hold ==   \* the fan opens under a finger that has not lifted
  /\ Signs /\ Can /\ over' = "Fan"
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, mode, op, failed, pointer, band, told>>
Pick ==   \* lifted on a colour, or one tapped: mark or recolour
  /\ over = "Fan" /\ ~Busy /\ op' = "Mark" /\ over' = "None" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, mode, failed, band, told>>
LiftKeeps ==   \* lifted on the sign itself: the fan stays, to be tapped
  /\ pointer = "Down" /\ over = "Fan" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, over, mode, op, failed, band, told>>
CloseOver ==
  /\ over # "None" /\ over' = "None" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, mode, op, failed, band, told>>

TapNote ==
  /\ Signs
  /\ \/ /\ subject = "Reopened" /\ marked /\ noteOpen' = TRUE /\ Lift   \* its own note; the draft stays
        /\ UNCHANGED <<subject, frozen, marked, noted, field, words, over, mode, op, failed, band, told>>
     \/ subject = "Reopened" /\ ~marked /\ ~Silent /\ Tell("Note")       \* the mark is gone; it says so
     \/ /\ subject = "Fresh" /\ frozen /\ words = "Empty" /\ field' = (IF field = "Note" THEN "Closed" ELSE "Note") /\ Lift
        /\ UNCHANGED <<subject, frozen, marked, noted, words, noteOpen, over, mode, op, failed, band, told>>
     \/ /\ subject = "Fresh" /\ words = "Some" /\ Can /\ op' = "Note" /\ Lift
        /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, over, mode, failed, band, told>>
     \/ subject = "Fresh" /\ (~frozen \/ (words = "Some" /\ ~Can)) /\ ~Silent /\ Tell("Note")

AskGo == Signs /\ Can /\ Gone           \* the librarian opens holding the passage and the words
TapAsk ==
  \/ AskGo
  \/ Signs /\ Can /\ Tell("Ask")        \* the workspace declined; it says so
  \/ Signs /\ ~Can /\ ~Silent /\ Tell("Ask")

TapCard ==
  /\ Signs
  /\ \/ /\ frozen /\ words = "Empty" /\ field' = (IF field = "Card" THEN "Closed" ELSE "Card") /\ Lift
        /\ UNCHANGED <<subject, frozen, marked, noted, words, noteOpen, over, mode, op, failed, band, told>>
     \/ /\ words = "Some" /\ Can /\ op' = "Card" /\ Lift
        /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, over, mode, failed, band, told>>
     \/ (~frozen \/ (words = "Some" /\ ~Can)) /\ ~Silent /\ Tell("Card")

TapMore ==
  /\ Signs
  /\ \/ /\ frozen /\ failed \notin {"Orphan", "Lost"} /\ over' = "Menu" /\ Lift
        /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, mode, op, failed, band, told>>
     \/ (~frozen \/ failed \in {"Orphan", "Lost"}) /\ ~Silent /\ Tell("More")
MenuAdjust ==
  /\ over = "Menu" /\ pointer = "Up" /\ ~Busy /\ mode' = "Adjust" /\ over' = "None"
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, op, failed, pointer, band, told>>
Orphaned ==     \* words outlive their mark: the draft stays and says the highlight is gone
  IF words = "Empty" THEN Gone
  ELSE /\ marked' = FALSE /\ noted' = FALSE /\ noteOpen' = FALSE /\ failed' = "Orphan" /\ over' = "None"
       /\ band' = (band \/ Banded)
       /\ UNCHANGED <<subject, frozen, field, words, mode, op, pointer, told>>
MenuDelete == over = "Menu" /\ pointer = "Up" /\ marked /\ op = "Idle" /\ Orphaned
ElsewhereDelete ==   \* another pane or device, at any moment: a menu open, a finger down, a commit running
  /\ marked
  /\ IF op = "Idle" THEN Orphaned
     ELSE /\ marked' = FALSE /\ noted' = FALSE /\ noteOpen' = FALSE /\ failed' = "Lost"
          /\ UNCHANGED <<subject, frozen, field, words, over, mode, op, pointer, band, told>>
EndAdjust ==    \* apply or cancel
  /\ mode = "Adjust" /\ pointer = "Down" /\ mode' = "Legend" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, over, op, failed, band, told>>

Type ==
  /\ field # "Closed" /\ pointer = "Up" /\ words' = "Some"
  /\ UNCHANGED <<subject, frozen, marked, noted, field, noteOpen, over, mode, op, failed, pointer, band, told>>
ClearField ==   \* an orphaned draft has no subject left; cleared, it leaves
  /\ words = "Some" /\ op = "Idle"
  /\ IF failed = "Orphan" THEN Gone
     ELSE /\ words' = "Empty"
          /\ UNCHANGED <<subject, frozen, marked, noted, field, noteOpen, over, mode, op, failed, pointer, band, told>>

\* commits settle whenever they settle, a finger down or not

MarkDone ==   \* first try or retry: a retry that lands takes its notice off the brow
  /\ op = "Mark" /\ failed \in {"No", "Commit"} /\ op' = "Idle" /\ marked' = TRUE
  /\ failed' = "No" /\ band' = (IF failed = "Commit" THEN FALSE ELSE band)
  /\ UNCHANGED <<subject, frozen, noted, field, words, noteOpen, over, mode, pointer, told>>
SentNote == op = "Note" /\ failed \in {"No", "Commit"} /\ Gone
SentCard == op = "Card" /\ failed \in {"No", "Commit"} /\ Gone
SettleLost ==   \* the commit ran on a mark that went; the engine looks again when it settles
  /\ op # "Idle" /\ failed = "Lost"
  /\ IF words = "Empty" THEN Gone
     ELSE /\ op' = "Idle" /\ failed' = "Orphan" /\ over' = "None" /\ band' = (band \/ Banded)
          /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, mode, pointer, told>>
Fails ==    \* the words stay; the notice stands on the brow, which has no height
  /\ op # "Idle" /\ failed \in {"No", "Commit"} /\ op' = "Idle" /\ failed' = "Commit" /\ band' = (band \/ Banded)
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, over, mode, pointer, told>>
Retry ==    \* the failure stands on the brow while its retry runs
  /\ failed = "Commit" /\ op = "Idle" /\ pointer = "Up"
  /\ \E k \in {"Mark", "Note", "Card"} : (k # "Mark" => words = "Some") /\ op' = k
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteOpen, over, mode, failed, pointer, band, told>>

Next ==
  \/ Select \/ TapMark \/ Collapse \/ TouchCloses \/ Release \/ EscapeDiscard
  \/ Press \/ TapHighlight \/ Hold \/ Pick \/ LiftKeeps \/ CloseOver \/ TapNote \/ TapAsk \/ TapCard \/ TapMore
  \/ MenuAdjust \/ MenuDelete \/ ElsewhereDelete \/ EndAdjust \/ Type \/ ClearField
  \/ MarkDone \/ SentNote \/ SentCard \/ SettleLost \/ Fails \/ Retry

Spec == Init /\ [][Next]_vars

\* what must hold

(* Every state is one the bar can draw. *)
Legal ==
  /\ subject = "None" => field = "Closed" /\ words = "Empty" /\ over = "None" /\ mode = "Legend" /\ ~noteOpen /\ op = "Idle" /\ pointer = "Up"
  /\ ~frozen => field = "Closed" /\ words = "Empty" /\ over = "None" /\ op = "Idle"
  /\ subject = "Reopened" => frozen /\ (marked \/ failed \in {"Lost", "Orphan"})
  /\ failed = "Lost" => op # "Idle" /\ ~marked
  /\ op # "Idle" => failed # "Orphan"
  /\ failed = "Orphan" => words = "Some" /\ ~marked
  /\ words = "Some" => field # "Closed"
  /\ field = "Note" => subject = "Fresh"
  /\ noteOpen => subject = "Reopened" /\ marked
  /\ over # "None" => subject # "None" /\ mode = "Legend"
  /\ noted => marked

(* A pressed sign always answers: it acts, or it says why not. *)
Answers ==
  /\ Signs => ENABLED TapHighlight /\ ENABLED TapNote /\ ENABLED TapAsk /\ ENABLED TapCard /\ ENABLED TapMore
  /\ pointer = "Down" /\ over # "None" => ENABLED CloseOver
  /\ pointer = "Down" /\ mode = "Adjust" => ENABLED EndAdjust

(* A bar with nothing at stake can always be released by touching the page; words can always be cleared. *)
Free ==
  /\ subject # "None" /\ frozen /\ pointer = "Up" /\ over = "None" /\ mode = "Legend" /\ op = "Idle" /\ words = "Empty" => ENABLED Release
  /\ words = "Some" /\ op = "Idle" => ENABLED ClearField

(* Nothing takes or gives room under a finger that is down, unless the subject itself goes:
   the bar's departure, or its mark deleted from elsewhere. *)
Still == [][pointer = "Down" /\ pointer' = "Down" => Layout' = Layout \/ ElsewhereDelete]_vars

(* Without the exemption: fails, and shows why the exemption is stated. Not in Legend.cfg. *)
StillStrict == [][pointer = "Down" /\ pointer' = "Down" => Layout' = Layout]_vars

(* Words leave only by being sent, cleared, or discarded on purpose. The first note's own
   draft in the slip is not modelled; the guard that protects it is the one that protects these. *)
Kept == [][words = "Some" /\ words' = "Empty" => ClearField \/ SentNote \/ SentCard \/ AskGo \/ EscapeDiscard]_vars
=============================================================================
