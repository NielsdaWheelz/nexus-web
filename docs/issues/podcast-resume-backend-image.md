# qualify the native binding in the immutable backend images

the api, release worker and checkout worker import the same native resume wheel. on 2026-12-06 docker desktop on macbook exhausted its vm disk. a disposable linux vm on macbook built all three exact targets for arm64 and amd64. each loaded the wheel as its runtime user. each packaged api applied schema 0364 and passed the reset, stale-save and fresh-start protocol against postgresql.

close when the declared backend publisher produces the api and worker artifacts for the integrated source, both boot with the linked library, and a playback read against the deployed api returns the expected fresh start and raw account observation. verify the checkout worker's dependency image on the rehearsal host as well.

[backend image](../../docker/Dockerfile.backend) · [publisher](../../.github/workflows/backend-images.yml)
