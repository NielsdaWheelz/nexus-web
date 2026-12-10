# pencil paint is unverified in webkit

on macbook, playwright webkit 27.2 registered two custom highlights and
reported their declared decorations. the screenshot contained neither
underline nor a green background control on the same range. chromium
156, firefox 157 and android webview 113 drew the dotted rule below the
solid control.

reproduce with the static preflight under the apparatus pencil evidence
directory. zoom or headless compositing may affect the webkit result.

resolved when an actual supported safari or webkit runtime draws the
reader's dotted rule at .28 em with the existing custom highlight path.
