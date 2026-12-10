---- MODULE IntakeDismiss ----
EXTENDS Naturals

\* One intake line and its frozen menu. Edition names stage replacement and
\* transfer ownership; progress within one upload keeps its transfer edition.
CONSTANT ExactEpisode, ConfirmUnknown, ExactTransfer
VARIABLES stage, edition, menu, removed, wrong, progress
vars == <<stage, edition, menu, removed, wrong, progress>>

Stages == {"Waiting", "Replay", "Uploading", "Verifying", "Sending", "Unknown", "Refused", "Settled", "Gone"}
Kinds == {"None", "Dismiss", "Confirm", "Stop"}
Faces == {"Closed", "Verbs", "Turned"}
Empty == [kind |-> "None", edition |-> 0, face |-> "Closed"]
Offer(s) == CASE s = "Uploading" -> "Stop"
              [] s \in {"Replay", "Unknown"} -> "Confirm"
              [] s \in {"Waiting", "Refused", "Settled"} -> "Dismiss"
              [] OTHER -> "None"
Destinations(s) == CASE s = "Waiting" -> {"Uploading", "Sending"}
                     [] s = "Replay" -> {"Verifying", "Sending"}
                     [] s = "Uploading" -> {"Verifying", "Unknown", "Refused", "Settled"}
                     [] s = "Verifying" -> {"Sending", "Unknown", "Refused", "Settled"}
                     [] s = "Sending" -> {"Unknown", "Refused", "Settled"}
                     [] s = "Unknown" -> {"Replay"}
                     [] s = "Refused" -> {"Waiting"}
                     [] OTHER -> {}
Init == /\ stage = "Waiting" /\ edition = 0 /\ menu = Empty
        /\ removed = 0 /\ wrong = {} /\ progress = FALSE

Replace == /\ edition < 8 /\ stage' \in Destinations(stage)
           /\ edition' = edition + 1 /\ progress' = FALSE
           /\ UNCHANGED <<menu, removed, wrong>>
AdvanceProgress == /\ stage = "Uploading" /\ ~progress /\ progress' = TRUE
                   /\ UNCHANGED <<stage, edition, menu, removed, wrong>>
Capture == /\ menu = Empty /\ Offer(stage) # "None"
           /\ menu' = [kind |-> Offer(stage), edition |-> edition, face |-> "Verbs"]
           /\ UNCHANGED <<stage, edition, removed, wrong, progress>>
Turn == /\ menu.face = "Verbs" /\ menu.kind # "Dismiss"
        /\ menu' = [menu EXCEPT !.face = "Turned"]
        /\ UNCHANGED <<stage, edition, removed, wrong, progress>>
Close == /\ menu # Empty /\ menu' = Empty
         /\ UNCHANGED <<stage, edition, removed, wrong, progress>>
Invoke == /\ menu # Empty
          /\ (menu.kind = "Dismiss" \/ menu.face = "Turned" \/ (menu.kind = "Confirm" /\ ~ConfirmUnknown))
          /\ menu' = Empty
          /\ LET admitted == IF menu.kind = "Stop"
                             THEN stage = "Uploading" /\ (edition = menu.edition \/ ~ExactTransfer)
                             ELSE Offer(stage) = menu.kind /\ (edition = menu.edition \/ ~ExactEpisode)
             IN IF admitted
                THEN /\ stage' = "Gone" /\ removed' = removed + 1
                     /\ wrong' = {fault \in {"old", "blind"}:
                           (fault = "old" /\ edition # menu.edition) \/
                           (fault = "blind" /\ menu.kind = "Confirm" /\ menu.face # "Turned")}
                ELSE UNCHANGED <<stage, removed, wrong>>
          /\ UNCHANGED <<edition, progress>>
Next == Replace \/ AdvanceProgress \/ Capture \/ Turn \/ Close \/ Invoke
Spec == Init /\ [][Next]_vars

TypeOK == /\ stage \in Stages /\ edition \in 0..8
          /\ menu \in [kind : Kinds, edition : 0..8, face : Faces]
          /\ removed \in {0, 1} /\ wrong \subseteq {"old", "blind"} /\ progress \in BOOLEAN
ExactChoice == "old" \notin wrong
Deliberate == "blind" \notin wrong
OneRemoval == (stage = "Gone") = (removed = 1)
====
