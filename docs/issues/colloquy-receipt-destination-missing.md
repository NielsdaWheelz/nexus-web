# some colloquy receipts have no linkable destination

a library filing receipt names the destination library, but the projected tool
activity names and links the filed resource. a highlight receipt can name the
highlight while its tool activity links the containing work. these are
different facts. linking the receipt's label to the activity's target opens
the wrong thing.

the colloquy links the label only when the recorded target is the same resource.
otherwise it keeps the label plain. the library identity exists in the private
entry-undo record but is omitted by `CreatedRefOut`. the colloquy contract keeps
the wire and receipt identities unchanged, so the client cannot supply that
destination by inference.

resolve when filing and highlighting receipts open the exact library and
highlight they name, using a destination supplied by the write's authority.
verify both with a signed-in disposable write, and check that an unavailable
destination has no link.
