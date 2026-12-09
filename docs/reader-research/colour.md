# colour, contrast, luminance and polarity for sustained screen reading

scope: surface and ink colour, contrast, polarity, ambient light, night themes, highlights, secondary inks. typeface, size and measure belong to another report. grades: A meta-analytic or well replicated; B several consistent studies; C single, small or indirect; D practitioner convention without data; X contested, failed or negative. "verified" means i fetched an index record (europe pmc, crossref, semantic scholar or a publisher page) and it matched the claim. most verifications reached the abstract only. effect sizes inside full texts i did not read are marked.

## 1. verdicts, ranked by expected effect

**1.1 luminance contrast drives legibility, but reading speed saturates early.** grade A/B (the minnesota "psychophysics of reading" series, replicated many times since).
numbers: legge, rubin and luebker 1987: peak rate was about 350 wpm for letters of 0.25 to 2 deg. at 1 deg, a tenfold cut in contrast slowed reading by less than half. results were "very similar for white-on-black and black-on-white". contrast matters more for very small (<0.25 deg) and very large letters, and in low vision. legge et al. 1997: the visual span shrank from about 10 characters at high contrast to under 2 at low contrast. legge et al. 1990: chromatic contrast alone can sustain normal reading speed. the two forms do not add. the reader uses whichever channel is stronger.
design implication: body ink needs to be comfortably above threshold, not maximal. near-black on off-white and off-white on dark grey both sit on the plateau. contrast is a budget. secondary inks may spend it down, but the margin shrinks for small metadata text. that text is the one place contrast still buys speed.

**1.2 positive polarity (dark on light) gives a small but replicated advantage in lit conditions, and it grows as text shrinks.** grade B.
numbers: buchner and baumgartner 2007: proofreading was better with positive polarity in both darkness and office light, and in black/white and blue/yellow. physiological strain measures and self-reported eyestrain did not differ. piepenbrock et al. 2013: the advantage held for younger and older adults, in acuity and proofreading. piepenbrock, mayr and buchner 2014 (human factors): the advantage "linearly increased with decreasing character size", tested at 8, 10, 12 and 14 pt (0.22 to 0.34 deg). piepenbrock, mayr and buchner 2014 (ergonomics): positive polarity gave smaller pupils and better proofreading, consistent with the display-luminance hypothesis. dobres et al. 2016 and 2017: glance-legibility thresholds were worst for negative polarity in dark ambient light. i did not extract per-study effect sizes. sample sizes are typical lab ns of roughly 20 to 60 per study [ns not verified].
mechanism: a brighter display gives a smaller pupil, so less aberration and more depth of field (grade C/B: one direct pupil study plus optics). legge 1987 found no polarity difference in reading speed at comfortable sizes. so the advantage shows in error detection and small-print thresholds, not in fluent reading of 1 deg text.
design implication: make light the default for daylight reading, especially for pdfs and small print. dark mode costs little at reader-chosen sizes for normal eyes. it is a comfort and ambient-light choice, not a performance choice.

**1.3 total emitted light in the evening matters for circadian outcomes. hue shifts alone at phone brightness have not shown sleep benefits.** grade B for light dose. grade C for the hue-only nulls.
numbers: chang et al. 2015 (pnas): an ipad-class e-reader used in the hours before bed, versus a printed book, gave longer sleep latency, less melatonin, a phase delay and lower next-morning alertness. the design was crossover with a small n [n of about 12 recalled, not verified]. schöllhorn et al. 2023 (n = 72 men): melanopic irradiance was manipulated at matched luminance and colour on a custom display, and effects on sleep latency and melatonin were dose-dependent. nagare, plitnick and figueiro 2019: night shift at either cct did not reduce melatonin suppression without a brightness change. duraccio et al. 2021 (n = 167, rct, 7 nights, actigraphy): there was no difference between night shift on, night shift off and no phone. the cochrane review of blue-blocking lenses (singh et al. 2023, 17 rcts) found very-low-certainty evidence on sleep and no visual-fatigue benefit.
design implication: the honest lever is fewer photons. a dark theme cuts mean page luminance by roughly 90 percent or more. a warm tint takes a further, smaller bite out of melanopic content. an app cannot produce schöllhorn's metamers. it can only lower luminance and shift appearance. the honest claim for an evening theme: "dimmer and warmer, which reduces the light you receive; turning screen brightness down matters more." do not claim better sleep.

**1.4 dark polarity helps some low-vision readers.** grade B (clinical consensus plus legge 1985).
numbers: legge et al. 1985 (n = 16 low-vision readers) tested polarity. 64 percent of the variance in peak rate was explained by central-field loss and by cloudy versus clear media. the abstract does not state the polarity result. the textbook account, that cloudy-media readers do better with white on black because there is less forward scatter, comes from this series [polarity direction not verified from the abstract]. piepenbrock 2013 found that healthy older adults still favoured positive polarity. lens scatter did not reverse the effect for them.
design implication: dark mode is an accessibility affordance for scatter-type vision loss and a comfort choice in dark rooms. it should not be the default on performance grounds.

**1.5 blink suppression and accommodative load are the real mechanisms of digital eye strain. the 20-20-20 rule has thin support.** grade B for blink. grade C for 20-20-20.
numbers: patel et al. 1991: average blink rate fell about fivefold during vdu use. sheppard and wolffsohn 2018 (review): prevalence is about 50 percent or more. symptoms split into accommodative or binocular strain and dry-eye. objective and subjective measures often fail to correlate. talens-estarelles et al. 2023 (n = 29 symptomatic users, uncontrolled pre/post, 2 weeks): reminders reduced symptoms (p ≤ 0.045). no tear-film or ocular-surface signs changed. the benefit was gone one week after stopping. no control arm was reported.
design implication: these effects come from viewing distance, task and time, not palette. colour cannot fix blink suppression. a reader could offer optional break nudges, but the evidence would not carry a strong claim.

**1.6 learner highlighting has a small effect. highlight hue has no demonstrated memory effect.** grade A/B for highlighting. grade D for hue.
numbers: ponce, mayer and méndez 2022 (meta-analysis, 36 articles, 85 effect sizes): learner-generated highlighting improved memory (g ≈ 0.36) but not comprehension (g ≈ 0.20, ns). instructor-provided highlighting helped both [numbers from secondary snippets, full text not read]. dunlosky et al. 2013 rated highlighting "low utility". the isolation (von restorff) effect is classic and robust. it predicts that over-highlighting removes the distinctiveness that made marks useful [hunt 1995 review: unverified]. i found no controlled study showing that a particular highlight hue improves recall. dzulkifli and mustafar 2013 is a narrative review, not evidence.
design implication: choose hues for legibility and for the user's own categories, not for memory. keep fills low in chroma so ink contrast survives. never let colour be the only carrier of a category.

**1.7 oled dark mode saves real power only at high brightness. pure black has a smear cost that is anecdotal but plausible.** grade B for power. grade D for smear.
numbers: dash and hu 2021 (mobisys, 4 phones, 6 apps): switching to dark mode saved 3 to 9 percent of power at 30 to 50 percent brightness, and 39 to 47 percent at 100 percent [percentages from purdue's press release, consistent with the paper record]. black smear comes from slow off-to-on pixel transitions on some panels during scrolling. it is reported in forums and vendor faqs. i found no controlled measurement.
design implication: a dark grey surface (oklch l ≈ 0.18 to 0.20, about #121212 to #16181a) keeps nearly all the power benefit, avoids smear and leaves room below for elevation. material's #121212 is convention (D), not data.

**1.8 wcag 2's ratio and apca disagree most on dark themes. neither is validated for long-form reading comfort.** grade D for apca thresholds. grade D/C for wcag's 4.5:1.
numbers, from my own computation in §2: night ink-3 #a19e98 on #141619 scores 6.78:1, an easy aa pass under wcag 2. apca gives it only lc −49. evening ink scores 10.3:1 but lc −67. wcag 2's (l1+0.05)/(l2+0.05) is symmetric and overrates light-on-dark pairs. apca is polarity-aware and spatially tied to size and weight. apca lc targets (myndex "apca in a nutshell"): lc 90 preferred for body text, lc 75 the minimum for body columns, lc 60 for other readable content text, lc 45 for large or bold text, lc 30 the floor for incidental text, lc 15 the floor for non-text dividers. status: apca was pulled from the wcag 3 working draft in july 2023. as of the april 2026 editor's draft, "the contrast algorithm used in wcag 3 is yet to be determined" (roselli 2026, quoting the w3c draft). apca's author says independent validation exists [unverified].
design implication: compute both. treat wcag 2 aa as a legal floor and apca lc as the better predictor for dark themes. use body ≥ lc 75 (aim for 90 in light), secondary ≥ lc 60, metadata ≥ lc 45 at its larger or bolder size, rules ≥ lc 15 or an oklab Δe that makes them visible.

**1.9 light-on-dark looks bolder (irradiation), so lighten weight or grade.** grade C/D.
evidence: the helmholtz irradiation illusion is old and well described. bright figures on dark ground look larger. the specific claim that a grade axis of about −25 to −50 or one weight step down restores parity in dark mode is practitioner convention (material, apple). i found no reading study.
design implication: if the body font has a grade axis, drop it slightly in night and evening themes. if not, consider a weight step only where it exists cleanly. don't over-engineer this.

**1.10 cream, sepia and off-white paper: convention, not performance.** grade D (C for the one relevant study).
evidence: i found no controlled study showing that off-white or sepia beats white for reading speed or comfort on emissive displays. hall and hanna 2004 varied web text and background colours. preferences and aesthetics varied more than readability, and higher-contrast pairs read better [abstract not read, existence verified]. legge's contrast tolerance means a mild tint costs nothing measurable.
design implication: a faint warm off-white (oklch l 0.975, c 0.01) is a free aesthetic choice. it trims peak luminance by about 7 percent and gives paper-like warmth. do not claim it reduces strain.

**1.11 dark-on-light and myopia.** grade C. do not design around it.
numbers: aleman, wang and schaeffel 2018 (scientific reports): one hour of reading black-on-white thinned the choroid by about 16 µm, and white-on-black thickened it by about 10 µm. subjects were young and the sample small [n not verified]. choroidal thinning is a short-term proxy associated with myopigenesis. it is not myopia. wagner, settele and strasser 2025 (iovs, n = 42, erg) found more complex on/off adaptation than the simple story predicts. no trial links display polarity to refractive outcomes.
design implication: this is a plausible mechanism with no outcome data. it is relevant to children, not to an adult neuroscientist. it is a footnote, not a reason to default to dark.

**1.12 tinted overlays and irlen syndrome.** grade X (negative).
numbers: griffiths et al. 2016 (systematic review, 51 items, 54 datasets): most studies carried high or uncertain risk of bias. the lower-bias studies gave less support. effects were small and similar to placebo.
design implication: no overlay feature on evidential grounds. a user-chosen paper tint is fine as preference.

## 2. palette proposal with computed contrast

method: colours are specified in oklch, converted to srgb hex (gamut-checked; the script refuses out-of-gamut values), then scored with the wcag 2 ratio and apca-w3 0.0.98g-4g lc. the apca implementation reproduces the reference values (black on white 106.04, white on black −107.88, #888 on white 63.06), and those asserts run in the script. negative lc means light text on a dark ground. fills are opaque colours meant to sit behind text. if the app renders highlights as translucent overlays, use these hexes as the target composite colour. the script and its raw output were scratch and are not kept; the method above is enough to recompute them.

apca clips anything under lc 10 to zero. fill-versus-paper visibility is therefore reported as oklab Δe, not lc.

### reasoning, one line per token

paper theme (default, daylight; §1.2, §1.10)
- paper oklch(0.975 0.010 85): a faint warm off-white. it costs nothing on the contrast plateau and trims peak luminance about 7 percent. the warmth is convention.
- ink oklch(0.235 0.012 70): near-black, lc 98.5. that is above the lc 90 "preferred body" target without the 106 ceiling of pure black. the claim that pure black is harmful is unsupported (§3), so this choice is aesthetic.
- ink-2 (l 0.43): secondary prose, captions and annotation text. lc 83 keeps it fully body-readable.
- ink-3 (l 0.56): metadata, timestamps and page numbers. lc 67, so it can be read at small sizes. wcag gives 4.31:1, just under aa 4.5. move to l 0.54 if strict aa for small text is required.
- rule (l 0.87): hairlines. lc 17, just above apca's lc 15 non-text floor.
- link oklch(0.44 0.12 255): blue at body-like contrast (lc 82). the link-to-ink ratio is only 2.13:1, so links MUST also carry an underline or similar non-colour cue. a colour-only link needs 3:1 against the surrounding text [w3c technique g183, recalled, not refetched].
- selection (l 0.88, blue): distinct from all highlight hues. ink stays at lc 81 on it.
- highlights yellow / green / blue / pink at l 0.91 to 0.935, c 0.045 to 0.085: low chroma, so ink stays at lc 85 to 91 and ink-2 stays at about lc 70. orange was dropped. it collapsed into yellow under simulated deuteranopia (oklab Δe 0.022).

night theme (dark rooms, oled, low vision; §1.4, §1.7, §1.8)
- paper oklch(0.20 0.006 260): dark grey, slightly cool. it avoids black smear and leaves headroom for raised surfaces, and is about as dark as material's #121212.
- ink oklch(0.90 0.010 85): warm off-white, lc −86. that is above lc 75 body and below white's −108 glare.
- ink-2 (l 0.80): lc −66, readable secondary.
- ink-3 (l 0.70): lc −49. wcag scores it 6.8:1, but apca says use it only for larger or bolder metadata. raise it to l 0.74 if it must be small.
- rule (l 0.32): oklab Δe ≈ 0.12 from paper. apca clips it to 0, so verify visually.
- link oklch(0.82 0.08 245): light blue, lc −70. the link-to-ink ratio is only 1.29:1, so an underline is mandatory.
- selection and highlights at l 0.33 to 0.36, c 0.055 to 0.06: dark muted fills. ink stays at lc −78 to −81. bright pastel fills in dark mode would flip polarity locally and break ink contrast.

evening theme (optional, bedtime; §1.3)
- paper oklch(0.165 0.008 55): warm near-black, mean luminance about half of night's paper.
- ink oklch(0.80 0.055 72): amber-cream. y = 0.51 versus 0.73 for night ink, with less blue primary. lc −67, BELOW the lc 75 body target. that is the deliberate price of dimness. at reader sizes legge's tolerance curve says speed is barely affected, and apca's model assumes a typical adaptation state, which a dark-adapted bedtime reader is not [my inference, untested].
- ink-2 (l 0.70): lc −49. use it for large secondary text only.
- ink-3 (l 0.61): lc −36. this is below the readable-text floor for small sizes, so in this theme collapse metadata onto ink-2.
- link (l 0.78, terracotta): lc −62. the link-to-ink ratio is 1.10:1, so an underline is mandatory.
- highlights yellow / green / rose plus an umber selection: only three highlights, because warm hues crowd each other. ink stays at about lc −62. deuteranopia collapses green and rose (Δe 0.010). colour cannot carry category in this theme.

### computed tables


#### paper

| token | oklch | hex |
|---|---|---|
| paper | oklch(0.975 0.010 85) | `#faf6ef` |
| ink | oklch(0.235 0.012 70) | `#221d18` |
| ink-2 | oklch(0.430 0.012 70) | `#544f49` |
| ink-3 | oklch(0.560 0.010 70) | `#78746e` |
| rule | oklch(0.870 0.010 80) | `#d8d4cd` |
| link | oklch(0.440 0.120 255) | `#1c5293` |
| selection | oklch(0.880 0.055 245) | `#badcfa` |
| hl-yellow | oklch(0.935 0.085 98) | `#f8eba9` |
| hl-green | oklch(0.920 0.060 150) | `#c9f1d0` |
| hl-blue | oklch(0.910 0.045 235) | `#c5e7fb` |
| hl-pink | oklch(0.910 0.050 355) | `#fed4e3` |

| pair | wcag | apca Lc |
|---|---|---|
| ink on paper | 15.51 | 98.5 |
| ink-2 on paper | 7.52 | 82.9 |
| ink-3 on paper | 4.31 | 67.1 |
| rule on paper | 1.37 | 17.4 |
| link on paper | 7.28 | 81.7 |
| ink on selection | 11.70 | 80.8 |
| ink-2 on selection | 5.67 | 65.2 |
| link on selection | 5.49 | 63.9 |
| ink on hl-yellow | 13.88 | 91.2 |
| ink-2 on hl-yellow | 6.73 | 75.6 |
| link on hl-yellow | 6.52 | 74.4 |
| ink on hl-green | 13.51 | 89.5 |
| ink-2 on hl-green | 6.55 | 73.9 |
| link on hl-green | 6.34 | 72.6 |
| ink on hl-blue | 12.89 | 86.5 |
| ink-2 on hl-blue | 6.25 | 71.0 |
| link on hl-blue | 6.05 | 69.7 |
| ink on hl-pink | 12.52 | 84.8 |
| ink-2 on hl-pink | 6.07 | 69.2 |
| link on hl-pink | 5.88 | 68.0 |

#### night

| token | oklch | hex |
|---|---|---|
| paper | oklch(0.200 0.006 260) | `#141619` |
| ink | oklch(0.900 0.010 85) | `#e1ded7` |
| ink-2 | oklch(0.800 0.010 85) | `#c1bdb7` |
| ink-3 | oklch(0.700 0.010 85) | `#a19e98` |
| rule | oklch(0.320 0.008 260) | `#303337` |
| link | oklch(0.820 0.080 245) | `#98caf5` |
| selection | oklch(0.360 0.060 250) | `#233f5b` |
| hl-yellow | oklch(0.340 0.060 95) | `#42370d` |
| hl-green | oklch(0.330 0.055 155) | `#1b3e29` |
| hl-blue | oklch(0.330 0.055 245) | `#1b3850` |
| hl-pink | oklch(0.330 0.055 350) | `#4a2939` |

| pair | wcag | apca Lc |
|---|---|---|
| ink on paper | 13.49 | -85.8 |
| ink-2 on paper | 9.69 | -66.2 |
| ink-3 on paper | 6.78 | -49.0 |
| rule on paper | 1.43 | 0.0 |
| link on paper | 10.45 | -70.4 |
| ink on selection | 8.08 | -77.8 |
| ink-2 on selection | 5.81 | -58.2 |
| link on selection | 6.26 | -62.4 |
| ink on hl-yellow | 8.76 | -79.4 |
| ink-2 on hl-yellow | 6.30 | -59.8 |
| link on hl-yellow | 6.78 | -64.0 |
| ink on hl-green | 8.84 | -79.5 |
| ink-2 on hl-green | 6.35 | -60.0 |
| link on hl-green | 6.85 | -64.1 |
| ink on hl-blue | 9.05 | -80.0 |
| ink-2 on hl-blue | 6.50 | -60.4 |
| link on hl-blue | 7.00 | -64.6 |
| ink on hl-pink | 9.37 | -80.7 |
| ink-2 on hl-pink | 6.74 | -61.1 |
| link on hl-pink | 7.26 | -65.2 |

#### evening

| token | oklch | hex |
|---|---|---|
| paper | oklch(0.165 0.008 55) | `#110d0b` |
| ink | oklch(0.800 0.055 72) | `#d4b997` |
| ink-2 | oklch(0.700 0.045 70) | `#b19a81` |
| ink-3 | oklch(0.610 0.035 68) | `#92806d` |
| rule | oklch(0.270 0.012 55) | `#2b2521` |
| link | oklch(0.780 0.085 45) | `#e6a68a` |
| selection | oklch(0.320 0.050 50) | `#472b1b` |
| hl-yellow | oklch(0.300 0.050 90) | `#382c0c` |
| hl-green | oklch(0.290 0.045 140) | `#1f311b` |
| hl-rose | oklch(0.290 0.050 15) | `#412023` |

| pair | wcag | apca Lc |
|---|---|---|
| ink on paper | 10.30 | -66.6 |
| ink-2 on paper | 7.19 | -49.4 |
| ink-3 on paper | 5.09 | -35.9 |
| rule on paper | 1.28 | 0.0 |
| link on paper | 9.38 | -61.9 |
| ink on selection | 6.87 | -61.3 |
| ink-2 on selection | 4.79 | -44.0 |
| link on selection | 6.25 | -56.6 |
| ink on hl-yellow | 7.29 | -62.4 |
| ink-2 on hl-yellow | 5.09 | -45.1 |
| link on hl-yellow | 6.64 | -57.6 |
| ink on hl-green | 7.39 | -62.6 |
| ink-2 on hl-green | 5.16 | -45.3 |
| link on hl-green | 6.73 | -57.8 |
| ink on hl-rose | 7.68 | -63.0 |
| ink-2 on hl-rose | 5.36 | -45.7 |
| link on hl-rose | 7.00 | -58.3 |


### whole-page luminance

relative luminance y of each surface: paper 0.925, night 0.0079, evening 0.0043. if ink covers about 10 percent of the area [assumption], mean page luminance is about 0.85 for paper, 0.08 for night and 0.055 for evening. the dark themes cut emitted light by roughly 90 percent at a fixed backlight. that is the circadian-relevant effect. the warm hue of the evening theme adds a further, smaller, unquantified reduction in melanopic content.

### colour-vision check (machado et al. 2009 matrices, severity 1.0, min pairwise oklab Δe between fills)

| theme | normal | protan | deutan | tritan |
|---|---|---|---|---|
| paper (4 fills) | 0.069 | 0.038 | 0.029 | 0.021 |
| night (4 fills) | 0.060 | 0.037 | 0.025 | 0.016 |
| evening (3 fills) | 0.043 | 0.020 | 0.010 | 0.035 |

pale or dark low-chroma fills cannot be both text-safe and strongly cvd-separable. i tried staggering lightness, and it did not raise the minimum. i treat an oklab Δe of about 0.02 as near the just-noticeable difference [rule of thumb, not a sourced threshold]. so the paper and night sets are marginal-ok for anomalous trichromats, and the evening set is not. add a redundant cue, such as a label in the margin, an underline style or an icon, wherever a highlight's category matters.

## 3. debunked or overhyped

- **"dark mode is easier on the eyes" (general).** X for normal vision in lit rooms (§1.2). the evidence favours positive polarity for legibility. physiological strain did not differ in buchner and baumgartner 2007. dark mode is defensible in dark rooms, for scatter-type low vision and as a preference.
- **"pure black on pure white causes eye strain or halation."** D. i found no controlled study. legge's data show no cost at high contrast. the halation and astigmatism claim comes from advocacy blogs, and its "50 percent of people have astigmatism" figure is unsourced. near-black and off-white are fine choices on taste grounds. do not justify them as therapy.
- **"pure white on pure black is unreadable for astigmatism."** D/X. it is plausible optically, since blur from bright strokes spreads onto a dark field. a targeted search found no reading study comparing polarity by astigmatism.
- **blue-light filtering lenses and night shift for eye strain or sleep.** X/negative: cochrane 2023 found no visual-fatigue benefit and very-low-certainty sleep evidence. night shift gave null sleep outcomes (duraccio 2021, n = 167) and no melatonin benefit without dimming (nagare 2019).
- **"dark mode saves lots of battery."** overhyped. the saving is 3 to 9 percent at typical indoor brightness (dash and hu 2021).
- **irlen and coloured overlays.** X (griffiths et al. 2016).
- **"this highlight colour boosts memory."** D. no evidence on hue. the highlighting act itself has small effects (g ≈ 0.36 for memory).
- **20-20-20 as a cure.** overhyped. symptoms improved in one small uncontrolled study, signs did not change, and the effect vanished within a week.
- **dark text causes myopia.** overhyped from one choroid-thickness study. there is a mechanism but no outcome data.

## 4. where evidence is thin

- **long-duration comfort.** almost every polarity study uses proofreading or glance tasks of minutes to an hour. no rct compares multi-hour reading comfort across palettes on modern high-ppi oled or lcd.
- **apca validation.** the thresholds are one practitioner's model plus claimed but unverified validation. the w3c has no chosen algorithm as of 2026. no peer-reviewed study maps lc to reading speed for long-form text.
- **ambient-to-screen luminance matching.** the ergonomic folklore is a ratio of about 1:3 to 1:10 between task and surround. i found no primary study for screen reading specifically [not searched to exhaustion]. mobile os auto-brightness owns this, and the app cannot.
- **warm themes at equal luminance.** schöllhorn shows melanopic effects at matched luminance, but via metamers an app cannot produce. what a warm palette does for melatonin at phone luminance is unquantified.
- **irradiation compensation.** there is no reading-performance data for grade or weight reduction in dark mode.
- **highlight-fill cvd separability.** my Δe thresholds are heuristics, not psychophysics.
- **effect sizes for polarity.** i verified direction, conditions and moderators from abstracts, but not the magnitudes. pull the full texts (piepenbrock 2013, 2014a, 2014b) if numbers will appear in user-facing text.
- **low-vision polarity.** legge 1985's abstract does not state the polarity direction. the "cloudy media favours white-on-black" rule is the field's received view, and i did not confirm it from the primary text.

## 5. sources

verified = an index record or publisher page was fetched and matches the bibliographic claim and the abstract-level finding cited. unverified = not fetched or not confirmed.

1. legge ge, rubin gs, luebker a. psychophysics of reading v: the role of contrast in normal vision. vision res 1987;27:1165–77. https://doi.org/10.1016/0042-6989(87)90028-9 [verified, abstract]
2. legge ge, rubin gs, pelli dg, schleske mm. psychophysics of reading ii: low vision. vision res 1985. https://doi.org/10.1016/0042-6989(85)90118-x [verified, abstract; polarity direction unverified]
3. legge ge, parish dh, luebker a, wurm lh. psychophysics of reading xi: comparing color contrast and luminance contrast. josa a 1990. https://doi.org/10.1364/josaa.7.002002 [verified, abstract]
4. legge ge, ahn sj, klitz ts, luebker a. psychophysics of reading xvi: the visual span in normal and low vision. vision res 1997. https://doi.org/10.1016/s0042-6989(97)00017-5 [verified, abstract]
5. buchner a, baumgartner n. text–background polarity affects performance irrespective of ambient illumination and colour contrast. ergonomics 2007. https://doi.org/10.1080/00140130701306413 [verified, abstract]
6. piepenbrock c, mayr s, mund i, buchner a. positive display polarity is advantageous for both younger and older adults. ergonomics 2013. https://doi.org/10.1080/00140139.2013.790485 [verified, abstract]
7. piepenbrock c, mayr s, buchner a. positive display polarity is particularly advantageous for small character sizes. hum factors 2014. https://doi.org/10.1177/0018720813515509 [verified, abstract]
8. piepenbrock c, mayr s, buchner a. smaller pupil size and better proofreading performance with positive than with negative polarity displays. ergonomics 2014. https://doi.org/10.1080/00140139.2014.948496 [verified, abstract]. note: this is ergonomics, not human factors. the two 2014 papers are often conflated.
9. dobres j, chahine n, reimer b, et al. utilising psychophysical techniques to investigate the effects of age, typeface design, size and display polarity on glance legibility. ergonomics 2016. https://doi.org/10.1080/00140139.2015.1137637 [verified, abstract]
10. dobres j, chahine n, reimer b. effects of ambient illumination, contrast polarity, and letter size on text legibility under glance-like reading. appl ergon 2017. https://doi.org/10.1016/j.apergo.2016.11.001 [verified, title and tldr only]
11. aleman ac, wang m, schaeffel f. reading and myopia: contrast polarity matters. sci rep 2018. https://doi.org/10.1038/s41598-018-28904-x [verified, abstract]
12. wagner s, settele a, strasser t. retinal responses to short- and longer-term predominant on or off stimulation in emmetropes and myopes. iovs 2025. https://doi.org/10.1167/iovs.66.2.66 [verified, abstract]
13. chang am, aeschbach d, duffy jf, czeisler ca. evening use of light-emitting ereaders negatively affects sleep, circadian timing, and next-morning alertness. pnas 2015. https://doi.org/10.1073/pnas.1418490112 [verified, abstract; n unverified]
14. schöllhorn i, stefani o, lucas rj, spitschan m, slawik hc, cajochen c. melanopic irradiance defines the impact of evening display light on sleep latency, melatonin and alertness. commun biol 2023. https://doi.org/10.1038/s42003-023-04598-4 [verified, abstract]
15. nagare r, plitnick b, figueiro mg. does the ipad night shift mode reduce melatonin suppression? light res technol 2019. https://doi.org/10.1177/1477153517748189 [verified, abstract]
16. duraccio km, zaugg kk, blackburn rc, jensen cd. does iphone night shift mitigate negative effects of smartphone use on sleep outcomes in emerging adults? sleep health 2021. https://doi.org/10.1016/j.sleh.2021.03.005 [verified, abstract]
17. singh s, keller pr, busija l, et al. blue-light filtering spectacle lenses for visual performance, sleep, and macular health in adults. cochrane database syst rev 2023. https://doi.org/10.1002/14651858.cd013244.pub2 [verified, abstract]
18. patel s, henderson r, bradley l, galloway b, hunter l. effect of visual display unit use on blink rate and tear stability. optom vis sci 1991. https://doi.org/10.1097/00006324-199111000-00010 [verified, abstract]
19. sheppard al, wolffsohn js. digital eye strain: prevalence, measurement and amelioration. bmj open ophthalmol 2018. https://doi.org/10.1136/bmjophth-2018-000146 [verified, abstract]
20. talens-estarelles c, cerviño a, garcía-lázaro s, fogelton a, sheppard a, wolffsohn js. the effects of breaks on digital eye strain, dry eye and binocular vision: testing the 20-20-20 rule. cont lens anterior eye 2023. https://doi.org/10.1016/j.clae.2022.101744 [verified, abstract]
21. griffiths pg, taylor rh, henderson lm, barrett bt. the effect of coloured overlays and lenses on reading: a systematic review of the literature. ophthalmic physiol opt 2016. https://doi.org/10.1111/opo.12316 [verified, abstract]
22. ponce hr, mayer re, méndez ee. effects of learner-generated highlighting and instructor-provided highlighting on learning from text: a meta-analysis. educ psychol rev 2022;34:989–1024. https://doi.org/10.1007/s10648-021-09654-1 [existence verified via crossref; effect sizes from secondary snippets, full text not read]
23. dunlosky j, rawson ka, marsh ej, nathan mj, willingham dt. improving students' learning with effective learning techniques. psychol sci public interest 2013. https://doi.org/10.1177/1529100612453266 [existence verified via crossref; "low utility" rating from memory]
24. hall rh, hanna p. the impact of web page text-background colour combinations on readability, retention, aesthetics and behavioural intention. behav inf technol 2004. https://doi.org/10.1080/01449290410001669932 [existence verified; findings unverified]
25. dash p, hu yc. how much battery does dark mode save? an accurate oled display power profiler for modern smartphones. mobisys 2021. https://doi.org/10.1145/3458864.3467682 ; percentages via https://www.purdue.edu/newsroom/releases/2021/Q3/dark-mode-may-not-save-your-phones-battery-life-as-much-as-you-think,-but-there-are-a-few-silver-linings.html [verified, abstract plus press release]
26. myndex. apca in a nutshell (lc targets). https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell [verified]
27. roselli a. wcag3 contrast as of april 2026. https://adrianroselli.com/2026/04/wcag3-contrast-as-of-april-2026.html [verified; secondary, quotes the w3c editor's draft]
28. material design 2 dark theme (#121212, 87/60/38 percent emphasis). https://m2.material.io/design/color/dark-theme [convention; seen via search snippet only, unverified]
29. machado gm, oliveira mm, fernandes lap. a physiologically-based model for simulation of color vision deficiency. ieee tvcg 2009 [matrices from memory; unverified]
30. hunt rr. the subtlety of distinctiveness: what von restorff really did. psychon bull rev 1995 [unverified]
31. w3c wcag 2 technique g183 (3:1 link-to-text contrast plus a non-colour cue on hover or focus) [unverified, recalled]
