# a metadata refresh loses the open reader search scope

open a text reader, search for a phrase with matches in several sections, and limit it to the current section. let the media observer refresh metadata for the same body. the query and selected scope remain visible, but the reader says “couldn’t search this section.” editing the query leaves it unusable.

chromium reproduced this on the same publication before and after sharing section coordinates. the reader returned identical units. rebuilding text geometry also replaced the find object that held the captured anchor and extent. the search bar still considered that publication prepared.

keep the captured search attached to the publication across geometry replacement. prove the open ordinary search still returns its scoped match after a metadata refresh. a transcript chapter rename must retain that chapter and its new label. a changed id, interval or exact search extent must clear the narrowed query and show the reason. verify these through the mounted reader.
