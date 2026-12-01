# Production environment contract

Operational order and recovery live only in [`deployment.md`](../../deployment.md).
This document owns the production variable boundaries.

## Inputs

Create the ignored files owner-only beside the tracked contracts:

```bash
install -m 600 deploy/env/env-prod.example deploy/env/env-prod
install -m 600 deploy/env/env-prod-frontend.example deploy/env/env-prod-frontend
install -m 600 deploy/env/env-prod-backend.example deploy/env/env-prod-backend
install -m 600 deploy/env/env-prod-database.example deploy/env/env-prod-database
install -m 600 deploy/env/env-prod-worker.example deploy/env/env-prod-worker
install -m 600 deploy/env/env-prod-backup.example deploy/env/env-prod-backup
```

| File | Owner |
|---|---|
| `env-prod` | values shared by web and backend |
| `env-prod-frontend` | devbox standalone web only |
| `env-prod-backend` | api/runtime database login, caddy, r2 and provider inputs |
| `env-prod-database` | bootstrap postgres image/login and administrative migration URL |
| `env-prod-worker` | Worker parser path, timing, and schedule values only |
| `env-prod-backup` | operator-only private database backup bucket and credentials |

the shared, backend, worker and database inputs must partition their keys: a key may occur in exactly one
file. Blank, placeholder, malformed, forbidden, and duplicate values fail before
publication. Compose, not env files, owns worker lane/kind selection and the
candidate API/worker image digests.

`POSTGRES_IMAGE` and `CADDY_IMAGE` are exact digest references to the established
production images. Changing either is an infrastructure operation, not an
application release. API and worker digests come only from the CI candidate
manifest.

`env-prod-backup` contains exactly `R2_BACKUP_S3_API_ORIGIN`,
`R2_BACKUP_BUCKET`, `R2_BACKUP_ACCESS_KEY_ID`, and
`R2_BACKUP_SECRET_ACCESS_KEY`. use a separate private bucket and credentials
scoped to object read/write access in that bucket; retention lists and deletes
archives with them. these values never enter
the three application inputs, frontend candidates, api, or workers. the bounded
backup container receives them only during backup operations.
the access key id is 32 lowercase hexadecimal characters; its secret is 64.
copy the s3 secret access key, not the separate cloudflare api token value.

## Publication

```bash
./deploy/hetzner/sync-env.sh
```

the publisher validates the application and administrative inputs separately.
`DATABASE_URL` must select `nexus_runtime` on `postgres:5432/nexus`;
`MIGRATION_DATABASE_URL` must select `nexus` there with `POSTGRES_PASSWORD`.
the passwords must differ. `env-prod-database` contains exactly its five declared
keys. administrative, backup and management inputs are refused in app files.

ordinary application inputs become `/etc/nexus/runtime-config/<sha256>.env`.
caddy/connector image and site inputs remain only in the deployment descriptor,
which combines captured artifact/private-file paths and administrative inputs at
`/etc/nexus/config/<sha256>.env`. its `NEXUS_RUNTIME_CONFIG_FILE` names the exact
runtime file. `/etc/nexus/current.env` selects that descriptor by atomic rename.
api and both workers receive only the runtime file; migration explicitly
substitutes its administrative `DATABASE_URL`. postgres receives its bootstrap
fields; backup receives administrative postgres fields and the separate
`/etc/nexus/backup-config/<sha256>.env` selected by `/etc/nexus/backup.env`.
all three env artifacts are root:root mode `0400`. each file is checked against
its own content hash before release; the descriptor also binds the runtime path.

Publication is prepare-only: nothing restarts, and the next release picks up
whatever the pointers name. It is never invoked implicitly by a release, and it
is not tied to a source SHA — content addressing, not release state, is what
makes a published config identifiable. Keep a superseded config file in place
until you are sure no rollback wants it.

optional owner-chat memory uses two private json files from the central sharing
declaration. set `NEXUS_MEMORY_CLIENT_CONFIG` to the generated nexus `client.json`
and `NEXUS_MEMORY_CAPTURE_CONFIG` to `capture.json` when publishing. omission
publishes `null`. publication validates both closed contracts and coherent owner,
capture and admission before host work. admitted capture requires both files.
the client remains configured when capture is enabled without model reads;
its required nullable bearer is null exactly when `connect=false`.
it installs `/etc/nexus/memory-config/<sha256>.json` as root:10001 mode 0440
before recording that immutable path in the deployment descriptor. only the api and
interactive worker mount this file at `/run/secrets/nexus-memory-client.json`.
the background worker alone mounts the publisher file at
`/run/secrets/nexus-memory-capture.json`; its upload credential grants no mcp tools.
when jarvis and nexus share a host, both declarations can specify
`unix_socket: /run/nexus-memory/http.sock` with the configured loopback http
origin. the host must provide that socket in `/run/jarvis-nexus-memory` with
group `28080`. compose mounts the directory read-only into the three memory
roles. the socket carries normal authenticated memory requests.

compose owns the mounts and `MEMORY_CLIENT_CONFIG_PATH` /
`MEMORY_CAPTURE_CONFIG_PATH`; neither belongs in the three input env files.
release helpers receive no memory credential. publishing a changed file,
including absence, requires the
ordinary next release to activate it; no live reload or automatic deployment.
the first release with this handoff requires config publication even when
memory stays disabled.

for local host processes, `MEMORY_CLIENT_CONFIG_PATH` may name the original
owner-only file. the local overlay takes `NEXUS_MEMORY_CLIENT_CONFIG_FILE` for
interactive and `NEXUS_MEMORY_CAPTURE_CONFIG_FILE` for background. their private
files must be readable by the container's uid/gid 10001, as the production
root:10001 mode 0440 copies are.
keep the central generated source owner-only. the local fleet renderer supplies
the tracked absent declaration when a scope is disabled.

frontend config is captured separately, outside the source checkout:

```bash
python3 deploy/web/publish-env.py <source-sha> /private/path/frontend.env
```

the publisher accepts only the declared shared/frontend partitions, rejects
missing and misplaced keys, and writes a new owner-only file. it adds
`NEXUS_SOURCE_SHA`; it never starts a service. `deploy/web/build.sh` captures these
exact bytes with the standalone archive. every frontend config change requires
an explicit new build, including changes at the same source sha.

neither publisher is a release entrypoint. the sole application release command
is `deploy/release.sh <candidate-manifest.json>`.

## Boundary rules

- Supabase owns authentication only: issuer, JWKS, audiences, frontend URL, and
  frontend anonymous key. Product data never uses Supabase Database or Storage.
- the compose-local postgres is the only product database. both database URLs
  use `postgresql+psycopg`, host `postgres`, port `5432`, database `nexus`, and no
  query options. ordinary runtime has the restricted `nexus_runtime` login;
  only trusted deployment, migration and backup use the bootstrap `nexus` login.
  the operator creates the runtime login privately before restoring a backup
  or making the first release; restored grants may already name that role.
  `runtime-role.sql` applies its grants after restore/migration and checks that
  it owns no objects, inherits no roles, has no administrative attributes and
  cannot write the migration ledger or execute security-definer app functions.
  the pinned search extension retains its reviewed private tokenizer-cache helper.
- Cloudflare R2 is the only object store. `R2_S3_API_ORIGIN` is the shared public
  S3 origin; access key, secret, and bucket are VPS-only.
- `R2_BACKUP_*` is operator-only; application storage credentials cannot read
  or write the private database backup bucket.
- `NEXUS_INTERNAL_SECRET` is identical in web and VPS config.
- The app has one public origin, `APP_PUBLIC_URL`: auth redirects and Origin
  checks use it, and sessions exist only on it. Server Actions admit same-host
  posts only (Next.js's own check). The extension's one redirect origin,
  `NEXUS_EXTENSION_REDIRECT_ORIGINS`, is frontend-only.
- `SUPABASE_MANAGEMENT_ACCESS_TOKEN` is operator-only. It is never application
  config.
- `SUPABASE_AUTH_ADMIN_KEY` is local development bootstrap state. It is never
  production config.
- `X_API_BEARER_TOKEN`, platform LLM keys, stream signing material, R2
  credentials, and database credentials are VPS-only.
- Real env files, temporary merged files, provider tokens, and canonical
  published config contain secrets. Never commit, print, or copy them into
  repository files or public release records. the host stores the captured frontend
  configuration privately beside its immutable candidate.

## Worker contract

Production has exactly `interactive` and `background` workers. Their env
contains no `WORKER_LANE`: Compose assigns lanes; the registry
(`python/nexus/jobs/registry.py`) assigns kinds.

`PARSER_TEMP_ROOT` is exactly `/var/lib/nexus/parser-tmp`. Production Compose
binds that host directory only into the background worker; it is not a tunable
capacity control.

The background lane owns ordinary periodic work. The Project Gutenberg catalog
sync is operator-triggered: `nexus sync-gutenberg-catalog` in a one-off
`migration` container
([`deployment.md`](../../deployment.md#gutenberg-catalog-sync)); no worker runs
it.

## Provider checks

Before a config-bearing release, prove:

- hosted Supabase Auth settings are current: refresh-token rotation on, a
  ten-second reuse interval, and the dashboard-only current-password
  requirement disabled (the release no longer checks this);
- R2 bucket policy, browser upload CORS, lifecycle, and scoped credentials are
  current;
- the backup bucket has neither an enabled `r2.dev` endpoint nor a public custom
  domain, and its dedicated credentials can list, read, write and delete objects;
- paid provider accounts have the capacity implied by enabled feature flags;
- web and VPS hold the same internal secret without displaying it.
