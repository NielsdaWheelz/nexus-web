# a unicode upgrade can split a permanent passage binding

resolved for new captures. the reader, librarian and picker use the reader text crate's unicode 15.0 rule for quote text and context. upload checks the carried tuple and id as written, so pending commands can still carry an older spelling.

previously split passages keep their stored tuples and ids. both remain addressable. the observations below describe the earlier builds.

publish an article containing three paragraphs with “keep”, the adjacent scalars `U+105D2 U+0307`, and “tail”. choose the middle indexed chunk from another item. on `baafaecff`, a signed-in picker saved the literal two scalars at [5,7), a registered peer uploaded and replayed the change, and opening the saved anchor painted both scalars. a fresh hosted lookup for that chunk still returned `existing_link_id: null`. python 3.12 uses unicode 15.0. the released node 22.23.2 validator uses unicode 17.0 and composes the exact quotation to `U+105C9`. the context windows agree.

the same literal capture and context yield different permanent ids under those normalization rules. in a private control, the parent helper on node 18.20.8 (unicode 15.1) accepted the two-scalar tuple and refused the composed tuple. the node 22 server accepted the composed tuple and refused the older tuple on first upload. given the older binding as existing state, it admitted the newer id alongside it. an older two-scalar selector also missed the newer reader’s unique-quote fallback. deployed incidence is unknown.

a format-7 peer now applies an already acknowledged passage from the authenticated feed using the stored tuple and id. a signed-in chromium 124 peer at cursor 0 kept its own unacknowledged two-scalar binding pending and received the composed binding from chromium 156 at cursor 1. an unchanged upload retry produced one feed entry.

the deployed incidence of already split passages remains unknown. the coordinates count identifies stored tuples whose spellings differ under the current rule.
