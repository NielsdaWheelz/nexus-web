# the kernel's native webview did not open

two isolated macbook runs of `835825739` on api 35 installed the same built debug apk, resumed nexus main activity and selected webview 124.0.6367.219. neither exposed a webview or signed-out entry in the 30-second readiness check. the runs ended before input or timing. macbook saturated while they ran. the startup cause is unknown.

the earlier `723e9fa23` reached the same native journey on this provider and still missed two of five hold frame gates. the newer kernel needs its own held-contact and paint evidence.

reopen the artifacts in `nexus-menus-implementation/k-android-candidate-835825739-api35-native` under the macbook evidence directory. both package uninstalls, reserved listeners, and disposable avd cleanup were verified separately.

resolve when a fresh, exact kernel apk reaches the normal signed-out webview on macbook and completes both native repetitions, including measured warm taps and holds. the next probe records the owned process, devtools socket, and bounded startup event classifications before teardown.
