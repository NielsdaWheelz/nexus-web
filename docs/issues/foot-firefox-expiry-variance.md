# a firefox outdent expiry sample missed its tolerance

the macbook firefox replay of `576e88bb7` observed an absolute deviation of
234.62 ms in journey 1's 100 ms expiry tolerance. the foot had drawn in the
right place. the fixture retained the absolute deviation but omitted the
direction and intermediate events, so the cause is open.

the focused replay of the same build saw 5233.32 ms elapsed for a 5240 ms
clock. the expiry mutation preceded the next sample by 0.34 ms. the longest
animation-frame gap was 17.6 ms, with no hover or visibility changes. the
focused run used a fresh synthetic account, without the other journeys or
their stage probe.

both results are under `~/.local/state/dev-server/evidence/` on macbook in
`nexus-foot-final-firefox-576e88bb7-02` and
`nexus-foot-final-firefox-576e88bb7-j1`. on recurrence, capture signed onset,
timer and expiry timestamps together with hold and visibility transitions.
resolved when the deviation is attributable to the observer or the underlying
clock or rendering delay is repaired and the real outdent meets its tolerance.
