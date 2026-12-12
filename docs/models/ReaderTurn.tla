------------------------------ MODULE ReaderTurn -------------------------------
EXTENDS Naturals

CONSTANT Mutation
VARIABLES phase, target, lower, text, effect, moves, tick, carried, landed
vars == <<phase, target, lower, text, effect, moves, tick, carried, landed>>

Targets == {"bare", "pencil", "fill", "control", "selection"}
Effects == {"none", "turn", "chrome", "pencil", "fill", "control"}
Decision ==
  CASE target = "selection" -> "none"
    [] target \in {"fill", "control"} -> target
    [] target = "pencil" /\ (~lower \/ ~text \/ Mutation = "pencil-first") -> "pencil"
    [] lower /\ text -> "turn"
    [] OTHER -> "chrome"

Init ==
  /\ phase = "idle"
  /\ target = "bare"
  /\ lower = FALSE
  /\ text = TRUE
  /\ effect = "none"
  /\ moves = 0
  /\ tick = FALSE
  /\ carried = FALSE
  /\ landed = FALSE

Press ==
  /\ phase = "idle"
  /\ phase' = "pressed"
  /\ target' \in Targets
  /\ lower' \in BOOLEAN
  /\ text' \in BOOLEAN
  /\ UNCHANGED <<effect,moves,tick,carried,landed>>

Release ==
  /\ phase = "pressed"
  /\ phase' = "waiting"
  /\ UNCHANGED <<target,lower,text,effect,moves,tick,carried,landed>>

Cancel ==
  /\ phase \in {"pressed","waiting"}
  /\ phase' = "cancelled"
  /\ UNCHANGED <<target,lower,text,effect,moves,tick,carried,landed>>

Click ==
  /\ phase = "waiting" \/ (phase = "cancelled" /\ Mutation = "cancelled-turn")
  /\ phase' = IF phase = "cancelled" THEN "cancelled" ELSE "clicked"
  /\ effect' = Decision
  /\ moves' = IF effect' = "turn" THEN moves + 1 ELSE moves
  /\ UNCHANGED <<target,lower,text,tick,carried,landed>>

Settle ==
  /\ phase = "clicked"
  /\ phase' = "finished"
  /\ carried' \in BOOLEAN
  /\ landed' \in BOOLEAN
  /\ tick' = (effect = "turn" /\ carried' /\ (landed' \/ Mutation = "unchanged-tick"))
  /\ UNCHANGED <<target,lower,text,effect,moves>>

Repeat ==
  /\ phase = "finished" /\ effect = "turn" /\ moves = 1
  /\ Mutation = "double-turn"
  /\ moves' = moves + 1
  /\ UNCHANGED <<phase,target,lower,text,effect,tick,carried,landed>>

Next == Press \/ Release \/ Cancel \/ Click \/ Settle \/ Repeat
Spec == Init /\ [][Next]_vars

Types ==
  /\ target \in Targets /\ lower \in BOOLEAN /\ text \in BOOLEAN /\ effect \in Effects
  /\ moves \in 0..2 /\ tick \in BOOLEAN /\ carried \in BOOLEAN /\ landed \in BOOLEAN
  /\ phase \in {"idle","pressed","waiting","cancelled","clicked","finished"}

OneMove == moves <= 1
CancelledStops == phase = "cancelled" => effect = "none" /\ moves = 0
ControlsOwn == phase \in {"clicked","finished"} /\ target \in {"fill","control"} => effect = target
SelectionStops == target = "selection" => effect = "none" /\ moves = 0
PencilYields == phase \in {"clicked","finished"} /\ target = "pencil" /\ lower /\ text => effect = "turn"
TurnIsLowerText == moves > 0 => lower /\ text /\ target \in {"pencil","bare"}
TickMeansCarry == tick => moves = 1 /\ landed /\ carried
=============================================================================
