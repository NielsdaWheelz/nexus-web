# pencil and the handset turn zone

before reader-page pr 7, the phone opened connections for pencil taps in the
lower third. the turn zone now owns those taps in the local integration.

at `9e157d431`, a trusted browser touch on lower-third pencil made one turn in
26.7 ms and kept connections shut. touching the same pencil above the zone
opened its entry. the corresponding physical handset check remains open.

resolved when the page turns in the zone and a tap on the same pencil
outside it still opens the entry. a tap on a highlight keeps its own rules.
