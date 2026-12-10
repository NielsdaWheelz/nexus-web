# reader selectors have no open-beside choice

the chapter and section selector and the crowded document map use one shared
menu row per destination. choosing a row follows it in the current reader.
the previous selector forked that destination on shift-enter or shift-click.
its link rows also exposed the browser's native link commands. the map's
single-destination links and the reader's step links still admit native gestures.

in a desktop reader, open a section selector or crowded map band. each row
shows the exact destination and choosing it navigates in place. the
pre-cutover chromium check delivered `new_pane` to the reader port from
shift-enter on both selectors. ordinary navigation and the singleton's fork
still reach the same owner after cutover.

resolved when both selectors can send their captured destination to a new pane
through a discoverable affordance and the shared menu keeps one row per
destination throughout the invocation.
