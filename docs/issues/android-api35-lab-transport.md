# api 35 lab loses adb before sign-in

on macbook, fresh api 35 labs for `e843bc02f` installed the exact apk and attached to its webview. adb then went offline before the sign-in tap, including on a private server with an emulator port inside the sdk's advertised range. qemu was still running and exited cleanly under owned teardown. the cause of the transport loss is open.

the exact private-server replay is `nexus-seat-green-e843bc02f-native-04` under `~/.local/state/dev-server/evidence` on macbook. `seat-android-emulator-failure.json` records two transport read failures. the app never reached account binding on that replay. the api 34 image let the seat lab bind the synthetic account and reach the native gestures.

resolve when a disposable api 35 emulator stays online from verified package installation through real password handoff, one trusted gboard gesture and owned package teardown.
