# Nexus

Nexus is a reading and notes platform with a Next.js frontend, a first-party Android shell, a FastAPI backend, and a Postgres-backed worker.

[project map for the move to rust](docs/rust-migration.md)

local builds use the pinned rust toolchain for [podcast resume](rust/podcast-resume/rust-toolchain.toml) and [reader text](rust/text/rust-toolchain.toml). install rustup and put cargo on your path before running `make setup`.

```sh
rustup toolchain install 1.91.1 --profile minimal --target wasm32-unknown-unknown
cargo +1.91.1 install --locked wasm-bindgen-cli --version 0.2.105
```

after `make setup`, generate the workspace assets and pdf.js files before running `next dev` directly.

```sh
bun run --cwd apps/web build:android
bun --cwd apps/web scripts/copy-pdfjs.mjs
```

before running unit tests that import `@nexus/authored/rules`, run `bun run --cwd apps/web build:text-rules`. the wasm glue lives in `node/authored/dist/text`. `bun run --cwd apps/web build:extension` also generates it before bundling the firefox extension.

regenerate `node/authored/helper.mjs` with `bun run --cwd apps/web gen:authored-helper`. this command and the byte comparison in `./scripts/test` use docker buildx to build the helper with the same pinned linux/amd64 toolchain on every host.

android builds also need the android ndk `28.2.13676358` and the four native rust targets.

```sh
rustup target add --toolchain 1.91.1 aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```
