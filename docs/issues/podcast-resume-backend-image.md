# qualify the native binding in the immutable backend images

the api, release worker and checkout worker import the same native resume wheel. the local python wheel and isolated linux arm64 and amd64 libraries loaded and matched the decision vectors. the amd64 probe used a cross-linked library and bindings generated from identical rust source.

on 2026-12-06 docker desktop on macbook exhausted its vm disk during the exact image build. narrowing the context to its owned inputs removed the android build artifacts from the transfer. the build still ran out of vm space while materializing the toolchain and dependency layers.

close when the declared backend publisher produces the api and worker artifacts for the integrated source, both boot with the linked library, and a playback read against the deployed api returns the expected fresh start and raw account observation. verify the checkout worker's dependency image on the rehearsal host as well.

[backend image](../../docker/Dockerfile.backend) · [publisher](../../.github/workflows/backend-images.yml)
