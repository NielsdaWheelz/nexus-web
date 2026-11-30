# outline paste exceeds 400 ms on desktop and android

on a new empty page, paste newline-separated plain text with the keyboard. 63 lines fit beside the protected page reference. 64 and 65 are refused before commit. time from trusted paste to the local commit reply and the first rendered outline field containing pasted text.

validating only newly appended state during command lowering reduced two hosted chromium runs at 32 lines from 797–826 ms visible to 268 ms, and at 48 from 1,498–1,544 ms to 364 ms. two integrated 63-line runs with one preflight took 423/499 ms and 451/519 ms for acknowledgement/display. a revision retry took 672/765 ms. with other tests running, even 32 and 48 lines took 482 and 820 ms to display.

each single 63-line preflight read the replica 126 times, queried 125 bindings for 63 distinct endpoint pairs, and queried 64 endpoint tails. the snapshot request began 243–259 ms after paste. commit followed 105 ms later, its reply took 75–87 ms, and the first visible frame followed another 68–76 ms later. 63 individual note-state reads were sent before that frame. intervals include dispatch and application work. sqlite execution time was not isolated.

on the installed android debug emulator, the initial four-row run took 423/848 ms for acknowledgement/display. under bridge instrumentation the parent/candidate displayed four rows in 5,392/4,817 ms, 32 in 4,066/2,530 ms and 48 in 7,938/2,984 ms. at 63 rows the parent took 10,994/11,573 ms and the candidate 6,570/7,340 ms for acknowledgement/display and sent 465 bridge frames before the first useful frame. 452 carried inline requests. timing includes emulator and tracing overhead. count and time bridge dispatch, transfer, sqlite, projection and rendering separately before assigning the residual to any one of them.

in the paired standalone kernel, preparing 192 frozen creates fell from 570–597 ms to 14–39 ms with the same 56,154-byte command. lowering 960 independent existing-link moves still took 435–446 ms. these sizes establish kernel cost only.

resolve by meeting 400 ms for both durable acknowledgement and useful rendering on supported hosted and installed gestures, including four-row and near-limit pastes. check the stable and advancing-revision paths, canonical binding reuse, position neighbors and ties, equal-stamp errors, exact sealed changes and undo/redo. measure both hosts before expanding the storage interface.
