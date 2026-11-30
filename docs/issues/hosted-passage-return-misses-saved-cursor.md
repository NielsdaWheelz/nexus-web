# a hosted passage can return to the top instead of the saved spot

a reader with a saved web article cursor opens a portable passage in that article. the passage opens and the saved cursor survives, but return can take the reader to the top.

in authenticated firefox, the saved cursor pointed to the start of paragraph 7, source offset 1592 (21%). opening the ordinary article placed that line 49 px below the scrollport top. opening the same article at a valid range beginning at offset 4490 placed the requested paragraph at 49 px and said the earlier place was held at 0%. return set scroll top to zero. paragraph 7 was then 785 px below the top of a 600 px scrollport. the server retained the original cursor at revision 1 throughout. both the original and revised never-read entry logic displayed 0% on this saved-cursor trip.

resolve when opening the first portable destination with this saved cursor offers its actual place, and return places paragraph 7 at the same reading line as an ordinary open. preserve the exact stored cursor until a deliberate reading action, and retain the real viewport departure on a later in-pane inspection.
