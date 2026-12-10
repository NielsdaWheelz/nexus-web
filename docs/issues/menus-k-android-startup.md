# the kernel's native webview did not open

two isolated macbook runs of `835825739` on api 35 installed the same built debug apk, resumed nexus main activity and selected webview 124.0.6367.219. neither exposed a webview or signed-out entry in the 30-second readiness check. the runs ended before input or timing. macbook saturated while they ran. the startup cause is unknown.

the earlier `723e9fa23` reached the same native journey on this provider and still missed two of five hold frame gates. the newer kernel needs its own held-contact and paint evidence.

reopen the artifacts in `nexus-menus-implementation/k-android-candidate-835825739-api35-native` under the macbook evidence directory. both package uninstalls, reserved listeners, and disposable avd cleanup were verified separately.

resolve when a fresh, exact kernel apk reaches the normal signed-out webview on macbook and completes both native repetitions, including measured warm taps and holds. the next probe records the owned process, devtools socket, and bounded startup event classifications before teardown.

the first exact `1fcfdace6` pair also stopped before sign-in. a resumed pid created a webview debug socket in both attempts. the newest diagnostics retry reached the ordinary sign-in control in both repetitions and installed the exact apk. the first hold mounted 941.2 ms after trusted down, above its 800 ms bound. the second reached the drag/reopen check, then adb reported the device offline when the case released the package and reverse mappings. the outer runner removed the owned device and all listeners, and the lab removed its runtime.

the `8129edabd` candidate admits the same hold from the first due frame or timer. in trusted chromium, delaying either clock independently reproduced the gap on the base and gave 12 usable samples within two frames on the candidate. the worst was 13.3 ms after the hold completed. complete the installed checks on that exact candidate before closing this issue.
