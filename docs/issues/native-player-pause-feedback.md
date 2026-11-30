# native pause waits for service acknowledgment

while an episode is playing in the android app, press the player's pause control. the transport continues to offer pause until the service reports its new state. it gives no pending indication for the accepted press. service or rendering delay can consume the 400 ms interaction budget.

on 2026-11-29 the paired api-35 emulator received the first paused service snapshot 107 ms after trusted pointer-down. the first animation frame with a changed pause control showed play at 380 ms. the hosted chromium control changed at 32 ms. these are individual lab observations.

resolve when an ordinary pause press gives meaningful visible feedback within 400 ms even when service acknowledgment is delayed. keep its pending state distinct from confirmed pause and clear it correctly after refusal, source or account replacement, or a newer transport intent.
