# downloaded documents take a separate path out of the workspace

on installed android, download a readable epub and open its ordinary media page while connected. `MediaRoute` in `MediaPaneBody.tsx` asks for hosted detail and offers “read downloaded copy”. `useOpenReadingCopy` sends only the media id. `MainActivity.kt` then replaces the workspace document with the shelf. a passage link and a new-pane request carry intent that this handoff cannot express. the desktop browser has no equivalent download store. these findings come from source inspection.

resolve when the same media link opens verified local content in the requested pane on either device, even after a cold offline start. check a saved passage, a pdf page and an episode seek with the origin unreachable. reconnect during reading and interrupt a changed publication's download. the current position and last complete publication must survive. online reading should retain its existing evidence and reader settings.

[implementation contract and release checks](../downloaded-resources.md)
