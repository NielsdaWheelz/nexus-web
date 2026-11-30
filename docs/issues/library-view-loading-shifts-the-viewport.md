# a library sort briefly moves the viewport while its rows load

in desktop chromium, open a library with enough entries to scroll. scroll down, select a different title order, and delay the new entries response. with 88 articles and a 548px viewport, the port moved from 870px to its temporary maximum of 69px. the current rows disappeared and the bottom of the loading view came into sight. once the response arrived, the port returned to 870px in the new order. a wheel gesture during the wait moved it to zero and that position survived settlement.

this occurred both before and after removal of the obsolete pre-navigation hold. verify a fix with a delayed response in the mounted library. the loading state should preserve the user's position without showing the old order as current. user scrolling during the wait must still win, and a shorter completed result may clamp normally.
