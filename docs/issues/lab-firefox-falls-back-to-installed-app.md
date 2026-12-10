# lab firefox falls back to the installed application

`open_native_firefox` takes `/Applications/Firefox.app/Contents/MacOS/firefox` on macos when no `firefox` is on `PATH`. a lab run on such a machine starts the owner's installed browser binary under a private profile.

impact: starting that binary can apply a staged update beneath the owner's running instance. that happened once, from a probe outside the lab. the helper has no caller today, so the path is latent; `docs/book-drop.md` gives it one.

evidence: `python/scripts/lab_firefox.py:182-186`.

resolved when the fallback is gone and the helper refuses to start without a `firefox` on `PATH`, or the owner records that the fallback is intended. `docs/book-drop.md` pr 1 removes it.
