# reading science: what the evidence supports, and what the reader should do about it

compiled 2026-12-09 from four research passes (legibility, colour, learning, shipped readers); the reports are in [reader-research](reader-research/). current values are read from `ecb19f703`. nothing here is built: "the reader should" marks a proposal, not a behaviour.

**grades.** A: meta-analytic or well replicated. B: several consistent studies. C: single, small or indirect. D: convention without data. X: contested or failed replication. a source marked † was read (paper, abstract or author's pdf). an unmarked one was confirmed only from index or publisher metadata. ‡ is a secondary report.

**the caveat that covers everything.** nearly every study here uses passages of 140 to 3,000 words, read once, by students, tested within a week. the owner reads whole books for years, expert in some fields and novice in others. each rule below extrapolates from the first case to the second.

## the argument

1. **legibility is a threshold.** reading speed is flat across a tenfold range of print size and collapses below it. the app's default sits under the floor on a desk. clearing it is the one large typographic gain; past it, typography is worth 0–5% and is a matter of taste and comfort.
2. **comprehension is limited by knowledge.** what a reader already knows, vocabulary included, bounds what a text can give them. no interface changes that directly.
3. **memory is built by retrieval.** recalling beats rereading by about half a standard deviation, more with feedback and spacing. what is kept becomes the knowledge that lifts the next text, so retention is how comprehension compounds.
4. **the two halves differ by an order of magnitude.** a perfect page buys a few percent. a loop from reading to recall buys ten times that. build the page once, well, then spend the effort on the loop.
5. **an agent that answers first makes the reader worse.** used in place of the reader's own work, an llm lowers later unassisted performance. used after an attempt, it helps.

## 1. legibility

three mechanisms generate most of the rules.

- **the eye moves in letters.** a saccade spans 7–9 letters and a fixation lasts 225–250 ms, whatever the print size (rayner 2009†). so measure is counted in characters, and the return sweep is the only eye movement that grows with the line.
- **spacing limits recognition, not size.** letters crowd each other at a distance proportional to eccentricity (pelli & tillman 2008†). once spacing clears the foveal limit, larger print does not widen the span of letters read per fixation.
- **the fluent range.** speed is maximal from an x-height of about 0.2° of visual angle up to 2° (legge & bigelow 2011†). books sit at 0.24°. screens averaged 0.19°, just under the floor. readers of 68 kept pace with young ones only from 0.3° to 1.0° (akutsu et al. 1991†).

a css pixel is about 0.021° on a desk at 65 cm and 0.028° on an android webview at 33 cm, so the phone gets a third more angle per pixel. the android display-size setting moves this by 15–30%; measure on the handset.

| parameter | desk | phone | grade | today |
| --- | --- | --- | --- | --- |
| x-height angle | 0.23° (0.20–0.40) | 0.25° (0.21–0.40) | A | 0.17° and 0.23° at the 16px default; 0.15° and 0.20° at 14px |
| body size, x-height ≈ 0.5em | 21–22px | 18px | derived | 16px, range 12–28 |
| measure | 65 characters ≈ 31em | the viewport, 38–45 characters | B/C | `65ch` including 32px of padding, about 66–73 characters |
| line height | 1.5 (1.4–1.65) | 1.5 (1.4–1.6) | B/C | 1.5, range 1.2–2.2 |
| line height, hangul | 1.7 | 1.7 | D | none |
| paragraphs | indent 1–1.5em, or a gap of 0.6–1em; never both | the same | D | a full blank line, always |
| alignment | ragged right | ragged right | C | ragged right |
| hyphenation | off when ragged | optional | D | on at a viewport ≤600px, english only |
| letter and word spacing | the font's | the font's | B | the room's tracking leaks in (.008em in press) |
| weight | 400, never under 350 | 400–500 | C | whatever the system face has |
| face | moderate stroke contrast, open apertures, x-height ≥0.48em, optical sizes | the same | C | whichever serif the platform ships |

**what the table rests on.**

- **size.** 16px with a 0.5em x-height is 0.17° on a desk, under the floor. the 14px profile the owner intends ([recorded 2026-11-17](issues/notes-focus-zoom-on-ios-below-16px.md)) is 0.15° on a desk and 0.20° on the phone. rello et al. 2016† found fixation time and comprehension still improving up to a physically large 18pt, on one study (C); their "24px" does not transfer to modern screens. size by x-height: newsreader (0.43em) needs 15% more than literata (0.51em).
- **measure.** on screen, speed is flat or rising to about 100 characters; comprehension was better at 55 than 100 in one study, and readers prefer moderate lines (dyson 2004†). "66 characters is optimal" is print lore (D). `ch` is the width of a zero, wider than the average letter, so `65ch` is not 65 characters. set the measure in em.
- **leading.** below about 1.2 hurts; above 1.4 there is a plateau (chung 2004†; rello 2016†).
- **spacing.** extra letter spacing does not help typical adults; in passages it shortened fixations and added more of them (perea et al. 2016†). the dyslexia benefit replicates for accuracy only (galliussi et al. 2020†).
- **serif or sans.** no effect on reading speed (arditi & cho 2005†). a taste call.
- **justification.** without hyphenation it slows reading (trollip & sales 1986†; veytsman & akhmadeeva 2017†). with it, unstudied on screens.
- **personal fonts.** in wallace et al. 2022† (n=352) font was not significant across the population, and a reader's preferred font was their fastest exactly at chance. the "35% faster in your best font" is the spread of five noisy means; do not build a font recommender on it (X).

**verse (D).** keep the poet's lines. never justify or hyphenate. a turned-over line hangs 2em. the measure is the poem's longest line. on a phone, shrink the type a little before accepting more than one turnover.

**hangul (D).** `word-break: keep-all` for prose, no hyphenation, line height 1.6–1.8 because syllable blocks fill the em box (klreq†). name a latin face first in the stack and a hangul face second.

## 2. colour and light

**contrast is a budget, not a maximum.** reading speed saturates early: at letters of 1° a tenfold cut in contrast slowed reading by less than half, and polarity barely mattered (legge et al. 1987). body ink needs to sit on the plateau, no higher. small secondary text is the one place contrast still buys speed. grade A/B.

**dark on light wins by a little in a lit room.** proofreading and small-print legibility are better with dark text on a light ground, in young and old readers, and the edge grows as characters shrink (buchner & baumgartner 2007; piepenbrock et al. 2013, 2014). the likely cause is a smaller pupil on a brighter screen. strain measures did not differ. grade B. so light is the default by day. dark is a choice for dark rooms and an aid for some low vision, not a performance setting.

**in the evening, dose beats hue.** an emitting reader before bed delays sleep against a printed book (chang et al. 2015), and the effect scales with melanopic dose (schöllhorn et al. 2023). a warm shift without dimming changed neither melatonin (nagare et al. 2019) nor sleep (duraccio et al. 2021, n = 167). blue-filtering lenses show nothing (cochrane, singh et al. 2023). a dark page cuts emitted light by about 90% at a fixed backlight. that is the honest claim. turning the brightness down matters more.

**two contrast measures, neither validated for long reading.** the wcag 2 ratio is symmetric and overrates light on dark: a night grey can pass at 6.8:1 and score apca Lc −49. apca is polarity-aware, was pulled from the wcag 3 draft in 2023, and its thresholds are one practitioner's (D). compute both. targets: body Lc 75 or more (90 by day), secondary 60, anything fainter only at large or bold sizes.

**no evidence either way** that pure black or white harms, that astigmatism makes light-on-dark unreadable, that cream or sepia beats white, or that any highlight hue aids memory. tinted overlays failed review (griffiths et al. 2016, X). eye strain comes from blinking a fifth as often and from focusing close (patel et al. 1991; sheppard & wolffsohn 2018), which no palette fixes. light strokes on dark look bolder, so the face should run slightly lighter at night (C/D).

| token | by day | by night | today, day and night |
| --- | --- | --- | --- |
| paper | `#faf6ef` | `#171613` | `#faf8f3`, `#15140f` |
| ink | `#221d18`, Lc 98 | `#e1ded7`, Lc −86 | Lc 100, Lc −91 |
| second ink | `#544f49`, Lc 83 | `#c1bdb7`, Lc −66 | Lc 88, Lc −65 |
| third ink | `#706b64`, Lc 71 | `#aeaaa2`, Lc −56 | Lc 68, Lc −35 |
| rule | `#d8d4cd` | `#35322e` | |
| yellow mark | `#f8eba9`; ink on it Lc 91 | `#42370d`; ink on it Lc −79 | 1.07:1 against the paper; cuts ink to 4.5:1 |
| green mark | `#c9f1d0`; Lc 90 | `#1b3e29`; Lc −80 | |

the paper and the first two inks are already where the evidence puts them. the defects are the third ink at night, the marks, and links told from text by hue alone (2.9:1 by day, 1.9:1 by night, underlined at 1.4:1). a link is ink with an underline, as [the leaf](issues/writing-panes-have-no-leaf.md) already rules for the writing panes. marks are opaque targets set in oklch at one lightness per theme, so ink keeps Lc 85 by day and 78 by night on any of them. under simulated deuteranopia the fills come within Δe 0.03 of each other, so colour never carries a category alone.

## 3. comprehension

**the model.** reading builds three things: the surface code (exact words, soon lost), the textbase (what the text states) and the situation model (the textbase fused with what the reader knows) (kintsch 1988). understanding and durable memory live in the third. the surface matters only when the goal is verbatim, as in verse.

**knowledge sets the ceiling.** readers with topic knowledge and weak reading skill outdo skilled readers without it (recht & leslie 1988; small, and consistent with a larger literature, B). low-knowledge readers gain from explicit, cohesive text; high-knowledge readers learn more from text that leaves gaps to bridge (mcnamara et al. 1996; kalyuga et al. 2003). so a scaffold that helps in korean can hurt in neuroscience. scaffolds should be per work and easy to switch off.

**screens.** paper wins by g = −0.21 overall, −0.09 when reading is self-paced, about −0.11 on handhelds, and not at all for narrative (delgado et al. 2018†; salmerón et al. 2024†). the larger damage is to calibration: on screens readers are more overconfident and regulate study time worse (ackerman & goldsmith 2011). one study found print better for the order of events in a long story (mangen et al. 2019†, C).

what plausibly closes the gap is inferred from those moderators, not tested (C): a passage has a stable place; the position in the book is always visible; nothing times the reader; and a task that demands depth, which did remove the deficit when tested (lauterman & ackerman 2014).

**listening.** listening and reading are equivalent overall (g = 0.07); self-paced reading wins on inference (g ≈ 0.36) (clinton-lisell 2022). reading while listening adds little when the reader sets the pace (clinton-lisell 2023†). playback to 2× costs little (murphy et al. 2022, B−). a synced transcript has no tested comprehension benefit. its value is that audio becomes citable, markable and reviewable.

**attention.** mind-wandering correlates with comprehension at r = −0.21 (bonifacci et al. 2023†). detecting it needs eye tracking and works badly. questions between segments reduce it without detecting anything (§4).

## 4. retention

ranked by effect, generality and the reader's effort.

| # | practice | grade | effect | the reader should | and should refuse |
| --- | --- | --- | --- | --- | --- |
| 1 | retrieval with feedback | A | g = 0.50 over restudy (k = 159); prose 0.58; with feedback 0.73, without 0.39 (rowland 2014†) | end a study sitting by asking for the argument, then show the source passages; make cards ask for production | showing an answer before an attempt; multiple choice by default; counting "seen" as "reviewed" |
| 2 | spacing and relearning to criterion | A, B | the best gap is 5–10% of a one-year horizon (cepeda et al. 2008); after 3–4 spaced sessions over 60% recalled against under 20% for self-study, 24 days after the exam (dunlosky et al. 2023†) | schedule ([cards](cards.md) ship fsrs-6); bring a failed card back in the sitting until it is recalled once | a cram mode; a queue that cannot survive a busy week |
| 3 | prequestions | A, narrow | g = 0.54 on the questioned points and 0.04 on the rest (st. hilaire et al. 2024†); llm-written ones work as well as human ones (pan et al. 2025†) | offer three to five before a chapter, aimed at what the reader wants to keep | calling them a general aid; showing them before narrative |
| 4 | questions between segments | B | mind-wandering 19% against 41%; final test 90% against 68% (szpunar et al. 2013†; n = 32 and 48) | one or two at chapter or speaker boundaries in transcripts and long exposition | interrupting a scene or a poem; a quiz per page |
| 5 | self-explanation | A | g = 0.55 (bisra et al. 2018) | "explain this in your own words", then check it against the text with citations | the agent explaining first |
| 6 | delayed keywords before self-judgment | B | sharper judgments of understanding, then better restudy choices and scores (thiede et al. 2003) | on resuming, ask for five keywords or one line on the last sitting before showing the text | an "i understood" checkbox; percent read as a proxy for understanding |
| 7 | the reader's own notes | B | at three days, notes beat llm-only on retention and comprehension, with or without an llm beside them (kreijkes et al. 2025†, n = 405) | make a margin note in the reader's words cheap, and promotable to a card | a summary offered in place of the note |
| 8 | highlighting | A, small | d ≈ 0.36 on memory, 0.20 on comprehension and not significant (ponce et al. 2022) | treat a highlight as an index entry and ask whether it should become a question | highlight counts as progress |
| 9 | interleaved review | A | g = 0.42; for vocabulary −0.39 (brunmair & richter 2019) | mix cards across books; set confusable things side by side | interleaving words; chopping a book into alternating pieces |
| 10 | rereading | low | beaten by all of the above (dunlosky et al. 2013) | make returning to a passage easy | counting it as review |

**every one of these is for a text the reader chose to study.** in a novel read for pleasure each is an interruption, and the evidence for gating or quizzing leisure reading is nil. study is a property the reader sets on a work, off by default. the owner deferred every study feature on 2026-12-09, unconvinced; [the record](issues/study-loop-is-deferred.md) says what would reopen it.

**habit.** effort rises near a bounded goal (kivetz et al. 2006, B in shops, C for study): show "two cards left", never an endless queue. a visibly broken streak lowers engagement; if streaks are shown they must be repairable (silverman & barasch 2023). nothing solid on time of day or session length.

## 5. the agent

| study | finding |
| --- | --- |
| bastani et al. 2025, pnas, about 1,000 students | free gpt-4 access raised practice scores and cut later unassisted exam scores by 17%; a tutor that gave hints, not answers, removed most of the harm |
| lehmann et al. 2024, two preregistered experiments | substituting the llm's work for one's own reduced understanding; complementing it improved understanding |
| kreijkes et al. 2025†, n = 405 | llm-only reading lost to note-taking; students preferred the llm anyway |
| kestin et al. 2025, n = 194 | a tutor engineered to withhold answers roughly doubled gains over an active-learning class |
| pan et al. 2025† | llm prequestions work as well as human ones |

the pattern is B; each study alone is C. **the rule:** the agent questions and checks before it explains. the reader attempts; the agent grades against the text and shows the passages it relied on, so the grade can be contested. explanation is on request, after the attempt. in study mode "summarize this chapter" is not the default affordance.

## 6. math academy for reading

math academy's loop is a prerequisite graph, a diagnostic, mastery gating, spaced and interleaved review, and credit to component skills when an advanced one is practised. the owner's notes on it were not reachable when this was written; the mapping below is from its public account†.

| mechanism | verdict for reading |
| --- | --- |
| spaced repetition, target retention, interleaved review | transfers whole. shipped as cards. |
| diagnostic and knowledge frontier | transfers to second-language vocabulary: estimate known lemmas, compute a text's coverage. no frontier exists for interpretation. |
| automaticity | transfers to hangul decoding, frequent vocabulary and verse. speed is not the goal of interpretation. |
| prerequisite graph | a map, not a curriculum. the humanities are cyclic and contested; "read x before y" holds for technical works only. |
| mastery gating | breaks. it kills chosen reading, and early mastery of a simplified schema in an ill-structured field produces misconceptions (spiro et al. 1988). gate only what the reader marked for study. |
| implicit repetition | breaks. meeting an idea again is exposure, not recall; crediting it overstates retention. use the re-encounter as a cue: "you have a card on this." the exception is second-language lemmas, where encounters in context are partial practice (r = .34, uchihara et al. 2019). |
| minimal effective dose | open. the unit worth keeping is an argument, which atomizing destroys and which a compound card grades badly. |

**what replaces mastery where there is no answer key.**

1. **comparison.** two cases side by side beat the same cases in sequence, d = 0.50 over 57 experiments (alfieri et al. 2013). two translations, two arguments, two poems: ask what differs and why. this is the humanities' interleaving and the strongest affordance specific to them.
2. **criss-crossing.** return to one passage under different questions over time, instead of mastering it once (spiro).
3. **the discipline's moves.** historians differ from able students in sourcing, corroboration and context more than in facts (wineburg 1991). cards can train the move, with facts in support.

**where the analogy fails at the root.** math academy grades cheaply and without dispute. an interpretation is graded expensively and contestably. and it assumes a curriculum to cover, where the owner reads what they choose. the scheduler serves the reading.

## 7. verse and a second language

**verse by heart.** retrieval beats rereading for verbatim text too (B). cues that vanish step by step (the text, then first letters, then nothing) beat adding cues and beat restudy, mostly early on (finley et al. 2011; fiechter & benjamin 2017). first letters alone have no controlled study (D). rhyme, metre and meaning jointly constrain recall (rubin 1995), so cue with the form: the line break, the rhyme word. the reader should offer a ladder per stanza, cards that chain each line to the next, since the joints fail first, and recitation checked word for word.

**korean.** comprehension rises steadily with the share of known words; 98% is a sensible target and there is no sharp threshold (schmitt et al. 2011). poems are dense in rare words, so they are intensive reading; volume needs easier prose. glossed reading taught 45% of target words against 27% unglossed; glosses in the first language beat those in the second, and choosing a meaning from options beat being shown it (yanagisawa et al. 2020†). count by lemma, not surface form. a word met often and still unknown is a card.

## 8. do not build

| idea | why not |
| --- | --- |
| speed reading, one-word-at-a-time display | regressions and preview are part of skilled reading; speed readers skim (rayner et al. 2016) |
| bionic reading | no difference over 100 paragraphs (snell 2024†) |
| disfluent "memory" fonts | recall d = −0.01 across 25 articles (xie et al. 2018); sans forgetica failed four experiments (taylor et al. 2020†) |
| dyslexia fonts as a general aid | dyslexie and opendyslexic show no gain once spacing is matched (marinus et al. 2016†; kuster et al. 2018†; wery & diliberto 2017†) |
| a font recommender | §1 |
| words-per-minute, countdowns | time pressure is where screens lose |
| camera attention tracking | live detection f1 ≈ 0.40; not worth the surveillance |
| streaks on highlights or pages | rewards marking, not learning |
| a blue-light or night tint sold as a sleep aid | §2 |
| summaries in place of reading or notes | §5 |
| incremental reading as a system | no controlled evaluation; its useful core is highlight, card, schedule |

fsrs is the right scheduler, but "99.6% better than sm-2" measures prediction of recall, not learning; no trial shows more retention per minute (srs-benchmark†). quantum country shows that embedded prompts get people to start reviewing, with no control group and 29% reaching the one-month level (matuschak†).

## 9. what is not known, and what the app can find out

- nothing tests retention of whole books over months, or whether retrieval practice improves the reading of a poem or narrows it.
- nothing measures typography over a 60-minute sitting. comfort claims for leading and margins are extrapolation.
- no trial compares cards the reader wrote with cards an agent wrote. the generation effect favours the reader's; the cost favours the agent's.
- the interface fixes for screens in §3 are untested as interventions.

the app can answer the third for its one reader. cards already record provenance and every review. lapse rate and stability by author, at equal age, is a within-subject comparison the literature lacks. it cannot do the same for fonts: order effects within a session (39 wpm in wallace 2022) exceed any font effect it could detect.

## sources

legibility
- akutsu, legge, ross & schuebel 1991, j. gerontology 46 † https://pubmed.ncbi.nlm.nih.gov/1940088/
- arditi & cho 2005, vision research 45 † https://pubmed.ncbi.nlm.nih.gov/16099015/
- bababekova et al. 2011, optometry and vision science 88 † https://pubmed.ncbi.nlm.nih.gov/21499163/
- chung 2004, optometry and vision science 81 † https://pubmed.ncbi.nlm.nih.gov/15252352/
- dyson 2004, behaviour & information technology 23(6) † (the review used for dyson & kipping 1998, dyson & haselgrove 2001, bernard et al. 2002)
- galliussi et al. 2020, annals of dyslexia 70 † https://pmc.ncbi.nlm.nih.gov/articles/PMC7188700
- kuster et al. 2018, annals of dyslexia 68 † https://pubmed.ncbi.nlm.nih.gov/29204931/
- legge & bigelow 2011, journal of vision 11(5) † https://pmc.ncbi.nlm.nih.gov/articles/PMC3428264
- marinus et al. 2016, dyslexia 22 † https://pubmed.ncbi.nlm.nih.gov/27194598/
- pelli & tillman 2008, nature neuroscience 11 † https://pubmed.ncbi.nlm.nih.gov/18828191/
- perea, giner, marcet & gomez 2016, spanish j. psychology 19 †
- rayner 2009, qjep 62(8) † https://doi.org/10.1080/17470210902816461
- rello, pielot & marcos 2016, chi '16 † (via the authors' slides) https://doi.org/10.1145/2858036.2858204
- snell 2024, acta psychologica 247 † https://pubmed.ncbi.nlm.nih.gov/38723450/
- taylor et al. 2020, memory 28 † https://pubmed.ncbi.nlm.nih.gov/32364830/
- trollip & sales 1986, human factors 28 †
- veytsman & akhmadeeva 2017, tugboat 38(2) † https://tug.org/TUGboat/tb38-2/tb119veytsman-justify.pdf
- wallace et al. 2022, acm tochi 29(4) † https://jeffhuang.com/papers/Readability_TOCHI22.pdf
- wery & diliberto 2017, annals of dyslexia 67 † https://pubmed.ncbi.nlm.nih.gov/26993270/
- w3c, requirements for hangul text layout (klreq) † https://www.w3.org/TR/klreq/
- w3c, css values and units 4 (the reference pixel) † https://www.w3.org/TR/css-values-4/

colour and light
- buchner & baumgartner 2007, ergonomics 50 https://doi.org/10.1080/00140130701306413
- chang, aeschbach, duffy & czeisler 2015, pnas 112 https://doi.org/10.1073/pnas.1418490112
- duraccio, zaugg, blackburn & jensen 2021, sleep health 7 https://doi.org/10.1016/j.sleh.2021.03.005
- griffiths, taylor, henderson & barrett 2016, ophthalmic and physiological optics 36 https://doi.org/10.1111/opo.12316
- legge, rubin & luebker 1987, vision research 27 https://doi.org/10.1016/0042-6989(87)90028-9
- myndex, apca in a nutshell † https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell
- nagare, plitnick & figueiro 2019, lighting research & technology 51 https://doi.org/10.1177/1477153517748189
- patel et al. 1991, optometry and vision science 68 https://doi.org/10.1097/00006324-199111000-00010
- piepenbrock, mayr, mund & buchner 2013, ergonomics 56 https://doi.org/10.1080/00140139.2013.790485
- piepenbrock, mayr & buchner 2014, human factors 56 (character size) https://doi.org/10.1177/0018720813515509
- piepenbrock, mayr & buchner 2014, ergonomics 57 (pupil size) https://doi.org/10.1080/00140139.2014.948496
- schöllhorn et al. 2023, communications biology 6 https://doi.org/10.1038/s42003-023-04598-4
- sheppard & wolffsohn 2018, bmj open ophthalmology 3 https://doi.org/10.1136/bmjophth-2018-000146
- singh et al. 2023, cochrane database of systematic reviews https://doi.org/10.1002/14651858.cd013244.pub2

the colour sources were confirmed at abstract level; magnitudes inside the full texts were not read.

comprehension and retention
- ackerman & goldsmith 2011, jep: applied 17(1)
- alfieri, nokes-malach & schunn 2013, educational psychologist 48(2)
- bastani et al. 2025, pnas 122(26) https://papers.ssrn.com/abstract=4895486
- bisra et al. 2018, educational psychology review https://doi.org/10.1007/s10648-018-9434-x
- bonifacci et al. 2023, psychonomic bulletin & review † https://pmc.ncbi.nlm.nih.gov/articles/PMC9971160/
- brunmair & richter 2019, psychological bulletin 145(11) https://pubmed.ncbi.nlm.nih.gov/31556629/
- cepeda et al. 2008, psychological science 19(11) https://pubmed.ncbi.nlm.nih.gov/19076480/
- clinton-lisell 2022, review of educational research, doi 10.3102/00346543211060871
- clinton-lisell 2023, educational research: theory and practice 34(3) † https://files.eric.ed.gov/fulltext/EJ1403866.pdf
- delgado, vargas, ackerman & salmerón 2018, educational research review 25 †
- dunlosky et al. 2013, psychological science in the public interest 14(1)
- dunlosky, wissman, greve, badali & rawson 2023, successive relearning (apa division 2 chapter) †
- fiechter & benjamin 2017, psychonomic bulletin & review https://pmc.ncbi.nlm.nih.gov/articles/PMC5944391
- finley, benjamin, hays, bjork & kornell 2011, journal of memory and language 64
- kalyuga, ayres, chandler & sweller 2003, educational psychologist 38(1)
- kestin et al. 2025, scientific reports 15:17458 https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/
- kintsch 1988, psychological review 95(2)
- kivetz, urminsky & zheng 2006, journal of marketing research 43
- kreijkes et al. 2025, computers & education 105514 †
- lauterman & ackerman 2014, computers in human behavior 35
- lehmann, cornelius & sting 2024, arxiv 2409.09047
- mangen, olivier & velay 2019, frontiers in psychology † https://doi.org/10.3389/fpsyg.2019.00038
- math academy, how our ai works † https://www.mathacademy.com/how-our-ai-works
- matuschak, quantum country working notes † https://notes.andymatuschak.org/zqetsQERteJhyPitmRoaeE
- mcnamara, kintsch, songer & kintsch 1996, cognition and instruction 14(1)
- murphy et al. 2022, applied cognitive psychology 36(1)
- open-spaced-repetition, srs-benchmark † https://github.com/open-spaced-repetition/srs-benchmark
- pan, schweppe, teo, indrajaya & wenzel 2025, jarmac, doi 10.1037/mac0000254 †
- ponce, mayer & méndez 2022, educational psychology review 34(2)
- rayner, schotter, masson, potter & treiman 2016, psychological science in the public interest 17(1)
- recht & leslie 1988, journal of educational psychology 80(1)
- rowland 2014, psychological bulletin 140(6) †
- rubin 1995, memory in oral traditions (oup)
- salmerón, altamura, delgado, karagiorgi & vargas 2024, journal of educational psychology 116(2) †
- schmitt, jiang & grabe 2011, modern language journal 95(1)
- silverman & barasch 2023, journal of consumer research 49(6)
- spiro, coulson, feltovich & anderson 1988, cognitive science society proceedings
- st. hilaire, chan & ahn 2024, psychonomic bulletin & review 31 † https://doi.org/10.3758/s13423-023-02353-8
- szpunar, khan & schacter 2013, pnas 110(16) † https://pmc.ncbi.nlm.nih.gov/articles/PMC3631699
- thiede, anderson & therriault 2003, journal of educational psychology 95(1)
- uchihara, webb & yanagisawa 2019, language learning 69(3)
- wineburg 1991, journal of educational psychology 83(1)
- xie, zhou & liu 2018, educational psychology review https://doi.org/10.1007/s10648-018-9442-x
- yanagisawa, webb & uchihara 2020, studies in second language acquisition †
