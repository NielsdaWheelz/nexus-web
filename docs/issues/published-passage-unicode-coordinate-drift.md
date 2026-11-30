# published unicode can make a passage target return 500

at `ae79a439aa293feb738b8f84e6186721f30126ef`, publish a web article with two paragraphs. put “keep” in the first and the adjacent scalars `U+105D2 U+0307` in the second. index one chunk per paragraph. the stored canonical text has seven code points including the newline. the second paragraph occupies [5,7).

in a signed-in mac rehearsal, request each exact chunk ref and the whole fragment ref through both `/api/resource-items/targets/search` and `/api/resource-items/targets/ranked`. both routes returned 200 with the same complete rich passage for “keep” at [0,4). both returned 500 `E_INTERNAL` for the affected chunk and the whole fragment. the fragment result reproduces independently of the index fixture’s chunk boundaries.

python 3.12.13 publishes with unicode 15.0 and retains both scalars. node 22.23.2, the backend’s pinned version, uses unicode 17.0 and composes them to `U+105C9`. on the same stored row, `excerpt_source_selections` rejected the generated range as exceeding canonical length. supplying native endpoints alone leaves capture’s canonical extent and clipped-text checks in place. prevalence in existing libraries is unknown.

resolved when the affected chunk and fragment can each be offered, saved and reopened with the original occurrence, publication offsets, literal rich selection and source identity intact. the unaffected range must remain independently selectable, and existing frozen captures must retain their historical bytes and meaning.
