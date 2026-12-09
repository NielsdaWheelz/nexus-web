# installed android image copy needs verification

in `behavior-40e` on the galaxy s22, selecting a bullet with text on both sides of an image and pressing ctrl+c, then ctrl+v in a sibling bullet, did not expose the structured note slice to the test. the evidence cannot distinguish a selection or editor-handler issue from a clipboard transport issue. that stop also prevented the run from reaching two-way device transfer and the latest restore proof.

reproduce on the installed client by copying the full mixed-content bullet with android’s system clipboard. this is resolved when the paste preserves text order and the original image id in the sibling, supports undo and redo, and the original exact bytes can be read after both devices reconnect and reopen offline.
