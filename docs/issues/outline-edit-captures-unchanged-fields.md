# one outline edit captures every bound field

on `ecb19f703`, a normal editing transaction schedules a binding refresh. the refresh looks up each bound occurrence by scanning the projected rows. for each eligible field it captures the document, encodes a yjs update and compares its projected content. this work runs before the browser can paint a subsequent frame. [dispatch](../../apps/web/src/components/notes/NoteEditor.tsx#L1623) · [refresh](../../apps/web/src/lib/notes/outlineBinding.ts#L284) · [lookup](../../apps/web/src/lib/notes/outlineEditorModel.ts#L62)

on 2026-12-08 an in-memory probe applied one character to one field through the real prosemirror state and outline binding. one post-transaction refresh called capture once with one mounted row and 48 times with 48 mounted rows. 47 unchanged bodies were captured. the probe used stand-ins for the view and writing documents. it counts work, and supplies no device latency measurement. evidence on desktop is `~/.local/state/nexus/editor-input-ecb19f703.N40IxY/binding-result.jsonl`.

close when ordinary typing only refreshes occurrences of the changed resource and updates their selection correctly. exercise a second visible occurrence of the same note, a remote edit and composition before measuring the burst on desktop and the installed webview. opening or changing the outline window may require a wider refresh.
