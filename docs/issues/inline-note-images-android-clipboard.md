# installed android image copy needs verification

in `behavior-40e` on the galaxy s22, selecting a bullet with text on both sides of an image and pressing ctrl+c, then ctrl+v in a sibling bullet, did not expose the structured note slice to the test. the evidence cannot distinguish a selection or editor-handler issue from a clipboard transport issue. that stop also prevented the run from reaching two-way device transfer and the latest restore proof.

`checks-40k` used the physical shortcut on an exact field range. it confirmed that the editor wrote the structured type, the paste event received it and the sibling kept the original image id between the copied text. the reopened clipboard trace has sha256 `7afab8cdff5b3e94757c8a7eb357cfe2830975d49ef3c9c19cb6868245833807`. the longer replay still needs to verify undo, redo and the two-way transfer with that same image.

`full-40l` saved the description, closed the viewer, restored editor focus and entered text beside the picture. the selection briefly covered the image after ctrl+a. the trusted copy event then saw a collapsed caret and wrote no clipboard data. paste received the previous account's contents and correctly refused them. the reopened copy trace has sha256 `09413d40208591fcb6d9d307acf6d2f26d2202cfcb805c054d0608686e0b1947`.

`full-40m` passed copy after closing the viewer. a separate test that skipped the viewer showed the loss again. its selection was already collapsed at ctrl+c keydown. the trace digests are `38a030228b0a53fc647da76280da99b576499fc8722f5848bd21b17f4cadead4` for the passing trace and `dce16012cf38013caae6709b337a59b00a6d636699fd0600509d61add7f874e1` for the failing trace.

resolved when the mixed-content field stays selected from ctrl+a through copy, pasting preserves text order and image id, and undo, redo and two-way offline reopen pass.
