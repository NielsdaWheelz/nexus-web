# an accepted warm send did not present its saved question

in the signed-in installed emulator at `de2be6566`, the first send in a
fresh visit rendered and was cancelled while its real provider was held.
the second send framed immediately and the original post returned an
accepted receipt, but its saved question did not mount in ten seconds.
the transcript still showed the first, cancelled turn. the worker state
and the client's timeline were not observed together at the failure.

reproduce on the same webview with two consecutive sends, stopping the
first before the second. verify the second receipt and compare the active
visit, signed run read, latest and centred timeline index and rich body, and
mounted turn. the diagnostic replay went offline before the second send.
disposing the avd cleared its files and listeners. evidence and the redacted
diagnostic are under `~/.local/state/nexus-web/colloquy/green/stable-touch/`
and `green/accepted-diagnostic/` in the same evidence root.

resolve once a repeated signed-in replay presents the accepted turn in the
expected visit, or identifies and repairs the condition that prevents it.
