# cutover emulator loses its android transport

the corrected `integrated-native-23c6b2d1d-v5` rehearsal built and installed the matching apk, verified its digest, and reached native password handoff. during the collection restart, adb logged `connection terminated: read failed`. the app process and devtools endpoint were absent. cleanup found the forward and reverse listeners already gone. the later cases stopped at their empty-device checks because the interrupted case had left its package installed.

the owner removed the emulator, adb server, and signed lab runtime. the launcher had used adb port 5665, outside the emulator's recommended range. the retry uses an unoccupied pair inside that range and records transport changes. the evidence does not yet establish why the transport restarted.

resolve this when a clean detached run completes the product cases twice, preserves the exact apk and gesture witnesses, and the separate device and runtime cleanup checks pass.
