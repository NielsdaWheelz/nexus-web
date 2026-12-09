# typography for sustained screen reading: what the evidence supports

scope: body-text typography for long-form reading on desktop (~60–70 cm) and phone (~30–36 cm). colour, contrast and dark mode are excluded except where font weight is concerned. grades: **A** meta-analytic or well replicated; **B** several consistent studies; **C** single, small or indirect; **D** convention without data; **X** contested or failed replication. "verified" means i fetched a page (pubmed abstract, pmc, publisher, author pdf) that confirms the paper exists and says what i attribute to it.

## 0. the frame: three constraints that generate most of the rules

almost every defensible rule falls out of three mechanisms.

1. **the eye moves in letters, not degrees.** mean saccade in skilled silent reading is 7–9 letter spaces, fixations 225–250 ms, regressions 10–15% of saccades. rayner states that "the appropriate metric is letters rather than visual angle" as long as text is of normal size. the perceptual span runs ~3–4 characters left of fixation and ~14–15 right. first and last fixations on a line land 5–7 letters in from each end, so about 80% of a line lies between the extreme fixations (rayner 2009, verified). so measure is properly counted in characters, and the return sweep is the only saccade whose size grows with the line.
2. **recognition is limited by spacing, not size (crowding).** the bouma law says critical spacing is roughly half the eccentricity. the "uncrowded window" holds the letters that can be read without moving the eyes, and its width in characters, the uncrowded span, predicts reading rate through a simple "4 fixations per second × span" rule (pelli & tillman 2008, verified). legge's "visual span" is the same idea. it is ≥10 letters centrally and shrinks to 1.7 letters at 15° (legge, mansfield & chung 2001, verified). the consequence: once letter spacing in degrees clears the foveal critical spacing, a larger print size doesn't widen the span in letters, because crowding is scale-invariant. hence a flat fluent range.
3. **the fluent range.** reading speed is maximal from a critical print size (CPS) of ~0.2° x-height up to ~2°, a factor of 10. books and newspapers sit at 0.23–0.24° x-height at 40 cm. legge & bigelow's survey found mean **computer-screen text at 0.19°, "slightly below the critical print size"**, with the smallest at 0.16° (legge & bigelow 2011, verified). typography sits just above the visual floor because paper costs money. a screen has no such constraint.

what follows is mostly the consequence of these three, plus a lot of small-n studies on the margins.

## 1. verdicts, ranked by expected effect

### 1.1 keep x-height comfortably above CPS (largest lever)
- **claim:** below ~0.2° x-height, reading speed collapses. within 0.2–2° it is flat for young normal readers. older eyes narrow the flat region.
- **grade:** A for the CPS and fluent range (many psychophysics studies, consensus value per legge & bigelow). B for "default web text sits at or near CPS on desktop". C for benefits well above CPS.
- **numbers:**
  - fluent range ≈0.2–2°; books 0.24° at 40 cm; screens 0.19° mean (legge & bigelow 2011).
  - older vs young readers: old (n=14, mean 68 y, no eye disease) matched young (n=16) only from 0.3° to 1.0° character size, and dropped to ~70% of young speed outside that range (akutsu et al. 1991).
  - phone use: mean print 0.8 M at 32.2 cm for web pages (n=100) and 1.1 M at 36.2 cm for texts (n=129) (bababekova et al. 2011). by my conversion (1 M = 1.454 mm) that is ≈0.21° and ≈0.25° x-height. phone web reading sits right at CPS too.
  - above CPS: rello, pielot & marcos 2016 (n=104, ages 14–54, wikipedia in arial, eye tracking) found fixation duration, subjective readability and comprehension improved up to 18 pt, with 10–14 pt worse. their monitor was a 17-inch 1024×768 screen, about 0.34 mm per pixel. 18 pt was therefore physically large: by my calculation ≈0.34–0.40° x-height at 60–70 cm (viewing distance not reported). their "use 24 px" advice does **not** transfer literally to modern screens. the result suggests comfort and fixation-duration benefits continue above the speed-defined CPS, but it rests on one study (C).
  - in wallace et al. 2022 (n=352), reading speed fell 1.5 wpm per year of age, and 2.6 wpm per year among the 118 readers aged ≥35.
- **implication:**
  - CSS px is designed to be roughly constant in angle: the reference pixel is ~0.0213° at 71 cm (css values 4). typical desktop CSS px is ~0.20–0.28 mm, about 0.021° at 65 cm. android webview CSS px = 1 dp ≈ 0.159 mm, about 0.028° at 33 cm. **a 16 px face with x-height 0.5 em gives 0.17° on desktop, below CPS.** 18 px gives 0.19°. 22 px gives 0.23°.
  - the same 16 px on a phone at 33 cm gives 0.22°. phones get more angle per CSS px.
  - desktop default ≈21–22 px; phone default ≈17–18 px, both for x-height ≈0.5 em. size by x-height, not nominal size.

### 1.2 individual differences dwarf population-level font effects, but "personalized fonts make you 35% faster" is overstated
- **claim:** across a population no font is reliably faster. preference does not predict speed. individuals vary across fonts, but how much of that variation is font rather than noise is not established.
- **grade:** B for "no population-level font effect among common text faces" (wallace 2022; arditi & cho 2005; legge et al. 2026; minakata & beier 2021 all converge). **X** for the 35% individual gain.
- **numbers (wallace et al. 2022, verified full text):**
  - 500 mechanical-turk workers recruited, 352 analysed, 16 fonts, about 96% on desktop or laptop.
  - each person read 5 fonts. each font got 2 passages of ~140 words split over 2 screens.
  - in the population model, font was **non-significant** overall. it was significant only for ages ≥35 (R²β = .005).
  - "fastest vs slowest font" = 314 vs 232 wpm (+35%).
  - preferred font was fastest 20% of the time and slowest 20% of the time, exactly chance with 5 fonts.
  - nuisance effects were larger than font effects: second screens were read 39 wpm faster than first screens, and each passage gained 1.6 wpm.
  - comprehension was near ceiling (median 90%).
- **my critique:** the 35% is the range of 5 noisy per-font means with no held-out replication. the expected range of 5 draws from one normal distribution is ≈2.33 σ. if per-font speed noise is ~15% (plausible for 4 screens of ~70 words with a 39 wpm screen-order effect), 35% is what the null predicts. idk the true per-font reliability. the paper's own cohen's d is flagged as "a rough sanity check".
- **implication:** offer a small set of vetted faces and let the reader choose. don't claim a speed benefit, and don't build font-recommendation machinery on this evidence.

### 1.3 line length (measure): 45–75 cpl is safe; the case against longer lines is weaker than lore says
- **claim:** on screen, speed is flat to slightly rising with more characters per line up to ~100 cpl. preference favours moderate lengths. one study found better comprehension at 55 than 100 cpl.
- **grade:** B for "speed is roughly flat or rising from ~45 to ~100 cpl on screen with scrolling". C for comprehension favouring ~55 cpl. D for 66 cpl as an optimum (tinker-era print data via spencer; no screen study isolates it).
- **numbers:**
  - dyson & kipping 1998: n=48, 25–100 cpl, 10 pt arial, ~800-word texts. 100 cpl was read faster than 25 cpl, partly but not wholly explained by scrolling time.
  - bernard et al. 2002: n=20, 45/76/132 cpl, no differences.
  - dyson & haselgrove 2001: comprehension 55 > 100 cpl, with no speed–accuracy trade-off.
  - "although longer line lengths may be read faster, people prefer a more moderate length" (all via dyson 2004 review, verified).
  - shaikh 2005: n=20, 35/55/75/95 cpl, fastest at 95 (secondary sources only).
  - ling & van schaik 2006: n=72 and n=99. longer lines helped visual **search**, shorter lines won on subjective measures. these were search and retrieval tasks, not continuous reading (verified).
  - return sweeps: corrective saccades follow 52% of return sweeps in adults and 68% in children (parker, slattery & kirkby 2019, n=47/48; figure verified via the authors' later preprint).
  - return sweeps "influence ~20% of all reading fixations" (slattery & parker 2019).
  - less-skilled readers and spellers make more undershoot errors (parker & slattery 2021, n=120).
  - longer lines are generally reported to raise undershoot, but i couldn't open a primary source that quantifies this ([unverified]).
- **phone-specific:** no typical-adult study i could verify. for high-school students with dyslexia, a small device with very short lines raised speed 27%, cut fixations 11%, and more than halved regressions, with no comprehension cost (schneps et al. 2013, verified). n is not confirmed in what i read.
- **implication:**
  - desktop: cap at ~65–75 cpl (about 31–35 em for a typical text serif averaging ~0.47 em per character). the return sweep then spans ~14–16° at 21 px.
  - phone: a 360–412 px viewport with 16–20 px margins and 17–18 px type yields 37–47 cpl. that is fine; don't shrink type to gain characters.

### 1.4 leading: too tight hurts, moderate suffices, extra buys little for normal central vision
- **grade:** B for "below ~1.2 em hurts, and there is a plateau above ~1.3–1.5 em". C for any precise optimum.
- **numbers:**
  - foveal RSVP with flanking lines (n=5): speed rose with vertical spacing up to 1.2–1.5× "standard single spacing", then plateaued at the unflanked rate. the periphery benefited more (chung 2004).
  - in AMD patients (n=8 passages, n=4 RSVP), line spacing from 1× to 4× had no effect (chung et al. 2008).
  - rello 2016 tested 0.8/1.0/1.4/1.8 × the browser default (≈1.2 em), i.e. ≈0.96–2.16 em. 0.8 lowered comprehension, 1.8 lowered subjective comprehension, and line spacing had no effect on fixation duration.
  - dyson 2004: no modern studies, and the 1980s data are inconclusive.
- **implication:** use 1.45–1.6 em for latin text (default 1.5). longer lines get the upper end (convention, D). phone 1.45–1.55.

### 1.5 letter and word spacing: leave the font's spacing alone for typical readers
- **grade:** B (convergent nulls) that extra letter spacing doesn't help typical adult text reading. X for dyslexia-specific benefit.
- **numbers:**
  - critical letter spacing sits essentially at standard courier spacing, with "no increase in reading speed" beyond it, foveally or peripherally (chung 2002, n=6).
  - +1.0–1.5 pt spacing shortened fixations in single sentences (perea & gomez 2012). in 367-word passages, +1.2 pt shortened fixations but slightly increased fixation count, with no net gain (perea et al. 2016).
  - dyslexia: zorzi et al. 2012 reported large accuracy gains in italian and french children. hakvoort 2017 and duranovic 2018 replicated accuracy only, not speed (both [unverified], via galliussi).
  - galliussi et al. 2020 (n=64 dyslexic + 64 controls): extra letter spacing slightly *slowed* reading (4.12 vs 4.04 syll/s), extra word spacing slightly helped (4.03 vs 4.12), and nothing was dyslexia-specific.
  - slattery & rayner 2013: intra- and inter-word spacing interact. widening letters without widening word spaces degrades word segmentation.
- **implication:** default tracking 0. if a spacing control is offered, raise word spacing with letter spacing. small ranges (letter +0–0.05 em, word +0–0.1 em) are harmless.

### 1.6 serif vs sans, stroke contrast, width, apertures, weight
- **grade:** A/B that serif vs sans per se has no reading-speed effect. C for stroke contrast, apertures, width and weight (threshold or letter-recognition tasks, not sustained reading).
- **numbers:**
  - fonts differing only in serifs: "RSVP and continuous reading speeds showed no effect of serifs". 5% serifs gave a tiny threshold gain attributable to spacing (arditi & cho 2005).
  - low stroke contrast lowered size thresholds. serif × contrast interact (minakata & beier 2022).
  - closed apertures impair parafoveal letter recognition (beier & oderkerk 2022).
  - high-contrast bold impairs recognition (beier & oderkerk 2021).
  - wider fonts improve parafoveal and peripheral recognition (oderkerk & beier 2022). but in reading, four univers widths (n=25) gave **no reading-speed difference**: readers traded fixation count against duration (minakata & beier 2021).
  - boldness helps at small angles only, and both weight extremes hurt (beier & oderkerk 2019). bold improved threshold legibility "only at the thinnest width tested" (sheedy et al. 2005).
  - novel low-vision fonts (ACT Easy) gave no maximum-speed advantage; "what matters most ... is size and contrast" (legge et al. 2026, PLOS ONE).
- **implication:** choose a text face with moderate stroke contrast, open apertures, a generous x-height (≥0.48 em), regular width and a normal text weight (400). use a slightly heavier grade only at small sizes or for low-quality rendering. serif vs sans is a taste call.

### 1.7 justification and hyphenation
- **grade:** C that justification *without* hyphenation (uneven word spaces) slows reading. D for everything about hyphenated justification on screen.
- **numbers:**
  - fill-justified unhyphenated text slowed reading in one of two printed studies (n=21 vs 25, and 46 vs 41), with no comprehension difference (trollip & sales 1986, verified but scan partly garbled).
  - for post-stroke patients (n=20), "sloppy" unhyphenated justification was read 32 wpm slower (p = .01), with no comprehension difference (veytsman & akhmadeeva 2017, verified).
  - their earlier study found hyphenated justification read slightly faster than ragged right, with slightly worse delayed recall (akhmadeeva et al. 2016, [unverified primary]; summarised in the 2017 paper).
- **implication:** ragged right by default. justification only with `hyphens: auto` and a correct `lang`. the CSS spec requires known language for auto-hyphenation (css-text-3, verified). on phones at ~40 cpl, justification without hyphenation produces gross word-space variance, so avoid it. hyphenation on ragged narrow columns is optional and unstudied (D).

### 1.8 links, emphasis, case, italics, numerals inside running text
- **links:**
  - multiple coloured words in black text had no negative impact on reading. a single coloured word reduced skipping. hyperlinked uncommon words invited rereading (fitzsimmons et al. 2019, verified). links change skim strategy (fitzsimmons et al. 2020). grade C/B.
  - link format affected visual-search speed; bold+underline was preferred (ling & van schaik 2004, search task). grade C.
  - implication: coloured, subtly underlined links are fine. many links in a paragraph are less salient than one.
- **case:**
  - upper case has ~0.1 log unit lower size thresholds than lower case, and was read faster than mixed case at 2× acuity size, with the advantage vanishing at larger sizes (arditi & cho 2007).
  - lowercase words need 10–20% more size than single letters for threshold legibility, against "word shape" theories (sheedy 2005).
  - "all caps is unreadable" is lore at normal sizes. the real cost of long all-caps runs in prose is unknown to me (D). use small caps for acronyms only on taste.
- **italics:** tinker-era work reportedly found italic slows reading ([unverified]; i saw only a secondary review table). no screen eye-tracking study found. D/C.
- **numerals:** no reading-performance evidence found. oldstyle vs lining is convention (D).

### 1.9 specialty and novelty fonts (see §3)
dyslexie, opendyslexic, sans forgetica and bionic reading: no replicated benefit. lexend and atkinson hyperlegible: no peer-reviewed reading-speed evidence found.

## 2. numbers table

assumptions:
- desktop CSS px ≈0.24 mm (range 0.20–0.28) at 65 cm → **0.021° per px** (0.016–0.027).
- android webview CSS px = 1 dp ≈0.159 mm at 33 cm → **0.028° per px** (0.025–0.030 at 36–30 cm).
- the android "display size" setting and webview text zoom rescale this. measure on the device.
- ratios assume a text face with x-height ≈0.5 em and mean running-text advance ≈0.47 em per character. measured from google-fonts static files: literata 0.507 em x-height / 0.475 em per char, source serif 4 0.475/0.476, roboto serif 0.518/0.514, newsreader 0.426/0.422, charis sil 0.482/0.447, eb garamond 0.400/0.377. scale size up for low-x-height faces like newsreader and garamond.

| parameter | desktop default | desktop range | phone default | phone range | basis |
|---|---|---|---|---|---|
| x-height angle | 0.23° | 0.20–0.40° | 0.25° | 0.21–0.40° | CPS 0.2° (A); books 0.24°; older readers ≥0.3° (B) |
| body font-size (x≈0.5 em) | 21–22 px | 19–30 px | 18 px | 16–24 px | conversion above; user-adjustable |
| measure | 65 cpl ≈ 31–33 em (`max-width: 32em`) | 45–80 cpl | viewport-limited, ≈38–45 cpl | ≥30 cpl | dyson 2004 (B/C); lore 66 (D) |
| return-sweep angle | ≈14° | ≤17° | ≈9° | — | derived |
| line-height (latin) | 1.5 | 1.4–1.65 | 1.5 | 1.4–1.6 | chung 2004, rello 2016 (B/C) |
| line-height (hangul) | 1.7 | 1.6–1.9 | 1.7 | 1.6–1.8 | klreq example 160%; convention (D) |
| paragraph separation | indent 1–1.5 em, no space; or 0.6–1 em space, no indent | either, never both | 0.6–0.8 em space, no indent | either | D |
| letter-spacing | 0 | 0 to +0.05 em | 0 | 0 to +0.05 em | chung 2002, perea 2016 (B) |
| word-spacing | 0 | 0 to +0.1 em (raise with letter spacing) | 0 | 0 to +0.1 em | galliussi 2020, slattery & rayner 2013 (C) |
| alignment | left / ragged | justified only with hyphenation | left / ragged | ragged | trollip & sales 1986; veytsman 2017 (C) |
| hyphenation | off when ragged; on if justified (`hyphens:auto` + `lang`) | — | optional `hyphens:auto` on ragged | — | D |
| weight | 400, no lighter than ~350 | 350–500 | 400 | 400–500 at small sizes | beier & oderkerk 2019; sheedy 2005 (C) |
| optical size | `font-optical-sizing: auto` (opsz ≈ CSS px) | — | same | — | css-fonts-4 ED says UA picks opsz near used font-size; no reading data (D) |

side margins: no performance evidence (dyson 2004; youngman & scharff 1998 via dyson). keep ≥16 px on phone so the text block doesn't touch the bezel or gesture zones (D).

## 3. debunked or overhyped

- **bionic reading (X; failed):** 100 paragraphs, bionic vs normal, no difference in reading times (snell 2024, verified). a registered eye-tracking report (n=90) found no gaze-duration or skipping benefit ([unverified]; secondary report only).
- **sans forgetica (X; failed):**
  - four experiments: memory equal to arial or sometimes worse, despite being rated harder to read (taylor et al. 2020, verified).
  - "sans forgetica is not desirable for learning" (geller, davis & peterson 2020; listing verified).
  - a later study found an effect only when no test was expected ([unverified] detail).
- **dyslexie / opendyslexic (X/failed):**
  - dyslexie gave no gain in speed or accuracy (n=170 dyslexic; then 102 + 45), and children preferred arial or times (kuster et al. 2018).
  - opendyslexic: no rate or accuracy gain in a single-subject design (wery & diliberto 2017).
  - dyslexie's 7% wpm gain over arial vanished once arial's spacing was matched (marinus et al. 2016, n=39).
  - letterform had no effect in galliussi 2020.
- **extra-large letter spacing for dyslexia (X):** accuracy effects partly replicate, speed effects don't, and nothing was dyslexia-specific in galliussi 2020.
- **"serif for print, sans for screen" / "serifs guide the eye" (A-level null):** arditi & cho 2005. high-DPI screens moot the old hinting argument anyway.
- **"word shape" / "lowercase is inherently more legible":** sheedy 2005 (letter superiority) and arditi & cho 2007 (upper case more legible at threshold) contradict it.
- **"66 characters is optimal":** a print-era convention. screen data show flat or rising speed to ~100 cpl. comprehension and preference are the only arguments for moderate measures.
- **"personalized fonts increase speed 35%":** see 1.2. population effect null, and the individual effect is not separated from noise.
- **lexend's "empirically shown to improve reading proficiency":** i found no peer-reviewed study. the claim appears to rest on an unpublished study of ~20 third-graders ([unverified]; promotional site plus a forum critique).
- **atkinson hyperlegible:** designed for low-vision character disambiguation. i found no peer-reviewed reading-speed study. ACT Easy, a comparable low-vision design, showed no maximum-speed advantage (legge et al. 2026).

## 4. where evidence is thin

- **session length.** nearly every study uses passages of seconds to minutes (wallace: ~140 words per font; perea: 367 words; rello: one article). nothing i found measures fatigue or comprehension over 30–90 minute sessions, which is this app's use case. comfort claims for leading, size and margins are extrapolations.
- **comprehension sensitivity.** comprehension measures sit near ceiling (wallace median 90%), so most "no comprehension cost" findings are weak nulls.
- **effect-size context:**
  - brysbaert 2019 (190 studies, 18,573 participants): adult silent reading averages 238 wpm for non-fiction and 260 for fiction, with SD across studies of 51 wpm. most adults fall between 175 and 300 wpm for non-fiction.
  - against that, typical typographic effects in the fluent range are 0–5% (≈0–12 wpm), smaller than session order effects (wallace: +39 wpm from first to second screen).
  - only size below CPS, age, and pathological settings (sloppy justification, extreme spacing) produce effects comparable to individual differences.
- **phone measure, phone leading, narrow-column hyphenation for typical adults:** no direct data i could verify.
- **hyphenation in english continuous reading:** i found no eye-tracking study of line-end hyphenated words in english. finnish compound studies don't transfer.
- **paragraph indent vs space:** no data found (D).
- **optical sizing and grade axes:** no reading studies found. the rationale is typographic: lower contrast, wider spacing and larger x-height at small opsz, which the threshold data in 1.6 make plausible (C, by inference).
- **italics on screens, oldstyle numerals, small caps:** pre-1960s or no data.
- **verse.** no empirical work found. convention (D):
  - preserve the author's line breaks.
  - never justify or hyphenate verse.
  - set turnovers with a hanging indent (`padding-left: 2em; text-indent: -2em` per line, so turnovers indent ~2 em). a lighter alternative is a right-aligned turnover, as in some print traditions.
  - on phones, prefer reducing size slightly (still ≥0.2°) over more than ~1 turnover per line.
  - stanza breaks: a full blank line, distinct from paragraph spacing.
  - the measure is the poem's longest line, so size the column to it on desktop rather than to prose cpl.
- **korean and cjk (D):**
  - klreq (verified): line breaking "on character or word basis", chosen per paragraph or document. spacing is proportional, e.g. "160%" of character size. even-space alignment is the hangul default. no hangul hyphenation. kinsoku-style prohibitions apply (no closing parenthesis or period at line start, no opening parenthesis at line end).
  - css-text-3 (verified) names `word-break: keep-all` as "the other common behavior for Korean". use it for modern prose (eojeol breaks, like english). `normal` (syllable breaks) also works, especially with justification.
  - hangul syllables fill the em box with no ascender or descender air, so the same numeric line-height yields less inter-line white than latin. hence ~1.6–1.8 (convention).
  - mixed latin–hangul: latin glyphs in korean fonts are often small or ill-matched. put a latin face first in the stack and a hangul face second, or normalise with `size-adjust` in `@font-face` ([unverified] cross-browser support details).
  - wpm norms don't transfer to korean.
- **presbyopia and close phone distances.** bababekova shows phones held closer than books, which raises accommodation demand. presbyopes push the phone out, which shrinks angular size. the phone default should err large and the size control must be prominent. this is inference from akutsu 1991 and optics, not a phone-specific trial.
- **the 52% corrective-saccade figure** comes from multiline lab text at fixed length. how it scales with measure on screens is unquantified in what i read.

## 5. sources

verified = fetched a page confirming existence and the attributed claim. [unverified] = secondary only or not fetched.

1. Legge GE, Bigelow CA (2011). Does print size matter for reading? A review of findings from vision science and typography. J Vis 11(5):8. https://pmc.ncbi.nlm.nih.gov/articles/PMC3428264 (verified)
2. Rayner K (2009). Eye movements and attention in reading, scene perception, and visual search. QJEP 62(8):1457–1506. https://doi.org/10.1080/17470210902816461 (verified via author-hosted pdf https://pages.ucsd.edu/~bkbergen/cogs200/Rayner-Bartlett.pdf)
3. Pelli DG, Tillman KA (2008). The uncrowded window of object recognition. Nat Neurosci 11:1129–35. https://pubmed.ncbi.nlm.nih.gov/18828191/ ; pdf https://www.cns.nyu.edu/~msl/courses/2223/Readings/Pelli-NatNeurosci2008.pdf (verified)
4. Legge GE, Mansfield JS, Chung STL (2001). Psychophysics of reading XX. Vision Res 41:725–43. https://pubmed.ncbi.nlm.nih.gov/11248262/ (verified)
5. Slattery TJ, Parker AJ (2019). Return sweeps in reading: processing implications of undersweep-fixations. Psychon Bull Rev 26:1948–57. https://pubmed.ncbi.nlm.nih.gov/31325039/ (verified)
6. Parker AJ, Slattery TJ, Kirkby JA (2019). Return-sweep saccades during reading in adults and children. Vision Res 155:35–43. https://pubmed.ncbi.nlm.nih.gov/30625336/ (verified; 52%/68% verified via authors' preprint https://eprints.bournemouth.ac.uk/33155/3/JECP_R2_clean.pdf)
7. Parker AJ, Slattery TJ (2021). Spelling ability influences early letter encoding during reading. QJEP 74:135–49. https://pubmed.ncbi.nlm.nih.gov/32705948/ (verified)
8. Dyson MC (2004). How physical text layout affects reading from screen. Behaviour & IT 23(6):377–93. pdf https://stu.westga.edu/~ssynan1/literacy/Dyson.pdf (verified; source for dyson & kipping 1998, dyson & haselgrove 2001, bernard et al. 2002, youngman & scharff 1998, kolers 1981, kruk & muter 1984)
9. Shaikh AD (2005). The effects of line length on reading online news. Usability News 7(2). [unverified: secondary descriptions only]
10. Ling J, van Schaik P (2006). The influence of font type and line length on visual search and information retrieval in web pages. IJHCS 64:395–404. https://doi.org/10.1016/j.ijhcs.2005.08.015 (verified via pdf)
11. Nanavati AA, Bias RG (2005). Optimal line length in reading: a literature review. Visible Language 39(2). https://journals.uc.edu/index.php/vl/article/view/5765 (verified abstract)
12. Schneps MH et al. (2013). Shorter lines facilitate reading in those who struggle. PLoS One 8:e71161. https://pubmed.ncbi.nlm.nih.gov/23940709/ (verified)
13. Rello L, Pielot M, Marcos MC (2016). Make it big! The effect of font size and line spacing on online readability. CHI '16, 3637–48. https://doi.org/10.1145/2858036.2858204 (ACM page blocked; verified via authors' slides https://www.slideshare.net/slideshow/make-it-big-the-effect-of-font-size-and-line-spacing-on-online-readability-62004998/62004998 and https://editingresearch.byu.edu/?p=10398)
14. Wallace S et al. (2022). Towards individuated reading experiences: different fonts increase reading speed for different individuals. ACM TOCHI 29(4):38. https://jeffhuang.com/papers/Readability_TOCHI22.pdf (verified full text)
15. Brysbaert M (2019). How many words do we read per minute? A review and meta-analysis of reading rate. J Mem Lang 109:104047. https://doi.org/10.1016/j.jml.2019.104047 ; pdf https://reader.ku.edu/sites/reader/files/2024-01/How%20many%20words%20do%20we%20read%20per%20minute%20(1).pdf (verified)
16. Akutsu H, Legge GE, Ross JA, Schuebel KJ (1991). Psychophysics of reading X: effects of age-related changes in vision. J Gerontol 46:P325–31. https://pubmed.ncbi.nlm.nih.gov/1940088/ (verified)
17. Bababekova Y et al. (2011). Font size and viewing distance of handheld smart phones. Optom Vis Sci 88:795–7. https://pubmed.ncbi.nlm.nih.gov/21499163/ (verified)
18. Arditi A, Cho J (2005). Serifs and font legibility. Vision Res 45:2926–33. https://pubmed.ncbi.nlm.nih.gov/16099015/ (verified)
19. Arditi A, Cho J (2007). Letter case and text legibility in normal and low vision. Vision Res 47:2499–505. https://pubmed.ncbi.nlm.nih.gov/17675131/ (verified)
20. Sheedy JE et al. (2005). Text legibility and the letter superiority effect. Hum Factors 47:797–815. https://pubmed.ncbi.nlm.nih.gov/16553067/ (verified)
21. Minakata K, Beier S (2021). The effect of font width on eye movements during reading. Appl Ergon 97:103523. https://pubmed.ncbi.nlm.nih.gov/34225106/ (verified)
22. Minakata K, Beier S (2022). The dispute about sans serif versus serif fonts. Acta Psychol 228:103623. https://pubmed.ncbi.nlm.nih.gov/35661978/ (verified)
23. Beier S, Oderkerk CAT (2019). Smaller visual angles show greater benefit of letter boldness. Acta Psychol 199:102904. https://pubmed.ncbi.nlm.nih.gov/31421483/ (verified)
24. Beier S, Oderkerk CAT (2021). High letter stroke contrast impairs letter recognition of bold fonts. Appl Ergon 97:103499. https://pubmed.ncbi.nlm.nih.gov/34174575/ (verified)
25. Beier S, Oderkerk CAT (2022). Closed letter counters impair recognition. Appl Ergon 101:103709. https://pubmed.ncbi.nlm.nih.gov/35217404/ (verified)
26. Oderkerk CAT, Beier S (2022). Fonts of wider letter shapes improve letter recognition in parafovea and periphery. Ergonomics 65:753–61. https://pubmed.ncbi.nlm.nih.gov/34704915/ (verified)
27. Legge GE, Xiong Y-Z, Gao, Gage R, Knickel, Bigelow C (2026). Assessment of newly designed fonts for visual accessibility. PLOS ONE, doi 10.1371/journal.pone.0345068. https://ideas.repec.org/a/plo/pone00/0345068.html ; lab summary https://cla.umn.edu/psychology/news-events/story/umn-study-reveals-what-truly-matters-reading-accessibility (verified via listing and lab summary; full text not read)
28. Chung STL (2002). The effect of letter spacing on reading speed in central and peripheral vision. IOVS 43:1270–6. https://pubmed.ncbi.nlm.nih.gov/11923275/ (verified)
29. Chung STL (2004). Reading speed benefits from increased vertical word spacing in normal peripheral vision. Optom Vis Sci 81:525–35. https://pubmed.ncbi.nlm.nih.gov/15252352/ (verified)
30. Chung STL et al. (2008). Reading speed does not benefit from increased line spacing in AMD patients. Optom Vis Sci 85:827–33. https://pubmed.ncbi.nlm.nih.gov/18772718/ (verified)
31. Perea M, Gomez P (2012). Subtle increases in interletter spacing facilitate the encoding of words during normal reading. PLoS One 7:e47568. https://pmc.ncbi.nlm.nih.gov/articles/PMC3474730 (verified via search listing and abstract)
32. Perea M, Giner L, Marcet A, Gomez P (2016). Does extra interletter spacing help text reading in skilled adult readers? Span J Psychol 19:E26. https://www.cambridge.org/core/journals/spanish-journal-of-psychology/article/does-extra-interletter-spacing-help-text-reading-in-skilled-adult-readers/28F2F94EBC5DA75EF6A6E73110871C8F (verified)
33. Slattery TJ, Rayner K (2013). Effects of intraword and interword spacing on eye movements during reading. Atten Percept Psychophys 75:1275–92. https://pubmed.ncbi.nlm.nih.gov/23709061/ (verified abstract)
34. Zorzi M et al. (2012). Extra-large letter spacing improves reading in dyslexia. PNAS 109:11455–9. https://pubmed.ncbi.nlm.nih.gov/22665803/ (verified)
35. Galliussi J et al. (2020). Inter-letter spacing, inter-word spacing, and font with dyslexia-friendly features. Ann Dyslexia 70:141–52. https://pmc.ncbi.nlm.nih.gov/articles/PMC7188700 (verified)
36. Hakvoort B et al. (2017); Duranovic M et al. (2018). letter-spacing replications. [unverified: described in Galliussi 2020]
37. Marinus E et al. (2016). A special font for people with dyslexia: does it work and, if so, why? Dyslexia 22:233–44. https://pubmed.ncbi.nlm.nih.gov/27194598/ (verified)
38. Kuster SM et al. (2018). Dyslexie font does not benefit reading in children with or without dyslexia. Ann Dyslexia 68:25–42. https://pubmed.ncbi.nlm.nih.gov/29204931/ (verified)
39. Wery JJ, Diliberto JA (2017). The effect of a specialized dyslexia font, OpenDyslexic, on reading rate and accuracy. Ann Dyslexia 67:114–27. https://pubmed.ncbi.nlm.nih.gov/26993270/ (verified)
40. Taylor A et al. (2020). Disfluent difficulties are not desirable difficulties: the (lack of) effect of Sans Forgetica on memory. Memory 28:850–7. https://pubmed.ncbi.nlm.nih.gov/32364830/ (verified)
41. Geller J, Davis SD, Peterson DJ (2020). Sans Forgetica is not desirable for learning. Memory. https://collaborate.princeton.edu/en/publications/sans-forgetica-is-not-desirable-for-learning/ (listing verified; abstract via search)
42. Snell J (2024). No, Bionic Reading does not work. Acta Psychol 247:104304. https://pubmed.ncbi.nlm.nih.gov/38723450/ (verified)
43. bionic-reading registered eye-tracking report (n=90). [unverified: secondary report https://scienceblog.com/bionic-reading-bolds-first-half-each-word-promise/]
44. Trollip SR, Sales G (1986). Readability of computer-generated fill-justified text. Hum Factors 28:159–63. https://gwern.net/doc/design/typography/1986-trollip.pdf (verified; scan partly garbled)
45. Veytsman B, Akhmadeeva L (2017). To justify or not to justify? TUGboat 38(2):171–2. https://tug.org/TUGboat/tb38-2/tb119veytsman-justify.pdf (verified)
46. Akhmadeeva L, Gizatullin R, Veytsman B (2016). Are justification and hyphenation good or bad for the reader? TUGboat 37(2):148–51. [unverified: summarised in #45]
47. Fitzsimmons G, Weal MJ, Drieghe D (2019). The impact of hyperlinks on reading text. PLoS One 14:e0210900. https://pubmed.ncbi.nlm.nih.gov/30726235/ (verified)
48. Fitzsimmons G et al. (2020). The impact of skim reading and navigation when reading hyperlinks on the web. PLoS One 15:e0239134. https://pubmed.ncbi.nlm.nih.gov/32941471/ (verified)
49. Ling J, van Schaik P (2004). The effects of link format and screen location on visual search of web pages. Ergonomics 47:907–21. https://pubmed.ncbi.nlm.nih.gov/15204282/ (verified)
50. Tinker MA (1963). Legibility of Print (italic findings). [unverified]
51. Lexend efficacy claim: https://lexend.com/ ; critique https://typedrawers.com/discussion/comment/43385 [unverified underlying study]
52. W3C. Requirements for Hangul Text Layout and Typography (klreq). https://www.w3.org/TR/klreq/ (verified)
53. W3C. CSS Text Module Level 3 (word-break keep-all; hyphens and lang). https://www.w3.org/TR/css-text-3/ (verified)
54. W3C. CSS Values and Units Level 4 (reference pixel 0.0213°). https://www.w3.org/TR/css-values-4/ (verified)
55. W3C. CSS Fonts Level 4 editor's draft (font-optical-sizing). https://drafts.csswg.org/css-fonts-4/ (verified)
56. Android developers. Support different pixel densities (dp = px at 160 dpi). https://developer.android.com/training/multiscreen/screendensities (verified)
57. Google Fonts metadata (axes): literata opsz 7–72 / wght 200–900 (TypeTogether); source serif 4 opsz 8–60 (Grießhammer); newsreader opsz 6–72 (Production Type); roboto serif opsz 8–144, wdth 50–150, GRAD −50–100; merriweather opsz 18–144; noto serif KR wght only. https://fonts.google.com/metadata/fonts (observed 2026-12-09; x-heights measured from the served static woff2 with fontTools)

### typeface shortlist (credible for long-form screen reading, by construction not by trial)
no reading study compares these faces. the case is that each has moderate stroke contrast, open apertures, x-height ≥0.47 em, regular width and real optical sizes (C, by inference from 1.6).
- **literata** (opsz 7–72; x 0.507). commissioned for google play books. the best fit for the app's register.
- **source serif 4** (opsz 8–60; x 0.475). the most neutral.
- **roboto serif** (opsz plus a GRAD axis, so weight can change without reflow. useful for a dark-mode weight tweak, which is the other agent's call).
- **newsreader** (opsz 6–72) has a low x-height (0.426). it needs ~15% more font-size to match.
- **charter** / **charis sil** (x 0.482). no opsz, but sturdy, low contrast and open.
- korean: **noto serif kr** (x 0.514 for its latin). pair it with a latin text face listed first.
