--------------------------- MODULE WorkPresence ---------------------------
\* One todo row on the journal agenda. The store commits this row's own writes in
\* order and admits others (a remote replica, or the pane's keyboard undo); the
\* agenda read lags the store. A press draws its outcome before either has
\* answered. See docs/work-margin.md, "presence".
EXTENDS Naturals, Sequences
CONSTANTS MaxPress, MaxRemote
Top == 2 * MaxPress + MaxRemote
Nil == Top + 1
None == [phase |-> "none", press |-> 0, commit |-> Nil, elapsed |-> FALSE, undoing |-> FALSE, undo |-> Nil]
VARIABLES hist, rev, stamp, seen, rec, queue, presses, remotes, want, wrote
vars == <<hist, rev, stamp, seen, rec, queue, presses, remotes, want, wrote>>

\* The read at revision s lists the row exactly when the todo was open there.
Listed(h, s) == h[s] = "open"
DrawnOpen == (rec.phase = "none" /\ Listed(hist, seen)) \/ rec.phase = "returning"
             \/ (rec.phase = "leaving" /\ rec.undoing)

\* Before paint: a record ends once the read has reached what it was standing in
\* for. A leaving row also yields to a read at or after its commit that lists it:
\* a later write reopened the todo.
Clean(r, h, s) ==
  IF r.phase = "returning" /\ s >= r.undo THEN None
  ELSE IF r.phase \in {"leaving", "gone"} /\ r.commit # Nil /\ s >= r.commit
          /\ (r.phase = "gone" \/ (~r.undoing /\ Listed(h, s))) THEN None
  ELSE r

Init == /\ hist = [i \in 0..Top |-> "open"] /\ rev = 0 /\ stamp = 0 /\ seen = 0
        /\ rec = None /\ queue = <<>> /\ presses = 0 /\ remotes = 0
        /\ want = "none" /\ wrote = Nil

\* A press on an open sign: the row stands drawn done and the write is sent.
Press == /\ DrawnOpen /\ ~rec.undoing /\ presses < MaxPress
         /\ presses' = presses + 1
         /\ rec' = [phase |-> "leaving", press |-> presses + 1, commit |-> Nil, elapsed |-> FALSE, undoing |-> FALSE, undo |-> Nil]
         /\ queue' = Append(queue, [press |-> presses + 1, op |-> "complete"])
         /\ want' = "done" /\ wrote' = Nil
         /\ UNCHANGED <<hist, rev, stamp, seen, remotes>>

\* A second press before D: the conditional undo, queued behind its write.
Again == /\ rec.phase = "leaving" /\ ~rec.elapsed /\ ~rec.undoing
         /\ rec' = [rec EXCEPT !.undoing = TRUE]
         /\ queue' = Append(queue, [press |-> rec.press, op |-> "undo"])
         /\ want' = "open" /\ wrote' = Nil
         /\ UNCHANGED <<hist, rev, stamp, seen, presses, remotes>>

\* The sign's undo expires even when the reader still holds the row.
HoldEnd == /\ rec.phase = "leaving" /\ ~rec.elapsed /\ ~rec.undoing
           /\ rec' = [rec EXCEPT !.elapsed = TRUE]
           /\ UNCHANGED <<hist, rev, stamp, seen, queue, presses, remotes, want, wrote>>

\* The animation and release of the retained row may delay departure past D.
Timer == /\ rec.phase = "leaving" /\ rec.elapsed /\ ~rec.undoing
         /\ rec' = Clean([rec EXCEPT !.phase = "gone"], hist, seen)
         /\ UNCHANGED <<hist, rev, stamp, seen, queue, presses, remotes, want, wrote>>

Write(v, by) == /\ rev' = rev + 1 /\ hist' = [hist EXCEPT ![rev + 1] = v] /\ stamp' = by

Commit ==
  /\ queue # <<>>
  /\ queue' = Tail(queue)
  /\ LET w == Head(queue)
         mine == rec.press = w.press
         last == w.press = presses
     IN IF w.op = "complete"
        THEN /\ IF hist[rev] = "open" THEN Write("done", w.press) ELSE UNCHANGED <<hist, rev, stamp>>
             /\ rec' = Clean(IF mine /\ rec.phase \in {"leaving", "gone"} THEN [rec EXCEPT !.commit = rev'] ELSE rec, hist', seen)
             /\ wrote' = IF last /\ want = "done" THEN rev' ELSE wrote
             /\ want' = want
        ELSE IF stamp = w.press
             \* still current: the todo returns to the state it left.
             THEN /\ Write("open", 0)
                  /\ rec' = Clean(IF mine /\ rec.phase = "leaving"
                                  THEN [rec EXCEPT !.phase = "returning", !.undo = rev', !.undoing = FALSE] ELSE rec, hist', seen)
                  /\ wrote' = IF last /\ want = "open" THEN rev' ELSE wrote
                  /\ want' = want
             \* changed since: the undo is refused and the row reads from the store.
             ELSE /\ UNCHANGED <<hist, rev, stamp>>
                  /\ rec' = IF mine /\ rec.phase = "leaving" THEN None ELSE rec
                  /\ want' = IF last /\ want = "open" THEN "none" ELSE want
                  /\ wrote' = wrote
  /\ UNCHANGED <<seen, presses, remotes>>

\* A write that is not this record's: either state, any time.
Other == /\ remotes < MaxRemote /\ remotes' = remotes + 1
          /\ \E v \in {"open", "done"} : Write(v, 0)
          /\ UNCHANGED <<seen, rec, queue, presses, want, wrote>>

Read == /\ seen < rev
        /\ \E s \in (seen + 1)..rev : seen' = s /\ rec' = Clean(rec, hist, s)
        /\ UNCHANGED <<hist, rev, stamp, queue, presses, remotes, want, wrote>>

Next == Press \/ Again \/ HoldEnd \/ Timer \/ Commit \/ Other \/ Read
Spec == Init /\ [][Next]_vars /\ WF_vars(HoldEnd) /\ WF_vars(Timer) /\ WF_vars(Commit) /\ WF_vars(Read)

TypeOK == /\ rev \in 0..Top /\ seen \in 0..rev /\ presses \in 0..MaxPress /\ remotes \in 0..MaxRemote
          /\ rec.phase \in {"none", "leaving", "gone", "returning"}
          /\ rec.elapsed \in BOOLEAN
          /\ want \in {"none", "done", "open"} /\ wrote \in 0..Nil
NoLateUndo == rec.elapsed => ~rec.undoing
\* The reader's last gesture is never contradicted by a read that has not caught up with it.
NoStaleOpen == (want = "done" /\ (wrote = Nil \/ seen < wrote)) => ~DrawnOpen
NoStaleDone == (want = "open" /\ (wrote = Nil \/ seen < wrote)) => DrawnOpen
\* At rest nothing is hidden and nothing is invented. A row still taking its leave is truly done.
Truthful == (queue = <<>> /\ seen = rev) =>
              (rec.phase = "none" \/ (rec.phase = "leaving" /\ ~rec.undoing /\ hist[rev] = "done"))
Converges == <>[](rec.phase = "none" /\ queue = <<>> /\ seen = rev)
=============================================================================
