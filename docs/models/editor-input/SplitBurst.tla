----------------------------- MODULE SplitBurst -----------------------------
EXTENDS Integers, Sequences

CONSTANTS Immediate, MaxTyped
VARIABLES phase, rows, caret, typed, pending, disk
vars == <<phase, rows, caret, typed, pending, disk>>

InitialRows == << <<"a", "b">> >>
InitialCaret == [row |-> 1, at |-> 1]
AfterSplit == [row |-> 2, at |-> 0]
EnterEdit == [kind |-> "split", row |-> 1, at |-> 1, value |-> ""]
TypeEdit(c) == [kind |-> "type", row |-> caret.row, at |-> caret.at, value |-> c]

\* Rows and offsets are stable identifiers in this two-row model.
Apply(doc, e) ==
  LET body == doc[e.row]
      left == SubSeq(body, 1, e.at)
      right == SubSeq(body, e.at + 1, Len(body))
  IN IF e.kind = "split" THEN <<left, right>>
     ELSE [doc EXCEPT ![e.row] = left \o <<e.value>> \o right]

RECURSIVE Replay(_, _)
Replay(doc, queue) == IF queue = <<>> THEN doc
                      ELSE Replay(Apply(doc, Head(queue)), Tail(queue))

Init == /\ phase = "ready" /\ rows = InitialRows /\ caret = InitialCaret
        /\ typed = <<>> /\ pending = <<>> /\ disk = InitialRows

\* Immediate has all required split witnesses before input.  Delayed checks
\* the captured body and selection before admitting the split.
Enter == /\ phase = "ready"
         /\ IF Immediate
               THEN /\ phase' = "applied" /\ rows' = Apply(rows, EnterEdit)
                    /\ caret' = AfterSplit /\ pending' = Append(pending, EnterEdit)
               ELSE /\ phase' = "checking" /\ UNCHANGED <<rows, caret, pending>>
         /\ UNCHANGED <<typed, disk>>

Check == /\ phase = "checking"
         /\ IF rows = InitialRows /\ caret = InitialCaret
               THEN /\ phase' = "applied" /\ rows' = Apply(rows, EnterEdit)
                    /\ caret' = AfterSplit /\ pending' = Append(pending, EnterEdit)
               ELSE /\ phase' = "refused" /\ UNCHANGED <<rows, caret, pending>>
         /\ UNCHANGED <<typed, disk>>

Type(c) == /\ phase # "ready" /\ Len(typed) < MaxTyped
           /\ rows' = Apply(rows, TypeEdit(c))
           /\ caret' = [caret EXCEPT !.at = @ + 1]
           /\ typed' = Append(typed, c) /\ pending' = Append(pending, TypeEdit(c))
           /\ UNCHANGED <<phase, disk>>

WriteHead == /\ pending # <<>> /\ disk' = Apply(disk, Head(pending))
             /\ pending' = Tail(pending) /\ UNCHANGED <<phase, rows, caret, typed>>

Next == Enter \/ Check \/ (\E c \in {"x","y"} : Type(c)) \/ WriteHead
Spec == Init /\ [][Next]_vars /\ WF_vars(WriteHead) /\ WF_vars(Check)

CaretValid == caret.row \in 1..Len(rows) /\ caret.at \in 0..Len(rows[caret.row])
DurablePrefix == Replay(disk, pending) = rows
OrderedInput == phase \in {"applied", "refused"} =>
    /\ rows = << <<"a">>, typed \o <<"b">> >>
    /\ caret = [row |-> 2, at |-> Len(typed)]
Drains == []<>(pending = <<>>)
=============================================================================
