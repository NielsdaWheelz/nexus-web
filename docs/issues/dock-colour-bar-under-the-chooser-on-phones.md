# on a phone the chosen colour's bar sits under the chooser, not a pen

**problem.** the selection dock shows the chosen highlight colour as a 16 by 3 px bar under a glyph. on a desk it sits under the pen. on a phone, for a fresh selection, the dock shows save and the colour chooser and no pen, so the bar sits under the chooser's disclosure chevron (`HighlightColourPicker.tsx`, where `primaryAction` is given). a bar under a chevron reads as "this is open", not as the colour the save will use.

**impact.** phones only, a fresh selection only. the colour is still chosen and applied correctly; its indicator is misread. the bar was 0 px wide, so invisible, until the palette pull request restored it; the question could not be seen before.

**evidence.** 2026-12-09, `dock-{press,study,solar}-390.png` in the palette's evidence: the control at x 52 to 96 carries the chevron and the bar. the colourist who signed the palette judged it a should-fix and could not tell which control the product means.

**resolved when** an interaction designer has said which control carries the chosen colour on a phone, and the bar or its replacement is photographed there in each room.
