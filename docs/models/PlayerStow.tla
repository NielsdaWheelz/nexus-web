----------------------------- MODULE PlayerStow -----------------------------
(* Where the phone's player stands: the bar, the ring on the disc, the sheet.
   docs/player-stow.md states the rules; this checks them.

   The listener holds one choice, `visible`. The engine turns `mode` without
   touching it. Typing, the reader's tap, the palette, the viewport and the
   account come and go around both.

   Five mutations show why five rules exist.
     TypingRing = FALSE  the ring stands only for a stowed bar, so a bar the
                         keyboard hides leaves sound unwitnessed. Witness fails.
     PlayShows  = FALSE  a play the listener starts leaves the bar stowed.
                         Reveals fails.
     SignShows  = TRUE   the palette's sign brings the bar back. Sticky fails.
     IdleBar    = TRUE   an empty, finished or unread queue keeps a bar.
                         Spare fails.
     SignIdle   = FALSE  the sign is dead without an episode. Door fails. *)

CONSTANTS TypingRing, PlayShows, SignShows, IdleBar, SignIdle

ASSUME {TypingRing, PlayShows, SignShows, IdleBar, SignIdle} \subseteq BOOLEAN

VARIABLES
  mode,     \* the bar mode's class; Fault is UpdateRequired, NotResponding or a failed read
  visible,  \* the listener's choice: shown, or stowed
  sheet,    \* now playing on the phone: Closed | Player | Queue
  palette,  \* the switchboard is open
  typing,   \* a text entry in the workspace holds the keyboard
  chrome,   \* the reader's tap has not put the chrome away
  phone     \* the viewport is the phone's

vars == <<mode, visible, sheet, palette, typing, chrome, phone>>

Idle == {"Loading", "Empty", "Finished"}
Held == {"Stopped", "Paused", "Playing", "Fault"}

\* The mode has something for the bar to present.
Present == mode \in Held \/ IdleBar
\* Nothing covers the foot: the disc is on screen.
Clear == phone /\ chrome /\ ~palette /\ sheet = "Closed"
Bar == Clear /\ Present /\ visible /\ ~typing
Ring == Clear /\ Present /\ (~visible \/ (TypingRing /\ typing))

TypeOK ==
  /\ mode \in Idle \cup Held
  /\ visible \in BOOLEAN /\ palette \in BOOLEAN /\ typing \in BOOLEAN
  /\ chrome \in BOOLEAN /\ phone \in BOOLEAN
  /\ sheet \in {"Closed", "Player", "Queue"}

Init ==
  /\ mode = "Loading" /\ visible = TRUE /\ sheet = "Closed"
  /\ palette = FALSE /\ typing = FALSE /\ chrome = TRUE
  /\ phone \in BOOLEAN

\* The flick on the bar, the sheet's row, or the desktop rail and more menu.
Stow ==
  /\ visible
  /\ Bar \/ (phone /\ sheet # "Closed" /\ Present) \/ ~phone
  /\ visible' = FALSE
  /\ UNCHANGED <<mode, sheet, palette, typing, chrome, phone>>

\* The sheet's row or the desktop rail.
Show ==
  /\ ~visible
  /\ (phone /\ sheet # "Closed" /\ Present) \/ ~phone
  /\ visible' = TRUE
  /\ UNCHANGED <<mode, sheet, palette, typing, chrome, phone>>

\* A play the listener starts: a row, a disc, a key, a retry, or a headset
\* or lock-screen play that reaches the app's resume.
Play ==
  /\ mode \in {"Empty", "Finished", "Stopped", "Paused", "Playing", "Fault"}
  /\ mode' = "Playing"
  /\ visible' = (PlayShows \/ visible)
  /\ UNCHANGED <<sheet, palette, typing, chrome, phone>>

\* Everything else that moves the mode: a pause, a start the app never
\* commanded, the queue ending or refilling, a failure and its recovery.
Turn ==
  /\ \/ mode = "Loading" /\ mode' \in {"Empty", "Finished", "Stopped", "Fault"}
     \/ mode = "Playing" /\ mode' \in {"Paused", "Stopped", "Finished", "Fault"}
     \/ mode = "Paused" /\ mode' \in {"Playing", "Stopped", "Fault"}
     \/ mode = "Stopped" /\ mode' \in {"Empty", "Fault"}
     \/ mode = "Fault" /\ mode' \in {"Stopped", "Empty"}
     \/ mode \in {"Empty", "Finished"} /\ mode' = "Stopped"
  /\ UNCHANGED <<visible, sheet, palette, typing, chrome, phone>>

Open ==
  /\ Clear
  /\ palette' = TRUE /\ typing' = FALSE
  /\ UNCHANGED <<mode, visible, sheet, chrome, phone>>

Shut ==
  /\ palette
  /\ palette' = FALSE
  /\ UNCHANGED <<mode, visible, sheet, typing, chrome, phone>>

\* The palette's pinned player sign.
Sign ==
  /\ palette
  /\ SignIdle \/ mode \in Held
  /\ palette' = FALSE /\ sheet' = "Player"
  /\ visible' = (SignShows \/ visible)
  /\ UNCHANGED <<mode, typing, chrome, phone>>

\* The bar opens its sheet.
Rise ==
  /\ Bar
  /\ sheet' \in {"Player", "Queue"}
  /\ UNCHANGED <<mode, visible, palette, typing, chrome, phone>>

Fall ==
  /\ sheet # "Closed"
  /\ sheet' = "Closed"
  /\ UNCHANGED <<mode, visible, palette, typing, chrome, phone>>

Type ==
  /\ phone /\ ~palette /\ sheet = "Closed"
  /\ typing' = ~typing
  /\ UNCHANGED <<mode, visible, sheet, palette, chrome, phone>>

Tap ==
  /\ phone /\ ~palette /\ sheet = "Closed" /\ ~typing
  /\ chrome' = ~chrome
  /\ UNCHANGED <<mode, visible, sheet, palette, typing, phone>>

Resize ==
  /\ phone' = ~phone
  /\ sheet' = "Closed" /\ palette' = FALSE /\ typing' = FALSE /\ chrome' = TRUE
  /\ UNCHANGED <<mode, visible>>

\* Another account: its own stored choice, its own unread queue.
Swap ==
  /\ mode' = "Loading" /\ visible' \in BOOLEAN
  /\ sheet' = "Closed" /\ palette' = FALSE /\ typing' = FALSE /\ chrome' = TRUE
  /\ UNCHANGED phone

Next ==
  \/ Stow \/ Show \/ Play \/ Turn \/ Open \/ Shut \/ Sign
  \/ Rise \/ Fall \/ Type \/ Tap \/ Resize \/ Swap

Spec == Init /\ [][Next]_vars

\* While the disc is on screen, an episode or fault has exactly one witness.
Witness == Clear /\ mode \in Held => (Bar # Ring)
\* A bar always has something to present.
Spare == Bar => mode \in Held
PhoneOnly == sheet # "Closed" => phone
\* The sign opens now playing in every mode. `palette` is the blank root page,
\* the one place the sign is drawn.
Door == palette => ENABLED Sign
\* A play the listener starts shows the bar.
Reveals == [][Play => visible']_vars
\* Only the listener's own acts change the choice.
Sticky == [][visible' = visible \/ Stow \/ Show \/ Play \/ Swap]_vars
=============================================================================
