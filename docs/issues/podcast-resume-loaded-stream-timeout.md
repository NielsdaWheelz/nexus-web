# a stalled place check can prevent a playable stream resuming

for a clean paused stream, browser play can continue after a transport timeout. android can return unavailable after a failed descriptor read. this source difference needs a real loaded-stream trace. [browser](../../apps/web/src/lib/player/browserEngine.ts#L543) · [android](../../apps/android/app/src/main/java/app/nexus/android/playback/NexusPlaybackService.kt#L662)

prebuffer an authorized stream, pause and delay only the account read. both devices must resume within 400 ms. release a late ordinary observation and check the audio continues. repeat with a newer reset and verify pause at the account place. a definitive refusal must stop playback. [pr 1](../podcast-resume.md)
