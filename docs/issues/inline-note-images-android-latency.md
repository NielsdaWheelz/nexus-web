# android inline image saves exceed 400 ms

the 3 mib, 4096-pixel envelope is open. a galaxy s22 warm pick of the exact-limit png showed the original and editable caret at 333.2 ms. the atomic save was acknowledged at 488.3 ms, measured from the android picker callback. the direct read and combined commit preserved the original.

reproduce on macbook with the detached rehearsal and owned handset. select the exact-limit png, jpeg, or webp from downloads. the `phone-commit-31` evidence records the sixteen picker trials for tree `420cbd6fa2d33d213bdd590ebf718fcf5bc68dba`. its timing file has sha256 `a57efa13602833b21bbb8b99340bd615bd2a6d6447aba858e02eb18c22032afe`.

resolved when the final handset build passes every cold and warm row in the [qualification matrix](../inline-note-images.md) at 400 ms or less, including original pixels, editable caret and durable save. keep the release fenced until that result.
