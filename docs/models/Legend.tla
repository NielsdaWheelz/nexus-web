------------------------------- MODULE Legend -------------------------------
(* The passage instrument in one phone pane. A submitted body has one of two
   payloads, A or B. An edit marks its revision as later even when the text is
   identical. The reopened mark's first note is independent of the field and
   read-only while its frame is held. Receipt payloads witness what settled.

   Abstracted: colours, individual text edits, source validation, account
   recovery after the bar closes, desktop, Nexus and wall time. *)
EXTENDS TLC

CONSTANTS
  Banded,   \* mutation: refusal or failure takes a row inside the bar
  Silent,   \* mutation: a tap that cannot act says and does nothing
  Loose     \* mutation: a page tap releases a bar with field words

VARIABLES
  subject,   \* "None" | "Fresh" | "Reopened"
  frozen,    \* the passage is fixed
  marked,    \* the highlight exists
  noted,     \* the highlight has a saved annotation
  field,     \* "Closed" | "Note" | "Card": the lit field
  words,     \* "Empty" | "A" | "B": the editable field
  noteDraft, \* "Closed" | "Blank" | "Words": the reopened mark's first note
  over,      \* "None" | "Fan" | "Menu"
  mode,      \* "Legend" | "Adjust"
  op,        \* "Idle" or the command in flight
  failed,    \* "No" | failed command | "Lost" (during commit) | "Orphan"
  frame,     \* <<submitted body or "None", later field revision>>
  receipt,   \* the last successfully written body, distinct from the field
  pointer,   \* physical contact, even if the bar has gone
  band,      \* a feedback row inside the bar (only under Banded)
  told       \* <<sign or departure, reason>>

vars == <<subject, frozen, marked, noted, field, words, noteDraft, over, mode, op, failed, frame, receipt, pointer, band, told>>
FieldWrites == {"Note", "Card"}
Commands == FieldWrites \cup {"FirstNote", "Mark"}
Payloads == {"A", "B"}
NoFrame == <<"None", FALSE>>
NoWork == words = "Empty" /\ noteDraft # "Words"

TypeOK ==
  /\ subject \in {"None", "Fresh", "Reopened"}
  /\ frozen \in BOOLEAN /\ marked \in BOOLEAN /\ noted \in BOOLEAN
  /\ field \in {"Closed", "Note", "Card"}
  /\ words \in Payloads \cup {"Empty"}
  /\ noteDraft \in {"Closed", "Blank", "Words"}
  /\ over \in {"None", "Fan", "Menu"}
  /\ mode \in {"Legend", "Adjust"}
  /\ op \in {"Idle"} \cup Commands
  /\ failed \in {"No", "Lost", "Orphan"} \cup Commands
  /\ frame \in {NoFrame, <<"Slip", FALSE>>} \cup (Payloads \X BOOLEAN)
  /\ receipt \in Payloads \cup {"None", "Slip"}
  /\ pointer \in {"Up", "Down"}
  /\ band \in BOOLEAN
  /\ told \in {"None", "Highlight", "Note", "Ask", "Card", "More", "Discarded"}
               \X {"None", "Busy", "Failed", "Deleted", "Unfixed", "Workspace", "EmptyNote"}

Init ==
  /\ subject = "None" /\ frozen = FALSE /\ marked = FALSE /\ noted = FALSE
  /\ field = "Closed" /\ words = "Empty" /\ noteDraft = "Closed"
  /\ over = "None" /\ mode = "Legend" /\ op = "Idle" /\ failed = "No"
  /\ frame = NoFrame /\ receipt = "None"
  /\ pointer = "Up" /\ band = FALSE /\ told = <<"None", "None">>

(* The fan and the menu float, so neither takes room. *)
Slip == IF subject = "Reopened" /\ (noted \/ noteDraft # "Closed") THEN "Note"
        ELSE IF subject # "None" /\ field # "Closed" THEN "Passage" ELSE "None"
Layout == <<subject, mode, field # "Closed", Slip, band>>

Blocked ==
  IF op # "Idle" THEN "Busy"
  ELSE IF failed = "Orphan" THEN "Deleted"
  ELSE IF failed \in Commands THEN "Failed"
  ELSE IF ~frozen THEN "Unfixed"
  ELSE "None"
Can == Blocked = "None"

(* If a sealed command is still held when the bar closes, account recovery
   takes custody. That separate account machine is outside this model. *)
Leave(why) ==
  /\ subject' = "None" /\ frozen' = FALSE /\ marked' = FALSE /\ noted' = FALSE
  /\ field' = "Closed" /\ words' = "Empty" /\ noteDraft' = "Closed"
  /\ over' = "None" /\ mode' = "Legend" /\ op' = "Idle" /\ failed' = "No"
  /\ frame' = NoFrame /\ band' = FALSE /\ told' = <<why, "None">>
Gone == Leave("None") /\ UNCHANGED <<pointer, receipt>>

Tell(sign, reason) ==
  /\ told' = <<sign, reason>> /\ pointer' = "Up" /\ band' = (band \/ Banded)
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, over, mode, op, failed, frame, receipt>>

\* The reader

Open(kind, hasNote) ==
  /\ pointer = "Up" /\ NoWork /\ op = "Idle" /\ mode = "Legend"
  /\ subject' = kind /\ frozen' = (kind = "Reopened") /\ marked' = (kind = "Reopened")
  /\ noted' = hasNote /\ field' = "Closed" /\ noteDraft' = "Closed" /\ over' = "None"
  /\ failed' = "No" /\ frame' = NoFrame /\ band' = FALSE /\ told' = <<"None", "None">>
  /\ UNCHANGED <<words, mode, op, pointer, receipt>>
Select == Open("Fresh", FALSE)
TapMark == \E n \in BOOLEAN : Open("Reopened", n)

Collapse == subject = "Fresh" /\ ~frozen /\ pointer = "Up" /\ Gone
TouchCloses ==
  /\ pointer = "Up" /\ over # "None" /\ over' = "None"
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, mode, op, failed, frame, receipt, pointer, band, told>>
Release ==
  /\ subject # "None" /\ frozen /\ pointer = "Up" /\ over = "None" /\ mode = "Legend"
  /\ op = "Idle" /\ (NoWork \/ (Loose /\ noteDraft # "Words"))
  /\ Gone
EscapeDiscard ==   \* the existing loss confirmation answered yes
  /\ subject # "None" /\ pointer = "Up" /\ over = "None" /\ mode = "Legend" /\ op = "Idle" /\ ~NoWork
  /\ Leave("Discarded") /\ UNCHANGED <<pointer, receipt>>

\* The bar

Press ==
  /\ subject # "None" /\ pointer = "Up"
  /\ pointer' = "Down" /\ frozen' \in (IF frozen THEN {TRUE} ELSE {TRUE, FALSE})
  /\ UNCHANGED <<subject, marked, noted, field, words, noteDraft, over, mode, op, failed, frame, receipt, band, told>>

Signs == subject # "None" /\ pointer = "Down" /\ mode = "Legend" /\ over = "None"
Lift == pointer' = "Up"
LiftAfterDeparture ==
  /\ subject = "None" /\ pointer = "Down" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, over, mode, op, failed, frame, receipt, band, told>>

Tap(sign, act) == Signs /\ IF Can THEN act ELSE ~Silent /\ Tell(sign, Blocked)
TapHighlight == Tap("Highlight",
  \/ /\ ~marked /\ op' = "Mark" /\ Lift
     /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, over, mode, failed, frame, receipt, band, told>>
  \/ /\ marked /\ over' = "Fan" /\ Lift
     /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, mode, op, failed, frame, receipt, band, told>>)
Hold ==
  /\ Signs /\ Can /\ over' = "Fan"
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, mode, op, failed, frame, receipt, pointer, band, told>>
Pick ==
  /\ over = "Fan" /\ Can /\ op' = "Mark" /\ over' = "None" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, mode, failed, frame, receipt, band, told>>
LiftKeeps ==
  /\ pointer = "Down" /\ over = "Fan" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, over, mode, op, failed, frame, receipt, band, told>>
CloseOver ==
  /\ over # "None" /\ over' = "None" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, mode, op, failed, frame, receipt, band, told>>

OpenField(sign) ==
  /\ words = "Empty" /\ field' = (IF field = sign THEN "Closed" ELSE sign) /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, words, noteDraft, over, mode, op, failed, frame, receipt, band, told>>
Submit(command, body) ==
  /\ op' = command /\ frame' = <<body, FALSE>> /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, over, mode, failed, receipt, band, told>>

TapNote == Tap("Note",
  \/ /\ subject = "Reopened"
     /\ CASE noteDraft = "Words" -> Submit("FirstNote", "Slip")
          [] noteDraft = "Blank" -> Tell("Note", "EmptyNote")
          [] OTHER -> /\ noteDraft' = IF noted THEN "Closed" ELSE "Blank"
                      /\ Lift
                      /\ UNCHANGED <<subject, frozen, marked, noted, field, words, over, mode, op, failed, frame, receipt, band, told>>
  \/ /\ subject = "Fresh"
     /\ IF words = "Empty" THEN OpenField("Note") ELSE Submit("Note", words))
FirstNoteEnter ==
  /\ pointer = "Up" /\ mode = "Legend" /\ over = "None" /\ noteDraft = "Words" /\ Can
  /\ Submit("FirstNote", "Slip")
TapCard == Tap("Card", IF words = "Empty" THEN OpenField("Card") ELSE Submit("Card", words))

AskGo ==
  /\ Signs /\ Can /\ Lift /\ UNCHANGED receipt
  /\ IF noteDraft # "Words" THEN Leave("None")
     ELSE /\ words' = "Empty"
          /\ UNCHANGED <<subject, frozen, marked, noted, field, noteDraft, over, mode, op, failed, frame, band, told>>
TapAsk == Tap("Ask", AskGo \/ Tell("Ask", "Workspace"))

TapMore == Tap("More",
  /\ over' = "Menu" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, mode, op, failed, frame, receipt, band, told>>)
MenuAdjust ==
  /\ over = "Menu" /\ pointer = "Up" /\ Can /\ mode' = "Adjust" /\ over' = "None"
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, op, failed, frame, receipt, pointer, band, told>>
EndAdjust ==
  /\ mode = "Adjust" /\ pointer = "Down" /\ mode' = "Legend" /\ Lift
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, over, op, failed, frame, receipt, band, told>>

Orphaned ==
  IF NoWork THEN Gone
  ELSE /\ marked' = FALSE /\ noted' = FALSE /\ failed' = "Orphan"
       /\ over' = "None" /\ frame' = NoFrame /\ band' = (band \/ Banded)
       /\ UNCHANGED <<subject, frozen, field, words, noteDraft, mode, op, receipt, pointer, told>>
MenuDelete == over = "Menu" /\ pointer = "Up" /\ marked /\ op = "Idle" /\ Orphaned
ElsewhereDelete ==
  /\ marked
  /\ IF op = "Idle" THEN Orphaned
     ELSE /\ marked' = FALSE /\ noted' = FALSE /\ failed' = "Lost"
          /\ UNCHANGED <<subject, frozen, field, words, noteDraft, over, mode, op, frame, receipt, pointer, band, told>>

EditedFrame == IF frame[1] \in Payloads THEN <<frame[1], TRUE>> ELSE frame
TypeField ==
  /\ field # "Closed" /\ pointer = "Up" /\ words' \in Payloads /\ frame' = EditedFrame
  /\ UNCHANGED <<subject, frozen, marked, noted, field, noteDraft, over, mode, op, failed, receipt, pointer, band, told>>
EditFirstNote ==
  /\ marked /\ noteDraft # "Closed" /\ op # "FirstNote" /\ failed # "FirstNote" /\ pointer = "Up"
  /\ noteDraft' \in {"Blank", "Words"}
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, over, mode, op, failed, frame, receipt, pointer, band, told>>
ClearField ==
  /\ words # "Empty" /\ pointer = "Up"
  /\ IF failed = "Orphan" /\ noteDraft # "Words" THEN Gone
     ELSE /\ words' = "Empty" /\ frame' = EditedFrame
          /\ UNCHANGED <<subject, frozen, marked, noted, field, noteDraft, over, mode, op, failed, receipt, pointer, band, told>>

\* Commits settle with or without a finger on the bar.

Settles == op # "Idle" /\ failed \in {"No", op}
EndCommit == op' = "Idle" /\ failed' = "No" /\ frame' = NoFrame
MarkDone ==
  /\ op = "Mark" /\ Settles /\ EndCommit /\ marked' = TRUE
  /\ band' = (IF failed = op THEN FALSE ELSE band)
  /\ UNCHANGED <<subject, frozen, noted, field, words, noteDraft, over, mode, receipt, pointer, told>>
SentField ==
  /\ op \in FieldWrites /\ Settles /\ receipt' = frame[1] /\ UNCHANGED pointer
  /\ IF ~frame[2] /\ noteDraft # "Words" THEN Leave("None")
     ELSE /\ EndCommit /\ marked' = TRUE /\ noted' = (noted \/ op = "Note")
          /\ words' = IF frame[2] THEN words ELSE "Empty"
          /\ band' = (IF failed = op THEN FALSE ELSE band)
          /\ UNCHANGED <<subject, frozen, field, noteDraft, over, mode, told>>
FirstNoteDone ==
  /\ op = "FirstNote" /\ Settles /\ receipt' = frame[1] /\ UNCHANGED pointer
  /\ IF words = "Empty" THEN Leave("None")
     ELSE /\ EndCommit /\ noted' = TRUE /\ noteDraft' = "Closed"
          /\ band' = (IF failed = op THEN FALSE ELSE band)
          /\ UNCHANGED <<subject, frozen, marked, field, words, over, mode, told>>
SettleLost ==
  /\ op # "Idle" /\ failed = "Lost"
  /\ IF NoWork THEN Gone
     ELSE /\ op' = "Idle" /\ failed' = "Orphan" /\ over' = "None" /\ frame' = NoFrame
          /\ band' = (band \/ Banded)
          /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, mode, receipt, pointer, told>>
Fails ==
  /\ Settles /\ op' = "Idle" /\ failed' = op /\ band' = (band \/ Banded)
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, over, mode, frame, receipt, pointer, told>>
Retry ==
  /\ failed \in Commands /\ op = "Idle" /\ pointer = "Up" /\ op' = failed
  /\ UNCHANGED <<subject, frozen, marked, noted, field, words, noteDraft, over, mode, failed, frame, receipt, pointer, band, told>>

Next ==
  \/ Select \/ TapMark \/ Collapse \/ TouchCloses \/ Release \/ EscapeDiscard
  \/ Press \/ TapHighlight \/ Hold \/ Pick \/ LiftKeeps \/ CloseOver \/ LiftAfterDeparture \/ TapNote \/ FirstNoteEnter \/ TapAsk \/ TapCard \/ TapMore
  \/ MenuAdjust \/ MenuDelete \/ ElsewhereDelete \/ EndAdjust \/ TypeField \/ EditFirstNote \/ ClearField
  \/ MarkDone \/ SentField \/ FirstNoteDone \/ SettleLost \/ Fails \/ Retry

Spec == Init /\ [][Next]_vars

\* Invariants and transition contracts

Legal ==
  /\ subject = "None" => field = "Closed" /\ NoWork /\ noteDraft = "Closed" /\ over = "None" /\ mode = "Legend" /\ op = "Idle"
  /\ ~frozen => field = "Closed" /\ NoWork /\ over = "None" /\ op = "Idle"
  /\ subject = "Reopened" => frozen /\ (marked \/ failed \in {"Lost", "Orphan"})
  /\ failed = "Lost" => op # "Idle" /\ ~marked
  /\ op # "Idle" => failed # "Orphan"
  /\ failed = "Orphan" => ~NoWork /\ ~marked
  /\ words # "Empty" => field # "Closed"
  /\ field = "Note" => subject = "Fresh"
  /\ noteDraft # "Closed" => subject = "Reopened" /\ ~noted
  /\ over # "None" => subject # "None" /\ mode = "Legend"
  /\ noted => marked

FrameShape ==
  LET command == IF op = "Idle" THEN failed ELSE op IN
    CASE command \in FieldWrites -> frame[1] \in Payloads
      [] command = "FirstNote" -> frame = <<"Slip", FALSE>> /\ noteDraft = "Words"
      [] OTHER -> frame = NoFrame
SameRetry == failed \in Commands /\ op # "Idle" => op = failed
RetryAvailable == failed \in Commands /\ op = "Idle" /\ pointer = "Up" => ENABLED Retry
LossReasons ==
  /\ failed = "Lost" => Blocked = "Busy"
  /\ failed = "Orphan" => Blocked = "Deleted"

Answers ==
  /\ Signs =>
    /\ ENABLED (TapHighlight /\ Lift)
    /\ ENABLED (TapNote /\ Lift)
    /\ ENABLED (TapAsk /\ Lift)
    /\ ENABLED (TapCard /\ Lift)
    /\ ENABLED (TapMore /\ Lift)
  /\ pointer = "Down" /\ over # "None" => ENABLED CloseOver
  /\ pointer = "Down" /\ mode = "Adjust" => ENABLED EndAdjust
  /\ subject = "None" /\ pointer = "Down" => ENABLED LiftAfterDeparture

BlockedAnswers == [][Signs /\ ~Can =>
  /\ (TapHighlight => Tell("Highlight", Blocked))
  /\ (TapNote => Tell("Note", Blocked))
  /\ (TapAsk => Tell("Ask", Blocked))
  /\ (TapCard => Tell("Card", Blocked))
  /\ (TapMore => Tell("More", Blocked))]_vars

Free ==
  /\ subject # "None" /\ frozen /\ pointer = "Up" /\ over = "None" /\ mode = "Legend" /\ op = "Idle" /\ NoWork => ENABLED Release
  /\ words # "Empty" /\ pointer = "Up" => ENABLED ClearField
  /\ frame[1] \in Payloads /\ words # "Empty" /\ pointer = "Up" =>
    /\ ENABLED (TypeField /\ words' = words /\ frame'[2])
    /\ ENABLED (ClearField /\ frame'[2])

Still == [][pointer = "Down" /\ pointer' = "Down" =>
  \/ Layout' = Layout
  \/ (SentField \/ FirstNoteDone \/ SettleLost) /\ subject' = "None"
  \/ ElsewhereDelete /\ (subject' = "None" \/ UNCHANGED <<subject, mode, field, band>>)]_vars

StillStrict == [][pointer = "Down" /\ pointer' = "Down" => Layout' = Layout]_vars
Kept == [][words # "Empty" /\ words' = "Empty" => ClearField \/ SentField \/ AskGo \/ EscapeDiscard]_vars

FrameKept == [][
  /\ (frame # NoFrame /\ frame' # NoFrame => frame'[1] = frame[1] /\ (frame[2] => frame'[2]))
  /\ (frame[1] \in Payloads /\ frame' # NoFrame /\ words' # words => frame'[2])
  /\ ((SentField \/ FirstNoteDone) => receipt' = frame[1])
  /\ (frame = NoFrame /\ frame' # NoFrame => frame'[1] = IF op' = "FirstNote" THEN "Slip" ELSE words)
]_vars
LaterWordsKept == [][SentField /\ frame[2] => UNCHANGED words]_vars
IndependentDrafts == [][
  /\ ((EditFirstNote \/ FirstNoteDone) => UNCHANGED words)
  /\ (noteDraft = "Words" /\ noteDraft' # "Words" => EditFirstNote \/ FirstNoteDone \/ EscapeDiscard)
]_vars
=============================================================================
