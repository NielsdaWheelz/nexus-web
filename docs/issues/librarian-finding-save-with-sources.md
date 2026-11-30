# keeping one cited finding from a librarian answer

at `d77bffa5c1a5`, the answer control copies the complete message text.
its numbered sources belong to the turn. copying the text does not carry
the ordinal-to-source mapping (`apps/web/src/components/chat/ChatTurn.tsx:216-230`). the reader can ask the librarian to make a
note on a page. that command takes new note text and a destination
(`python/nexus/services/tools/contract.py:408-420`).

a message is already a linkable resource. a reader can link to it from an
outline with `@`, but cannot start the same link from the answer's menu
(`python/nexus/services/resource_items/actions.py:57-73`). the earlier
resource menu's `LinkResource` action was removed in `1d79259b9` when inline
insertion arrived. a whole-message link reopens the answer with its citations
while the turn exists. it identifies the whole answer even when the reader's
interest is one finding among several.

resolved when the reader can start from the item they want to keep, choose
where to link it, and return from there to the intended answer or linkable
passage with its cited context. whole-vault portability has its own
[export issue](authored-portable-export.md).
