# shared handset interrupted the recovery rehearsal

in `full-40n`, the desktop and galaxy s22 exchanged edits and verified exact originals in both directions after a cold offline reopen. the next step was a physical android picker capture of a third, unuploaded image. another lab app took the foreground. the fixture stopped before tapping it. `dumpsys activity` confirmed `app.nexus.android.debug.margin_22582172d63d` was the resumed app.

the interrupted run's android package, adb routes, lab containers, networks and volumes were removed. its checkout remains available. the reopened cleanup log has sha256 `139a588f803af59a6b23fc47e349a23bff7ef115edb34043ec5acd10ee15fc0d`.

`full-40p` exported the browser archive and compiled its isolated apk. a second debug process appeared on the same handset, so the driver stopped before installing that apk. the current fixture package and adb routes were absent after the run. its own lab runtime was removed and its checkout was retained. the reopened receipt has sha256 `7ca784064f62eee7f03246c4f29ad8c7de5594f94aeef70dce30dc2ac7a88434`. the next rehearsal builds first and waits for the verified idle handset before physical input.

resolved when a handset window with one active test reaches the physical capture, verified frozen export and isolated restore. use the same window for the remaining shortcut and timing checks so another test cannot change the active selection or picker.
