# installed android image copy needs verification

in `behavior-40e` on the galaxy s22, selecting a bullet with text on both sides of an image and pressing ctrl+c, then ctrl+v in a sibling bullet, did not expose the structured note slice to the test. the evidence cannot distinguish a selection or editor-handler issue from a clipboard transport issue. that stop also prevented the run from reaching two-way device transfer and the latest restore proof.

`checks-40k` used the physical shortcut on an exact field range. it confirmed that the editor wrote the structured type, the paste event received it and the sibling kept the original image id between the copied text. the reopened clipboard trace has sha256 `7afab8cdff5b3e94757c8a7eb357cfe2830975d49ef3c9c19cb6868245833807`. the longer replay still needs to verify undo, redo and the two-way transfer with that same image.

`full-40l` saved the description, closed the viewer, restored editor focus and entered text beside the picture. the selection briefly covered the image after ctrl+a. the trusted copy event then saw a collapsed caret and wrote no clipboard data. paste received the previous account's contents and correctly refused them. the reopened copy trace has sha256 `09413d40208591fcb6d9d307acf6d2f26d2202cfcb805c054d0608686e0b1947`.

`full-40m` passed copy after closing the viewer. a separate test that skipped the viewer showed the loss again. its selection was already collapsed at ctrl+c keydown. the trace digests are `38a030228b0a53fc647da76280da99b576499fc8722f5848bd21b17f4cadead4` for the passing trace and `dce16012cf38013caae6709b337a59b00a6d636699fd0600509d61add7f874e1` for the failing trace.

`full-40o` reproduced the loss in three guarded trials. the lab app owned the foreground throughout each shortcut. in the first trial the native range was complete as ctrl went down and had collapsed at the capturing listener for c, while the editor still showed its formatting toolbar. in the second it collapsed before ctrl, while the toolbar was still visible. the trusted copy events wrote nothing. the reopened traces have sha256 `59549de3f554f833c55cc761dfedb2f56eb5d4418668acdfaee6126ffc1d1e5a`, `c1b79fc0c7b90ad71e296d4582011b5ff006e56fa861279205e414dd71eb6dfd` and `afc3c312a0517accf7e8c3fb0ce0e69b50050af69a1e603ca51294d9386c6fa4`.

resolved when trusted select-all then copy pastes the current mixed slice with the original image id, including when the webview collapses its range. a deliberate caret move must copy only its live selection. cut must never delete the earlier range. also replay undo and redo.
