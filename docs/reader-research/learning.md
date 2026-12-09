# reading for comprehension and retention: an evidence-ranked account for a reading tool

compiled 2026-12-09. verification marks: **[v]** i fetched the paper, its abstract, or the author's own pdf and it says what i claim. **[v-idx]** the record and the claim appear in publisher or index metadata surfaced by search, but i did not open the full text. **[unverified]** plausible, widely cited, not confirmed by me. grades: **A** meta-analytic or well replicated; **B** several consistent studies; **C** single, small or indirect; **D** practitioner convention, no data; **X** contested or failed replication.

one framing caveat runs through everything below. nearly all of this literature uses passages of 300 to 3,000 words, students, and tests within a week. the owner reads whole books, as an expert in some fields and a novice in others, for years. every transfer from the lab to that use is an extrapolation, and i flag the large ones.

## 1. the pipeline: one-page model

**what comprehension is.** kintsch's construction–integration model (psych. review 1988 [v-idx]) splits reading into two phases. *construction* is promiscuous: each clause activates propositions and associated knowledge in parallel, relevant or not. *integration* is constraint satisfaction: activation settles on the mutually coherent subset and prunes the rest. the output has three levels: a surface code (exact words, which decays fast), a textbase (the propositions the text states), and a *situation model* (the textbase fused with the reader's prior knowledge and goals). deep comprehension and durable retention both live mostly in the situation model. the surface code matters only when the goal is verbatim, as with verse.

two consequences set the ceiling for any tool.

1. **knowledge, not "reading skill", is the binding constraint.** in recht & leslie (1988, n=64, 2×2 [v-idx]), baseball knowledge drove recall and summary far more than reading ability: high-skill, low-knowledge readers did no better than low-skill, low-knowledge readers. the study is small and over-quoted (shanahan's critique), so grade it **B** as part of a consistent literature, not as a single knockout. mcnamara, kintsch, songer & kintsch (1996 [v-idx]) add the *reverse cohesion effect*: low-knowledge readers gain from explicit, cohesive text, while high-knowledge readers gain on situation-model measures from *less* cohesive text, because they must generate the bridging inferences. so a tool that pre-chews every gap helps novices and can hurt experts. this is the same shape as the expertise reversal effect (kalyuga et al. 2003 [v-idx]).
2. **vocabulary coverage gates the textbase.** in l2 reading, comprehension rises roughly linearly with the share of known words (schmitt, jiang & grabe 2011 [v-idx]). no sharp threshold appears; 98% is a sensible target and 95% gives about 60% comprehension [secondary figure, unverified]. the hu & nation (2000) 98% figure for fiction did not fully replicate (kremmel et al. 2023 [v-idx]). so coverage is a gradient, not a gate.

**the ceiling.** a reading tool cannot install knowledge the reader lacks. it can do three things. it can make knowledge *accumulate* (retention compounds: what you keep becomes the prior knowledge that lifts the next text's situation model). it can supply missing knowledge *just in time* (glosses, explanations), at the cost of the generative work that builds memory. and it can improve *monitoring*, the reader's sense of what they actually understood. the long-run payoff is the first. retention is not a side quest to comprehension; it is how comprehension compounds.

**the pipeline:**

| stage | mechanism | lever with the best evidence |
|---|---|---|
| before | goal-directed attention; schema activation; coverage | prequestions on the points you most want to keep (the effect is specific to those points) |
| during | integration through generative processing; monitoring; sustained attention | self-explanation or elaborative "why?" on argument and exposition; interpolated questions at segment boundaries; paginated, self-paced reading |
| end of session | consolidation through retrieval; calibration | free or cued recall with feedback against the source; delayed keywords or gist before judging your own understanding |
| long term | spaced retrieval reconsolidates and re-indexes; sleep | successive relearning: spaced sessions, each run to a recall criterion; a scheduler |
| compounding | retained situation models become prior knowledge | linking new reading to old cards and notes, so re-encounters become retrieval cues |

## 2. verdicts, ranked by expected effect per unit of reader effort

ordering is my judgment: effect size × generality ÷ effort, discounted for distance from the owner's use. each entry: claim · grade · effect · sources · tool should · tool should refuse.

### 2.1 retrieval practice after reading, with feedback
- **claim:** trying to recall what you read beats rereading it. recall-type tests beat recognition, and feedback roughly doubles the gain.
- **grade:** A.
- **effect:** rowland 2014: g = 0.50 [0.42, 0.58], k = 159 vs restudy; prose 0.58; feedback 0.73 vs none 0.39; retention interval ≥1 day 0.69 vs <1 day 0.41; recognition final tests show smaller gains [v]. initial free recall (0.29) scored below cued recall (0.61) in the full set, but rowland flags that cued recall was confounded with feedback. in the high-exposure subset, free recall was 0.81 and cued 0.72 [v]. adesope, trevisan & sundararajan 2017: 272 effect sizes, practice tests beat restudy and all other comparisons, larger when practice and final formats match [v-idx]. the often-quoted overall g ≈ 0.61 is [unverified].
- **tool should:** end each reading session, or each chapter in study mode, with a short recall prompt: "what was the argument?" or "what happened, in order?" then show the cited source passages as feedback. cards should default to production (cued recall, cloze, explain) with the answer and its source passage revealed after the attempt.
- **tool should refuse:** showing the answer before an attempt; multiple choice as the default card type; counting "viewed" as "reviewed".

### 2.2 spacing and successive relearning
- **claim:** spreading the same retrieval across days beats massing it. the best gap grows with the intended retention horizon. relearning to criterion across 3–4 sessions yields large, durable gains.
- **grade:** A for spacing; B for successive relearning in real courses.
- **effect:** cepeda et al. 2006: 839 assessments, 317 experiments [v-idx]. cepeda et al. 2008: the optimal gap falls from about 20–40% of a 1-week retention interval to about 5–10% of a 1-year interval [v-idx]. rawson, dunlosky & sciartelli 2013: exam scores about 10 points higher than baseline; on a definition test 24 days after the exam, >60% recalled vs <20% for self-study (dunlosky et al. 2023 chapter [v]). the eighth-grade study (rawson et al. 2021, n=174) tested 0–3 relearning sessions to a criterion of one correct recall each [v].
- **tool should:** schedule; within a session, re-queue a failed card until it is recalled once; offer a target horizon ("keep for a year") instead of exposing intervals.
- **tool should refuse:** a cram mode that reviews everything due "eventually" right now; unbounded daily queues. the queue must stay small enough to survive a busy week, or the habit dies (see 2.12).

### 2.3 prequestions before reading
- **claim:** guessing answers to questions before reading improves memory for *those* answers. it does not improve memory for the rest of the text.
- **grade:** A (for the specific effect).
- **effect:** st. hilaire, chan & ahn 2024 (preregistered meta-analysis): specific g = 0.54 (k = 97), general g = 0.04 (k = 91) [v]. pan et al. 2025 (four experiments): chatgpt-generated prequestions improved text learning over reading alone and were as effective as human-written ones [v].
- **tool should:** let the agent generate 3–5 prequestions aimed at the passages the reader most wants to keep (the thesis, the turning point, the definitions), shown before a chapter in study mode.
- **tool should refuse:** marketing prequestions as general comprehension aids; prequestions in leisure or narrative mode, where they spoil and narrow attention.

### 2.4 interpolated questions during long texts, lectures and transcripts
- **claim:** brief retrieval between segments reduces mind-wandering and improves learning of the whole.
- **grade:** B. the original studies are small, but the adjunct-question literature agrees and a follow-up review exists.
- **effect:** szpunar, khan & schacter 2013 (n = 32 and 48): mind-wandering probes 19% tested vs 39% restudy vs 41% not tested; cumulative final test 90% vs 76% vs 68%; note-taking 24% vs 9% vs 7% of slides [v]. hamaker 1986 reviews adjunct questions: higher-order questions transfer more generally than factual ones [v-idx]. most classic adjunct studies used short texts [v-idx].
- **tool should:** for podcast and video transcripts and long expository chapters, offer one or two questions at natural segment boundaries (chapter, section, speaker change), skippable and tunable.
- **tool should refuse:** mid-scene interruptions in narrative or verse; per-page quizzes.

### 2.5 self-explanation and elaborative interrogation
- **claim:** prompting readers to explain *why* a claim holds, or how a step follows, improves understanding.
- **grade:** A for self-explanation; B for elaborative interrogation (moderate utility in dunlosky et al.).
- **effect:** bisra et al. 2018: g = 0.55, 69 effect sizes from 64 reports [v-idx]. dunlosky et al. 2013 rate both as moderate utility [v-idx].
- **effort:** high. reserve for texts the reader chose to study.
- **tool should:** offer "explain this in your own words" on a passage or highlight. the agent then checks the explanation against the text, citing the passages it relies on and naming any omission or contradiction.
- **tool should refuse:** having the agent explain first by default. that turns a generative act into receptive reading, which is exactly the substitution that hurt learning in the llm studies (2.9).

### 2.6 calibration: delayed keywords or gist before judging your own understanding
- **claim:** readers are poor judges of their comprehension, worse on screens. writing keywords or a gist *after a delay* sharpens those judgments and the restudy choices that follow.
- **grade:** B.
- **effect:** thiede, anderson & therriault 2003: delayed keyword generation improved metacomprehension accuracy, then regulation and test scores [v-idx]. thiede et al. 2005: the delay between reading and generation is the lag that matters [v-idx]. ackerman & goldsmith 2011: on screen, the deficit appeared only with self-regulated study time, with more overconfidence and erratic time allocation; the authors conclude the difference is "metacognitive", not cognitive [v-idx]. lauterman & ackerman 2014: practice, and in-depth processing tasks, removed screen inferiority, the former only for screen-preferring readers [v-idx].
- **tool should:** at the next session's start, ask for five keywords or a one-line gist of the last session *before* showing anything, then let the reader rate confidence. this is cheap and doubles as retrieval practice.
- **tool should refuse:** self-rated "i understood this" checkboxes with no prior generation; completion percentage as a proxy for understanding.

### 2.7 note-taking and generative summarization, against llm substitutes
- **claim:** writing your own notes or summary helps retention more than consuming an llm's. summarization's value depends on skill.
- **grade:** B for notes vs llm-only (one large preregistered rct plus consistent smaller studies); low utility for summarization (dunlosky).
- **effect:** kreijkes et al. 2025 (computers & education, n = 405, preregistered): at 3 days, note-taking alone and note-taking plus llm both beat llm-only on retention and comprehension; students preferred the llm anyway [v]. kobayashi 2005 meta-analysis (57 studies): note-taking's encoding effect is positive but modest [v-idx; pooled d unverified]. the longhand-beats-laptop claim did not survive direct replication (urry et al. 2021) [v-idx].
- **tool should:** make own-words margin notes frictionless and promotable into cards. let the agent critique a note after it is written.
- **tool should refuse:** auto-summaries offered *instead of* the reader's notes in study mode.

### 2.8 highlighting
- **claim:** learner highlighting helps memory a little and comprehension not reliably. highlighting chosen by someone competent helps both.
- **grade:** A as a moderate-to-low effect (one recent meta-analysis plus dunlosky's low rating).
- **effect:** ponce, mayer & méndez 2022 (36 articles, 85 effect sizes): learner-generated d ≈ 0.36 on memory, 0.20 on comprehension (n.s.); instructor-provided 0.44 on both [v-idx]. dunlosky et al.: low utility [v-idx].
- **tool should:** treat highlights as an index, the raw material for cards and notes, and prompt "make this a question?" on highlight. agent-suggested highlights of key claims *might* help (analogy to instructor highlighting, C), but they offload the selection judgment, which is part of comprehension. offer them only after the reader's own pass.
- **tool should refuse:** highlight counts as progress or streak fuel.

### 2.9 llm assistance: substitution hurts, complements can help
- **grade:** B for the overall pattern; each study alone is C.
- **evidence:**
  - bastani et al., pnas 2025 (~1,000 high-school students, field rct): an unrestricted gpt-4 interface raised practice scores 48% but cut later unassisted exam performance (−17% in the ssrn version). a tutor prompted to give hints, not answers, largely removed the harm. users overestimated their learning [v-idx].
  - lehmann, cornelius & sting (arxiv 2409.09047, two preregistered lab experiments): no net effect. substituting llm solutions for one's own work widened coverage but reduced understanding; using the llm to complement one's work improved understanding. llms widened the gap between low- and high-knowledge students [v-idx].
  - stadler, bannert & sailer 2024: llm search lowered cognitive load and weakened reasoning quality versus web search (small, short task) [v-idx].
  - kestin et al. 2025 (scientific reports, n = 194 crossover, harvard physics): a carefully scaffolded gpt-4 tutor roughly doubled median gains versus an active-learning class [v-idx]. narrow population; the tutor was engineered to withhold answers.
  - pan et al. 2025: ai prequestions work as well as human ones [v].
  - summaries before or instead of reading: small, mixed studies (theses, a 24-person preprint, a 195-person study). no reliable benefit over rereading for delayed retention. **C**.
  - kosmyna et al. "your brain on chatgpt": not peer reviewed, n = 54, essay task, eeg. **C/X**; do not lean on it.
- **design rule this implies:** the agent should be a *questioner and checker* before it is an *explainer*. generation comes first, then the agent's evaluation with citations. explanations on demand are fine once the reader has attempted.
- **tool should refuse:** "summarize this chapter" as the default affordance in study mode. in leisure mode it is the reader's call.

### 2.10 interleaving in review
- **claim:** mixing categories during practice helps when the task is discriminating similar categories. for word learning it is harmful.
- **grade:** A for the overall effect and its moderators; negative for words.
- **effect:** brunmair & richter 2019 (59 studies, 238 effect sizes): overall g = 0.42; words g = −0.39; caution for expository text; larger benefits when categories are similar [v-idx].
- **tool should:** mix cards across books in the review queue, which costs nothing. deliberately juxtapose confusable items (two stoics, two poets' styles). see case comparison in §3.
- **tool should refuse:** interleaving *reading*, such as chopping a book into alternating fragments.

### 2.11 medium: screen versus paper, and what closes the gap
- **claim:** screens cost a small amount of comprehension, concentrated in expository text under time pressure. the larger damage is to calibration.
- **grade:** A for a small effect; its moderators are B.
- **effect:**
  - delgado et al. 2018 (54 comparisons, n = 171,055): g = −0.21 [−0.28, −0.14], identical across between- and within-subject designs. time-constrained −0.26 vs self-paced −0.09. no advantage for purely narrative text. the advantage grew with publication year. scrolling −0.25 vs no scrolling −0.13 (direction suggestive, but not a significant moderator) [v].
  - clinton 2019 (33 studies, n = 2,799, all randomized): a screen deficit for expository text, none for narrative; no difference in reading time; calibration better on paper (g ≈ 0.20 per secondary report) [v-idx].
  - kong, seo & zhai 2018 (17 studies): paper better on comprehension (≈ −0.21 per secondary report), no speed difference [v-idx].
  - salmerón et al. 2024 (handheld devices): g = −0.11 (k = 38 between) and −0.10 (k = 21 within) [v].
  - sanchez & wiley 2009: scrolling hurt comprehension of complex text, mainly for low working-memory readers [v-idx].
  - mangen, olivier & velay 2019 (n = 50, a 10,800-word story): kindle and print equal on most measures, including engagement and overall recall (63.5% vs 60.5%), but print was better on temporal questions (57.1% vs 44.0%) and plot reconstruction [v]. one study, **C**.
- **interface properties that plausibly close the gap (C, extrapolated from the moderators):** stable pagination with fixed positions, so a passage has a "where"; a visible, persistent position landmark (location in book, chapter map); no countdowns or speed pressure; depth-of-processing tasks (2.6), which removed the deficit in lauterman & ackerman; a calibration check after reading.
- **tool should refuse:** infinite scroll as the only mode for long-form text; words-per-minute metrics; reflowing text on every tap so positions drift.

### 2.12 motivation and habit: only what has decent evidence
- **goal gradient:** effort rises as a goal nears, and illusory head starts speed completion (kivetz, urminsky & zheng 2006, field studies in a café and a song-rating program [v-idx]). **B** in consumer settings, **C** for study. use it for bounded goals ("2 cards left") and never for infinite queues.
- **streaks:** a visibly intact streak raises later engagement relative to a visibly broken one. the effect is larger when people blame themselves for the break and smaller when the streak can be repaired (silverman & barasch 2023, 7 studies; in one, 66% vs 58% repeat behavior [v-idx]). **B**. implication: if you show streaks, make them repairable and never announce the break.
- **sleep:** a moderate sleep benefit for episodic memory (berres & erdfelder 2021 meta-analysis [v-idx], g not retrieved). mazza et al. 2016 (n = 60): sleep between learning and relearning sessions sped relearning and improved 6-month retention, but time of day was confounded [v-idx]. **A** for sleep helping memory; **C** for scheduling rules. a tool can at most suggest an evening review plus a morning relearn.
- **time of day, session length:** i found nothing solid. **D**. leave both to the reader.

### 2.13 listening, reading, and bimodal presentation
- **claim:** listening and reading are roughly equivalent for competent adults. self-paced reading wins on inference. reading while listening adds little when reading is self-paced.
- **grade:** A (two meta-analyses by the same author; independent replication would help).
- **effect:** clinton-lisell 2022 (rer; 46 studies, n = 4,687): overall g = 0.07 (n.s.); self-paced reading beats listening g = 0.13; reading advantage on inferential comprehension (g ≈ 0.36) [v-idx]. clinton-lisell 2023 (30 studies, n = 1,945): reading while listening vs reading only g = 0.18 overall, 0.41 when pace was experimenter-controlled, 0.06 (n.s.) when self-paced; possible benefits for struggling readers and l2 incidental vocabulary, from too few studies [v].
- **playback speed:** murphy et al. 2022 (applied cognitive psychology): 1.5–2× lecture video produced little loss in immediate or 1-week comprehension; losses grew above 2×; watching twice at 2× matched or beat once at 1× [v-idx]. **B-** (one paper, several experiments).
- **synchronized transcript highlighting:** no direct test found. the rwl evidence implies little comprehension gain for self-paced adults. its real value is navigation and quoting: a transcript makes audio citable, highlightable and reviewable. that value is real even if comprehension is unchanged.
- **tool should:** treat transcripts as first-class text, with highlights, cards and citations. allow speed up to 2× freely and warn gently above that for dense material. for argument-heavy podcasts, suggest reading the transcript when inference matters.

### 2.14 mind-wandering and its detection
- **claim:** mind-wandering correlates modestly and negatively with comprehension. automated detection is research-grade and needs eye tracking.
- **grade:** A for the correlation; C for detection.
- **effect:** bonifacci et al. 2023 meta-analysis: r = −0.21 (25 texts, 73 coefficients). trait questionnaires shift the estimate to about zero; the negative relation strengthens with age [v]. d'mello lab: gaze-based detectors in the lab, with a live f1 ≈ 0.40 in one classroom test; intervening with questions and rereading had modest effects [v-idx].
- **tool should:** use interpolated questions (2.4), which reduce mind-wandering without detecting it.
- **tool should refuse:** camera-based attention monitoring. the evidence does not justify the surveillance or the false positives.

### 2.15 rereading
- **grade:** low utility (dunlosky) [v-idx]. spaced rereading beats massed, but retrieval beats both.
- **tool should:** make returning to a passage easy, since that is how feedback works. it should not count rereading as review.

## 3. math academy → reading: what transfers and where it breaks

math academy's stated mechanisms (its "how our ai works" page [v]): knowledge graph with prerequisites, a diagnostic that finds the knowledge frontier, mastery gating, layering, spaced repetition with fractional implicit repetition (practice on advanced topics partially credits component topics), interleaved review, minimizing associative interference, repetition compression, per-student and per-topic speed, and difficulty targeting about 80% success. the owner's notes on the math academy way and commoncog's critique were not reachable from this machine. i neither restate nor contradict them.

| mechanism | reading analogue | evidence for the analogue | where it breaks |
|---|---|---|---|
| knowledge graph and prerequisites | concept/entity graph across the library; "read x before y" for technical works; l2 vocabulary by frequency band | the knowledge effect on comprehension is A (§1); vocabulary coverage B | the humanities do not form a dag. dependencies are cyclic, contested and interpretive, and the "prerequisite" for reading spinoza is not a skill with a test. the graph is a *map*, not a *curriculum*. |
| diagnostic / knowledge frontier | l2 known-word estimate per lemma; coverage of a new text against known vocabulary | coverage–comprehension gradient B | works well for korean vocabulary. for interpretation there is no frontier to measure; the tool would mistake recall of claims for understanding of them. |
| mastery gating | "recall before next chapter" in study mode | retrieval and successive relearning A/B | gating kills extensive and leisure reading, which is self-chosen and pleasure-driven (§4). cognitive flexibility theory (spiro et al. 1988 [v-idx]) warns that early mastery of a simplified schema in an ill-structured domain *produces* misconceptions, the reductive bias. gate only what the reader has marked "study". |
| layering | new reading that reuses old concepts reactivates them | plausible; no direct test | in math the new skill *uses* the old one. in reading, a later book that mentions a concept triggers *exposure*, not necessarily retrieval. |
| fractional implicit repetition | crediting old cards when a later text re-encounters their idea | for l2 words: encounter frequency correlates with incidental learning, r = .34 (uchihara et al. 2019 [v-idx]; one later paper cites .41) | in prose, recalling a thesis does not exercise its supporting facts, and seeing a concept again is not retrieving it. crediting re-encounters would *overestimate* retention. use re-encounters as cues ("you have a card on this, try it") rather than as credit. the exception is l2 lemmas, where a meaningful contextual encounter is partial practice. |
| spaced repetition | cards from highlights and notes, scheduled | A | transfers directly. the hard part is card *quality* in ill-structured content (§6). |
| interleaving | mixed review queue; deliberate juxtaposition of confusables | g = 0.42 overall, negative for words (§2.10) | not for vocabulary. not for reading order. |
| minimizing associative interference | separate near-synonyms and look-alike words in l2 review | intuitive; i verified no source here | **C/D**. |
| repetition compression / minimal effective dose | one rich card ("explain x's argument against y") instead of five atomic ones | none direct | in the humanities the unit is an argument or interpretation, so atomizing destroys what is worth keeping, while compound cards are hard to grade. this is the crux of the ill-structured case. |
| automaticity | hangul decoding, high-frequency vocabulary, verse recall | fluency research generally [not verified here] | applies to l2 and verse. it does not apply to interpretation, where speed is not the goal. |
| about 80% target success | desired retention setting of the scheduler | fsrs exposes this as a parameter | transfers. |

**what replaces mastery in ill-structured domains.** three better-evidenced moves.
1. **case comparison.** studying two cases side by side beats studying them sequentially or alone: d = 0.50 [0.44, 0.56], 57 experiments, 336 tests (alfieri, nokes-malach & schunn 2013 [v-idx]). a tool can put two passages, two translations or two arguments next to each other and ask what differs and why. this is the ill-structured analogue of interleaving, and probably the single most valuable humanities-specific affordance.
2. **criss-crossing** (spiro et al.): revisit the same case from several conceptual angles rather than "mastering" it once. in practice: cards that ask about the same passage under different questions over time, plus agent prompts that re-open a settled reading.
3. **disciplinary heuristics.** in wineburg 1991, historians differed from able students less in facts than in *sourcing, corroboration and contextualization* [v-idx]. for history, train the moves ("who wrote this, when, for whom; what corroborates it?") and keep fact cards in a supporting role.

**where the analogy fails at the root.** math academy's loop depends on cheap, unambiguous grading of an answer. reading's valuable outputs (a reconstructed argument, an interpretation of a poem) are graded expensively and contestably. an llm can grade them, but its errors are confident, and the reader must be able to see the cited passages to contest the grade. second, math academy assumes the student wants to *cover a curriculum*. the owner wants to *read what they choose* and keep what mattered. so the scheduler should serve the reading, not the reverse.

## 4. verse memorization and second-language reading

### 4.1 verbatim memorization of verse and passages
- **retrieval beats rereading for verbatim text.** the general testing effect (A) applies. gates 1917 found recitation better than reading in children [v-idx for the monograph]. the popular "about 40% reading, then recite" ratio comes from a secondary source, and an adult replication was weaker [unverified]. **B** overall.
- **vanishing cues / progressive cloze.** removing cues progressively across practice (full text, then partial, then first letters, then blank) beat accumulating cues and restudy in finley et al. 2011 [v-idx]. fiechter & benjamin 2017 found it adds value mainly when standard retrieval practice fails, i.e. early, when unaided recall is low [v-idx]. the method descends from glisky, schacter & tulving 1986 [v-idx]. **B**.
- **first-letter cueing.** i found no controlled study of first-letter scaffolds for verbatim prose or verse. **D**. mechanistically it is one rung of a diminishing-cue ladder, so it is defensible inside one, not as a method on its own.
- **verse's own constraints do much of the work.** rubin's *memory in oral traditions* (1995 [v-idx]) shows that rhyme, meter, alliteration, imagery and meaning jointly constrain recall; stable transmission comes from stacked constraints, not rote. **B**. so cues should exploit the form: line breaks, the rhyme word, stressed syllables.
- **meaning first.** actors gain verbatim retention through deep processing of meaning and intention rather than rote ("active experiencing", noice & noice [v-idx]). results in naive students were mixed. **C**.
- **spacing:** A in general; nothing verse-specific found.
- **tool: a verse mode.** (a) a stanza-level ladder: read with meaning notes → recite with first letters → recite with line-initial words → blank, each scheduled. (b) chaining cards (previous line → next line), because verse is serial recall and the junctions fail first. (c) typed or spoken recitation with an exact-wording diff, since verbatim is the goal and gist-grading would be wrong here. (d) the poem's lineation always visible; never reflow verse.

### 4.2 reading in a second language (korean through poetry)
- **coverage.** comprehension rises with the share of known words; aim near 98% for comfortable reading (§1, **B**; the hard threshold is **X**). poetry is the worst case for coverage: compression, ellipsis, archaic and dialect forms, rare words. so poems are *intensive* reading. extensive reading needs graded or easier prose. the tool can compute coverage of a text against the reader's known-lemma list. korean is agglutinative, so the unit must be the lemma or morpheme, not the surface token (a design inference, **D**).
- **glosses.** yanagisawa, webb & uchihara 2020 (42 studies, n = 3,802): glossed reading taught more words (45.3% vs 26.6% immediate; 33.4% vs 19.8% delayed). l1 glosses beat l2 glosses. *multiple-choice glosses* (pick the meaning from options) were most effective, in-text glosses and glossaries least. textual, pictorial and audio modes did not differ [v]. **A-** (one meta-analysis, consistent with prequestion and generation effects). tool: tap-to-gloss in english, with an optional "guess first" mode that shows 2–3 candidate meanings before revealing.
- **incidental vocabulary from context.** more encounters, more learning: r = .34 [v-idx]. a single encounter teaches little. the tool can count encounters per lemma across everything read and promote words that recur but remain unknown into cards.
- **extensive reading.** positive but heterogeneous: nakanishi d = .46 for group contrasts (34 studies) [v-idx, dissertation version]; jeon & day 2016 argue many included studies were not true extensive reading [v-idx]. **B**.
- **read-while-listening for l2.** possible gains in incidental vocabulary, from too few studies (clinton-lisell 2023 [v]). **C**. for poetry, audio also carries prosody and meter. that value is real but unmeasured.
- **intensive vs extensive, concretely:** use poems for intensive reading (glosses, line-by-line cards, recitation) and graded prose for volume. poems alone cannot supply the thousands of encounters vocabulary growth needs.

## 5. debunked or overhyped

- **speed reading.** rayner, schotter, masson, potter & treiman 2016 (pspi review): doubling or tripling speed at equal comprehension is implausible. eye movements are a small share of reading time, and "speed readers" are mostly skimmers who already know the topic. the gains come from vocabulary and practice [v-idx]. **A** (as a review of a large literature).
- **rsvp** (one word at a time). the same review covers it: rsvp removes the regressions and parafoveal preview that skilled reading uses [v-idx at review level; specific numbers unverified]. do not ship rsvp as a reading mode.
- **bionic reading.** snell 2024 (acta psychologica): no reading-time difference across 100 paragraphs [v-idx]. a 2025 registered eye-tracking study (n = 90) also found no benefit [secondary report, unverified]. **B** for null.
- **disfluent fonts.** xie, zhou & liu 2018 meta-analysis (25 articles, n = 3,135): recall d = −0.01, transfer d = 0.03; disfluency lowers judgments of learning and lengthens study time [v-idx]. **X** for the original claim.
- **longhand beats laptop.** direct replication failed (urry et al. 2021) [v-idx]. **X**.
- **screen inferiority as a crisis.** real but small (≈0.1–0.2 sd), mostly expository and time-pressured; self-paced ≈ −0.09 [v]. overhyped in the press. the calibration deficit is the more important finding.
- **"knowledge beats skill" as a slogan.** right in direction (A), but the canonical baseball study has 64 children in 16-per-cell groups [v-idx].
- **fsrs "99.6% superior to sm-2".** this is log-loss on next-review prediction, with sm-2 given a bolted-on probability converter; the benchmark authors say no fair comparison is possible [v]. fsrs-6 log loss is 0.346 vs 0.469 for hlr on about 10k anki collections [v]. no rct shows better retention per minute of review. it is still the right default scheduler, because it predicts recall better and lets you set target retention. but the claim is about prediction, not learning.
- **the mnemonic medium.** quantum country readers who keep reviewing show high retention: the median reader is about 95% accurate on questions after demonstrating 5-day retention [v-idx, working notes]. but only 29% of in-text finishers completed the 1-month level (2019h1) [v]. there is no control group beyond a small delayed-review experiment, and matuschak treats the causal impact as open [v]. **C** for efficacy; **B** for "embedded prompts get people to start reviewing". reported overhead: 35–50% extra reading time [v, his notes].
- **incremental reading (supermemo).** no controlled evaluation found; the claims are the developer's [v-idx]. **D**. its useful core, extracting passages into cards while reading, reduces to highlight → card → schedule.
- **"your brain on chatgpt".** preprint, n = 54, eeg on an essay task. **C/X**.

## 6. where evidence is thin

1. **book-length reading.** almost nothing tests retention of whole books, or of "what this book argued" over months. mangen 2019 (n = 50, one story) is unusually long.
2. **interpretive and literary comprehension.** testing-effect studies use factual or inferential questions with keys. none tests whether retrieval practice improves *interpretation* of a poem or novel, or whether it narrows it.
3. **card quality.** i found no rct comparing reader-written and ai-written cards from reading. generation effects predict reader-written cards are better learned, but authoring costs effort and llm cards are cheap. this is the crux design question, and it is unanswered.
4. **interface fixes for screen inferiority.** pagination, landmarks and the like are inferred from moderators (scrolling, time pressure), not tested as interventions, except lauterman & ackerman's processing tasks.
5. **synchronized transcript highlighting.** no direct test.
6. **llm tutoring for reading.** the controlled evidence is in math, physics and coding. reading-specific rcts are few (kreijkes 2025 is the best).
7. **expert adults reading by choice.** the owner is high-knowledge in neuroscience and economics, so expertise reversal predicts that scaffolds tuned for students may hurt there and help in korean. no study models an n = 1 polymath; make scaffolds per-domain and switchable.
8. **how many reviews.** successive relearning suggests 3–4 spaced sessions to criterion for course horizons. multi-year horizons rely on scheduler extrapolation.
9. **mind-wandering detection on phones.** none at a usable accuracy.
10. **time of day, session length.** nothing solid.

## 7. sources

verification marks as defined at top. urls are the pages i used.

- ackerman & goldsmith 2011, jep: applied 17(1) — https://newiipdm.haifa.ac.il/wp-content/uploads/2015/05/Ackerman-Goldsmith-2011-JEP-AppliedMetacognitive-Regulation-of-Text-Learning-on-Screen-vs-on-Paper.pdf [v-idx]
- adesope, trevisan & sundararajan 2017, rer 87(3) — https://rex.libraries.wsu.edu/esploro/outputs/journalArticle/Rethinking-the-Use-of-Tests-A/99900601154801842 [v-idx; overall g unverified]
- alfieri, nokes-malach & schunn 2013, educational psychologist 48(2) — https://www.lrdc.pitt.edu/Schunn/papers/ContrastingCasesMeta-AlfieriEtAl2013.pdf [v-idx]
- bastani et al. 2025, pnas 122(26) — https://papers.ssrn.com/abstract=4895486 ; https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html [v-idx]
- berres & erdfelder 2021, psych. bull. 147(12) — doi 10.1037/bul0000350 [v-idx]
- bisra et al. 2018, ed. psych. review — https://doi.org/10.1007/s10648-018-9434-x [v-idx]
- bonifacci et al. 2023, psychon. bull. rev. — https://pmc.ncbi.nlm.nih.gov/articles/PMC9971160/ [v]
- brunmair & richter 2019, psych. bull. 145(11) — https://pubmed.ncbi.nlm.nih.gov/31556629/ [v-idx]
- cepeda et al. 2006, psych. bull. 132(3) — https://pubmed.ncbi.nlm.nih.gov/16719566/ [v-idx]
- cepeda et al. 2008, psych. science 19(11) — https://pubmed.ncbi.nlm.nih.gov/19076480/ [v-idx]
- clinton 2019, j. research in reading — https://www.readingrockets.org/resources/resource-library/reading-paper-compared-screens-systematic-review-and-meta-analysis [v-idx; abstract confirmed, effect sizes not]
- clinton-lisell 2022, rer (listening vs reading), doi 10.3102/00346543211060871 [v-idx]
- clinton-lisell 2023, educational research: theory and practice 34(3) (reading while listening) — https://files.eric.ed.gov/fulltext/EJ1403866.pdf [v]
- delgado, vargas, ackerman & salmerón 2018, ed. research review 25 — https://www.uv.es/lasalgon/papers/Delgado%202018%20dont%20throw%20away%20your%20printed%20books.pdf [v]
- dunlosky et al. 2013, pspi 14(1) — https://www.pubmed.gov/26173288/ [v-idx]
- dunlosky, wissman, greve, badali & rawson 2023, successive relearning chapter (apa div. 2) — https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-successive-relearning-dunlosky-greve-badali-wissman-rawson.pdf [v]
- fiorella & mayer 2016, ed. psych. review 28(4) — https://link.springer.com/doi/10.1007/s10648-015-9348-9 [v-idx]
- finley, benjamin, hays, bjork & kornell 2011, jml 64 — https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/07/Finley_Benjamin_Hays_RBjork_Kornell_2011.pdf [v-idx]
- fiechter & benjamin 2017, psychon. bull. rev. — https://pmc.ncbi.nlm.nih.gov/articles/PMC5944391 [v-idx]
- gates 1917, archives of psychology 40 — https://ia801602.us.archive.org/0/items/recitationasfact00gaterich/recitationasfact00gaterich.pdf [v-idx; ratio unverified]
- hamaker 1986, rer 56(2) [v-idx]
- hu & nation 2000, reading in a foreign language 13(1) — https://nflrc.hawaii.edu/rfl/item/43 [v-idx]; kremmel et al. 2023 replication — https://eprints.lancs.ac.uk/id/eprint/210922 [v-idx]
- jeon & day 2016, reading in a foreign language 28(2) — https://scholarspace.manoa.hawaii.edu/items/b52a5591-ec04-4026-816f-434361a4e899/full [v-idx]
- kalyuga, ayres, chandler & sweller 2003, educational psychologist 38(1) [v-idx]
- kestin et al. 2025, scientific reports 15:17458 — https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/ [v-idx]
- kintsch 1988, psych. review 95(2) — https://pubmed.ncbi.nlm.nih.gov/3375398/ [v-idx]
- kivetz, urminsky & zheng 2006, j. marketing research 43 — https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf [v-idx]
- kobayashi 2005, contemporary ed. psych. 30 [v-idx; pooled d unverified]
- kong, seo & zhai 2018, computers & education 123 — https://researchconnect.buffalo.edu/en/publications/comparison-of-reading-performance-on-screen-and-on-paper-a-meta-a/ [v-idx]
- kosmyna et al. 2025, arxiv 2506.08872 [v-idx]
- kreijkes et al. 2025, computers & education 105514 — https://www.microsoft.com/en-us/research/?p=1143413 [v]
- lauterman & ackerman 2014, computers in human behavior 35 — https://cris.iucc.ac.il/en/publications/overcoming-screen-inferiority-in-learning-and-calibration/ [v-idx]
- lehmann, cornelius & sting, arxiv 2409.09047 — https://arxiv.org/abs/2409.09047 [v-idx]
- mangen, olivier & velay 2019, frontiers in psychology — https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2019.00038/full [v]
- math academy, "how our ai works" — https://www.mathacademy.com/how-our-ai-works [v]
- matuschak, quantum country working notes — https://notes.andymatuschak.org/zqetsQERteJhyPitmRoaeE [v]; https://notes.andymatuschak.org/z93QR51f6HAUPLVDxE6KT1T [v-idx]
- mazza et al. 2016, psych. science — https://www.psychologicalscience.org/news/releases/sleep-makes-relearning-faster-and-longer-lasting.html [v-idx]
- mcnamara, kintsch, songer & kintsch 1996, cognition and instruction 14(1) [v-idx]
- murphy et al. 2022, applied cognitive psychology 36(1) — https://castel.psych.ucla.edu/wp-content/uploads/sites/111/2022/03/Applied-Cognitive-Psychology-2021-Murphy-Learning-in-double-time-The-effect-of-lecture-video-speed-on-immediate-and.pdf [v-idx]
- noice & noice 2006, current directions in psych. science — https://homepage.villanova.edu/diego.fernandezduque/Teaching/CognitivePsychology/Lectures_and_Labs/sssAppliedIssues/CurrDirActing.pdf [v-idx]
- open-spaced-repetition srs-benchmark — https://github.com/open-spaced-repetition/srs-benchmark [v]; expertium benchmark summary — https://expertium.github.io/Benchmark.html [v]
- pan & carpenter 2023, ed. psych. review 35:97 — https://link.springer.com/10.1007/s10648-023-09814-5 [v-idx]
- pan, schweppe, teo, indrajaya & wenzel 2025, jarmac, doi 10.1037/mac0000254 — https://sc-pan.github.io/pdf/PSTIW_2025.pdf [v]
- ponce, mayer & méndez 2022, ed. psych. review 34(2) — https://link.springer.com/10.1007/s10648-021-09654-1 [v-idx]
- rawson, dunlosky & sciartelli 2013, ed. psych. review 25(4) [v-idx, and via the 2023 chapter, v]
- rayner, schotter, masson, potter & treiman 2016, pspi 17(1) — https://www.psychologicalscience.org/publications/speed_reading.html [v-idx]
- recht & leslie 1988, j. ed. psych. 80(1) — https://shanahanonliteracy.com/blog/prior-knowledge-or-he-isnt-going-to-pick-on-the-baseball-study [v-idx]
- rowland 2014, psych. bull. 140(6) — https://courseware.epfl.ch/assets/courseware/v1/fdde2f0aa590bf3b1324077a6bf1540c/asset-v1%3AEPFL%2BDEMO%2B2020%2Btype%40asset%2Bblock/Rowland2014-meta-analysis.pdf [v]
- rubin 1995, memory in oral traditions (oup) — https://academic.oup.com/book/53811 [v-idx]
- salmerón, altamura, delgado, karagiorgi & vargas 2024, j. ed. psych. 116(2) — https://www.uv.es/lasalgon/papers/Salmeron%202023%20manuscript_tablets.pdf [v]
- sanchez & wiley 2009, human factors [v-idx]
- schmitt, jiang & grabe 2011, modern language journal 95(1) — https://www.lextutor.ca/cover/papers/schmitt_etal_2011.pdf [v-idx]
- silverman & barasch 2023, j. consumer research 49(6) — https://udspace.udel.edu/items/42ce576b-8e1f-429a-8541-e29e48dbcfbb [v-idx]
- snell 2024, acta psychologica 247 — https://pubmed.ncbi.nlm.nih.gov/38723450/ [v-idx]
- spiro, coulson, feltovich & anderson 1988, cogsci proceedings — https://escholarship.org/content/qt1dr9x302/qt1dr9x302.pdf [v-idx]
- st. hilaire, chan & ahn 2024, psychon. bull. rev. 31 — https://doi.org/10.3758/s13423-023-02353-8 [v]
- stadler, bannert & sailer 2024, computers in human behavior 160 — https://portal.fis.tum.de/en/publications/cognitive-ease-at-a-cost-llms-reduce-mental-effort-but-compromise/ [v-idx]
- szpunar, khan & schacter 2013, pnas 110(16) — https://pmc.ncbi.nlm.nih.gov/articles/PMC3631699 [v]
- thiede, anderson & therriault 2003, j. ed. psych. — https://wp.stolaf.edu/cila/files/2012/11/thiede_jedp.pdf [v-idx]
- uchihara, webb & yanagisawa 2019, language learning — https://zendy.io/title/10.1111/lang.12343 [v-idx]
- urry et al. 2021, psych. science 32(3) — https://www.psychologicalscience.org/news/releases/no-benefit-handwriting-notes.html [v-idx]
- wineburg 1991, j. ed. psych. 83 — https://marcuse.faculty.history.ucsb.edu/classes/2c/500/91WineburgReadingHistTexts.pdf [v-idx]
- xie, zhou & liu 2018, ed. psych. review — https://link.springer.com/doi/10.1007/s10648-018-9442-x [v-idx]
- yanagisawa, webb & uchihara 2020, studies in sla — https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/how-do-different-forms-of-glossing-contribute-to-l2-vocabulary-learning-from-reading/38124150D59DF3039EE1FF5AE88FE922 [v]
- ye, su & cao 2022, kdd (ssp-mmc scheduler) — https://api.crossref.org/works/10.1145%2F3534678.3539081 [v-idx]

not used, or used only as unverified: the production effect (reading aloud aids memory) was not checked in this pass. learning-styles debunking is out of scope. the commoncog critique and the owner's math academy notes were not reachable.
