---------------------------- MODULE DoorGesture -----------------------------
EXTENDS Naturals
CONSTANTS Variant, None

Pointers == 1..2
Anchors == {"first", "second"}
Ranges == 0..2 \* zero is collapsed; other values distinguish equal endpoints
Intents == {"plain", "shift", "alt", "middle", "control", "meta"}
Owned == {"plain", "shift"}
Kinds == {"fine", "touch"}
Clicks == {"pointer", "keyboard", "synthetic"}

\* `released` is an observation of the native gesture, independent of the app's
\* `guard`. The others correspond to press, touchDoor, and the window listener.
VARIABLES press, released, guard, touchDoor, verdict
vars == <<press, released, guard, touchDoor, verdict>>

Init == /\ press = None /\ released = None /\ guard = None
        /\ touchDoor = None /\ verdict = None

Down(id, kind, intent, anchor, range) ==
    /\ press' = IF intent \in Owned
                 THEN [pointer |-> id, kind |-> kind, before |-> range, moved |-> FALSE]
                 ELSE None
    /\ touchDoor' = IF kind = "touch" /\ intent \notin {"alt", "middle"} THEN anchor ELSE None
    /\ released' = IF intent = "middle" THEN released ELSE None
    /\ guard' = IF intent = "middle" THEN guard ELSE None
    /\ verdict' = None

Move(id) ==
    /\ press # None /\ press.pointer = id /\ ~press.moved
    /\ press' = [press EXCEPT !.moved = TRUE]
    /\ verdict' = None /\ UNCHANGED <<released, guard, touchDoor>>

Up(id, intent, anchor, range, displaced) ==
    /\ press # None /\ press.pointer = id
    /\ LET moved == press.moved \/ displaced
           claim == anchor # None /\ intent \in Owned /\ range # 0 /\ range # press.before
                    /\ (press.kind = "touch" \/ moved)
       IN /\ press' = None
          /\ released' = IF anchor = None THEN None ELSE
                [pointer |-> id, kind |-> press.kind, before |-> press.before,
                 after |-> range, moved |-> moved, intent |-> intent]
          /\ guard' = IF Variant = "current" /\ claim THEN id ELSE None
    /\ verdict' = None /\ UNCHANGED touchDoor

Cancel(id) ==
    /\ LET endsPress == press # None /\ press.pointer = id
           endsRelease == released # None /\ released.pointer = id
       IN /\ press' = IF endsPress THEN None ELSE press
          /\ touchDoor' = IF endsPress THEN None ELSE touchDoor
          /\ released' = IF endsRelease THEN None ELSE released
          /\ guard' = IF guard = id THEN None ELSE guard
    /\ verdict' = None

\* Blur or another primary press elsewhere invalidates the release listener.
ResetGuard == /\ released' = None /\ guard' = None /\ verdict' = None
              /\ UNCHANGED <<press, touchDoor>>

Approach(r) == CASE r.intent \notin Owned -> "browser"
                 [] r.after = 0 -> "collapsed"
                 [] r.kind = "fine" /\ ~r.moved /\ r.before # r.after -> "phantom"
                 [] r.kind = "fine" /\ r.moved /\ r.before # r.after -> "fine drag"
                 [] r.kind = "touch" /\ r.before = r.after -> "standing touch"
                 [] r.kind = "touch" /\ r.before # r.after -> "touch selection"
                 [] OTHER -> "unchanged"

Route(intent) == CASE intent = "plain" -> "follow"
                   [] intent = "shift" -> "fork"
                   [] OTHER -> "browser"

Click(id, input, intent, range) ==
    LET paired == released # None /\ released.pointer = id /\ input = "pointer" /\ intent # "middle"
        intercepted == guard = id /\ input = "pointer" /\ intent # "middle"
        legacy == Variant = "global" /\ input = "pointer" /\ intent = "plain" /\ range # 0
    IN /\ (paired => intent = released.intent)
       /\ verdict' = [kind |-> "click", intent |-> intent,
                      cause |-> IF paired THEN Approach(released) ELSE "foreign",
                      result |-> IF intercepted \/ legacy THEN "consume" ELSE Route(intent)]
       /\ released' = IF paired THEN None ELSE released
       /\ guard' = IF intercepted THEN None ELSE guard
       /\ UNCHANGED <<press, touchDoor>>

MouseDown(anchor, intent) ==
    /\ verdict' = [kind |-> "mousedown", intent |-> intent,
                   cause |-> IF anchor # None /\ anchor = touchDoor THEN "same anchor" ELSE "elsewhere",
                   result |-> IF anchor # None /\ anchor = touchDoor /\ intent \notin {"alt", "middle"}
                              THEN "keep caret" ELSE "browser"]
    /\ touchDoor' = None /\ UNCHANGED <<press, released, guard>>

Next == ResetGuard \/ (\E id \in Pointers : Move(id) \/ Cancel(id))
        \/ (\E id \in Pointers, kind \in Kinds, intent \in Intents,
              anchor \in Anchors \cup {None}, range \in Ranges : Down(id, kind, intent, anchor, range))
        \/ (\E id \in Pointers, intent \in Intents, anchor \in Anchors \cup {None},
              range \in Ranges, displaced \in BOOLEAN : Up(id, intent, anchor, range, displaced))
        \/ (\E id \in Pointers, input \in Clicks, intent \in Intents, range \in Ranges : Click(id, input, intent, range))
        \/ (\E anchor \in Anchors \cup {None}, intent \in Intents : MouseDown(anchor, intent))
Spec == Init /\ [][Next]_vars

ClickOf(cause) == verdict # None /\ verdict.kind = "click" /\ verdict.cause = cause
StationaryFineFollows == ClickOf("phantom") => verdict.result = Route(verdict.intent)
StandingTouchFollows == ClickOf("standing touch") => verdict.result = Route(verdict.intent)
FineDragStops == ClickOf("fine drag") => verdict.result = "consume"
TouchSelectionStops == ClickOf("touch selection") => verdict.result = "consume"
MatchingReleaseOnly == verdict # None /\ verdict.result = "consume" =>
                       ClickOf("fine drag") \/ ClickOf("touch selection")
BrowserOwnsModifiers == verdict # None /\ verdict.kind = "click" /\ verdict.intent \notin Owned => verdict.result = "browser"
MatchingCaretOnly == verdict # None /\ verdict.result = "keep caret" =>
                     verdict.kind = "mousedown" /\ verdict.cause = "same anchor" /\ verdict.intent \notin {"alt", "middle"}
NoOrphanGuard == guard # None => released # None /\ guard = released.pointer
CancelAndReset == [][/\ (ResetGuard => guard' = None)
                    /\ (\A id \in Pointers : Cancel(id) => guard' = IF guard = id THEN None ELSE guard)]_vars

\* Boundary: DOM selection and motion are observations. `pointer` is a trusted
\* click with nonzero detail and a PointerEvent id; keyboard and synthetic clicks
\* cannot consume a held release. A paired native click continues its pointerup
\* with the same modifiers. A newer primary press supersedes an older release,
\* including on WebView; queued clicks across multiple presses are not correlated.
\* We do not model anonymous legacy clicks, DOM replacement, default browser
\* actions, IME behavior, actual range endpoints, or availability/timing of clicks.
\* The control/meta route here is the workspace adapter, not external URL handling.
=============================================================================
