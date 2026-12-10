# Nexus

Nexus is a reading and notes platform with a Next.js frontend, a first-party Android shell, a FastAPI backend, and a Postgres-backed worker.

[project map for the move to rust](docs/rust-migration.md)

local builds use the pinned rust toolchain for [podcast resume](rust/podcast-resume/rust-toolchain.toml) and [reader text](rust/text/rust-toolchain.toml). install rustup and put cargo on your path before running `make setup`.

```sh
rustup toolchain install 1.91.1 --profile minimal --target wasm32-unknown-unknown
cargo +1.91.1 install --locked wasm-bindgen-cli --version 0.2.105
```

android builds also need the android ndk `28.2.13676358` and the four native rust targets.

```sh
rustup target add --toolchain 1.91.1 aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```
