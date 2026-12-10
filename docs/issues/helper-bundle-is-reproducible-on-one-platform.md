# the helper bundle is reproducible on one platform

`node/authored/helper.mjs` is a committed, self-contained bundle with compiled wasm embedded in it. `./scripts/test` regenerates the bundle and compares it byte for byte.

before the workspace fix, building `711495681` at two checkout paths on the same x86_64 gnu linux machine changed 57 bytes of the 171,107-byte bindgen wasm for one pair of paths and 269 for another, and moved `quote_context` in the javascript glue. cargo used the absolute package path in symbol metadata because the text crate sat outside the wasm workspace.

with the workspace fixed, rustc 1.91.1 on x86_64 gnu and musl linux at the same checkout path produced raw wasm of 210,144 and 210,146 bytes. 30,212 aligned byte positions differed. the bindgen output had 240 differing bytes at the same length. cargo hashes the host for host-built units, and their metadata feeds the wasm build. [cargo's metadata calculation](https://github.com/rust-lang/cargo/blob/ea2d97820/src/cargo/core/compiler/build_runner/compilation_files.rs#L672-L743)

the gate reports the helper stale on other host platforms, including a mac. regenerating there produces bytes ci rejects. use the pinned toolchain on x86_64 gnu linux to regenerate it.

on 2026-12-10 the apparatus rehearsal also tried the pinned x86_64 gnu toolchain under docker desktop on macbook. emulated `rustc -vV` exited with sigsegv before compilation. the unchanged generator inputs reproduced the tracked helper on native x86_64 gnu linux. the platform check and the macbook repository check have separate receipts under `~/.local/state/nexus-web/apparatus/7-link/`.

resolution requires either building and reading wasm beside the helper in every consumer, including the backend image, or generating the embedded wasm in one pinned container. verify by regenerating the helper on two host platforms and passing the byte gate on both. owner unassigned.
