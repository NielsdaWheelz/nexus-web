# the reader size sheet dismisses on the installed emulator

**problem.** the reader settings destination was removed. the replacement size row works in place in the desk menu. on the installed android 16 emulator with webview 133, the more-actions sheet opened and then dismissed before the size tap.

**impact.** the desk reader can compare sizes in place. the installed app's step choice and header geometry could not be qualified in the reader.

**reproduction.** sign in to the installed lab apk and open a sectioned epub. at the 412px viewport, tap the more-actions button with touch input. the press-room photograph shows the size row at −2. open the sheet again after cutting lab web transport. the +4 radio becomes visible, then the sheet disappears while waiting to tap it. the native process and its webview connection stay alive. a preceding online run also lost the sheet after its row became visible.

**resolved when** a touch on a size segment in the installed reader re-sets the column while keeping the document and sheet open. measure the header before and after. replay the ordinary online case as well as the offline case.
