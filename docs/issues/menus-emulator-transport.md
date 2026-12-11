# cutover emulator loses its android transport

the corrected `integrated-native-23c6b2d1d-v5` rehearsal built and installed the matching apk, verified its digest, and reached native password handoff. during the collection restart, adb logged `connection terminated: read failed`. the app process and devtools endpoint were absent. cleanup found the forward and reverse listeners already gone. the later cases stopped at their empty-device checks because the interrupted case had left its package installed.

the runner removed the emulator, adb server and signed lab runtime. the launcher had used adb port 5665, outside the emulator's recommended range.

`integrated-native-a0df6776b-v6` reserved ports 5578 and 5579 and recorded transport changes. the trace shows one native hold menu, its release suppressed and its expected rows intact. the first failure was a closed devtools target during screenshot capture, concurrent with an adb read failure. the later repeats saw the package left by the interrupted case. owned device and lab cleanup passed and all 56 evidence hashes reopened. the two failures occurred at different points. the cause of the disconnect remains unknown.

resolve this when a clean detached run completes the product cases twice, preserves the exact apk and gesture witnesses, and the separate device and runtime cleanup checks pass.
