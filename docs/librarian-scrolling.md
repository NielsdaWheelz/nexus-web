# librarian scrolling

two fixed defects. small upward scrolls snapped back after a short reply, and webkit could undo a scroll forwarded from the composer. in search, the visible results now receive gestures over a short draft. preserve the query, active result and draft focus. baseline `f9f322d7a`, verified runtime `258bbd797`.

## behavior and content

| event | required result |
| --- | --- |
| fresh latest or accepted send | open latest at its end. frame a newly sent question at the top inset. let its answer fill the reserved space, then follow the end once it exceeds the visible fold. |
| read earlier text | first actual travel away releases following. small gestures accumulate. preserve the surviving text point and its vertical offset through stream, hydration, resize and visit return, within the physical range. use the existing anchor recovery if the turn disappears. |
| resume | on latest, reader travel **toward** the physical end that reaches it resumes following. allow one css pixel for rounding. a clamp, bounce, remote turn or focus scroll cannot grant following. explicit `latest` frames a short turn from its question or a long turn at its end. |
| scroll over the dock | an overflowing editor or footer consumes movement it can accommodate. a fresh edge gesture can reach the visible transcript or results. preserve native latching, zoom, caret keys, selection and ime. |
| navigate | fresh query starts at zero. opening a result reveals its message. back restores the query, active result and reading place. a send from a linked visit or search opens latest only while its reveal remains valid. |

**transcript designer.** use one `latest` button, accessible name `go to latest turn and follow replies`. show it on a detached nonempty timeline even when the last words fit, and on linked messages. use a zero-height inline-end slot above the dock. when pane feedback overlaps at narrow widths, stack the action above it. a retiring focused action transfers focus to the destination transcript region with `preventScroll` unless focus has moved elsewhere.

**composer designer.** keep existing labels, quote, picker and feedback. keep one textarea mounted through ordinary mode updates. composer and feedback belong outside the message log and result listbox. search input stays in pane chrome. dock at the foot even with no results. retain the 1–8 row editor and half-pane cap with messages/results. count the existing phone keyboard clearance once, outside the port.

## local contracts and work split

paths below are relative to `apps/web/src/`. the verifier writes red cases first. the pane owner publishes the following geometry contract, then the timeline and search owners can work independently. the pane owner integrates their changes.

| owner | exclusive edit surface and responsibilities |
| --- | --- |
| pane layout and navigation | `components/chat/Librarian.tsx`, both `ChatSurface.module.css` and `LibrarianSearch.module.css`, `components/feedback/Slips.tsx`, `lib/panes/{paneRouteModel,paneScroll}.ts`, `lib/workspace/targetActivation.ts`. own the shared outer port, sticky dock, action slot, route/entry delivery and pane scroll publication. own receipt-driven navigation and the retry button's command dispatch in `Librarian.tsx`. |
| transcript and send intent | `components/chat/{LibrarianTranscript.tsx,useChatScroll.ts,transcriptWindow.ts,LibrarianReferences.tsx,ChatComposer.tsx}`, `lib/chat/drafts.ts` and any necessary movement provenance in `lib/collections/scrollMotion.ts`. own follow policy, line anchoring, reveal intent and latest action. |
| search and return | `components/chat/LibrarianSearch.tsx`, `lib/ui/{searchOptions,collection}.ts`, `lib/search/discoveryBoundary.ts`, `lib/workspace/paneReturnMemento.tsx`. bind active search to the shared port and its search-only content root. own result reveal, fetch demand, input scope and back restoration. |
| verification | temporary lab cases, provider fixture and engine/device drivers. own teardown and evidence. remove the two issue records and their links only when both fixes pass. |

**port and geometry.** use a constrained flex column. let the body fill spare height, followed by an in-flow bottom-sticky direct child marked `data-pane-dock`. put `StageAnchor` and the transcript action slot outside its overflowing inner slot. contain vertical overscroll at the outer pane. publish the physical port once.

- `paneVisibleBand(port) → {top, bottom}` returns viewport css coordinates. keep the existing top inset. cap the inner bottom at the marked dock's border-box top, clamped to top. observe both port and dock. apply focus margins to body targets only. other ports retain their existing band.
- clamp/end uses `max(0, scrollHeight - clientHeight)`, including the dock once. fit compares real content excluding the spacer with the visible fold. spacer size uses band height minus the question inset and content below it. virtual demand uses band height and top relative to transcript start. line capture, citation margin, control reveal, active-option reveal and result fill use the band. `revealCollectionItem` must reveal above the dock even while focus stays on the combobox.
- keep one timeline writer, `useChatScroll`. reuse `top | bottom | released`, `ChatReadingPosition`, `observeScrollMotion` and tagged `writeScrollPosition`. native motion owns the port until settlement. measure reader-directed end arrival before unfreezing row geometry. ignore dock edits, focus and portal interactions in transcript handlers and search memento attention. recognize actual outer travel chained from the dock. caret reveal must preserve the pre-focus reading point.
- an unclaimed viewport seek settles on native `scrollend` or after its last quiet interval. a held scrollbar and active reader travel keep their own settlement rules.

**visit handoff.** retain the port. save the outgoing mode's last committed position under its visit key and retire its listeners. the incoming mode initializes in a layout effect before revealing ready content. start fresh search/invalid link at zero. restore back from its own saved offset, then line/result when ready. fresh latest and linked messages use end/target placement. the transcript waits for a measurable visible pane, resolved rows in the band and native delivery of its initial scroll write. its loading indicator occupies zero flow height and the dock stays available. reader travel cancels a pending restore. typing in the dock leaves it valid.

**receipt handoff.** add pane/account-local `pendingReveal: {visitId, runId} | null` to the draft owner. allocate the run id and arm before dispatch for send and retry-as-new-turn. clear on newer reader displacement, inspection, departure, replacement send or definitive refusal. uncertain exact resend retains its original id and validity. always run receipt adoption, draft settlement and data invalidation. only a matching valid intent may pin its run or push latest. remove the implicit `adopted.at(-1)` pin.

for a valid cross-visit push, carry a one-shot `RevealLibrarianLatest {runId: string | null, focusTranscript: boolean}` through existing pane entry delivery. the destination claims it once, waits for its target and yields to newer input. explicit latest uses a null run id. send preserves editor focus. if a focused retry control unmounts, focus the destination transcript. rejection preserves the reading place.

**hard cut.** delete `LibrarianTranscriptHandle`, its ref, the composer's `onWheel` and `onComposerWheel`, inner mode scrollports and duplicate publication. no alternate implementation, feature flag, wire changes, database migration or durable preference. scope excludes global scroll redesign, running headings, unread counts and ios keyboard qualification.

## red → green → refactor → delete

use the real signed-in application in a disposable lab. preflight each browser with normal authentication, trusted lab transport and required persistent storage. existing `openLabBrowser` supports chromium/firefox. use `python/scripts/lab_firefox.py` for stock firefox and a temporary real webkit driver. if webkit's timing race only reproduces in the documented component case, retain that red **and** require green on the signed-in pane. if authentication, persistence, trusted transport, a disposable package/device or a visible ime prevents a run, keep the corresponding issue record open. record the failing preflight, engine/device, revision and last reached step there. only a successful signed-in webkit journey and packaged Android keyboard journey close those gates.

| journey | observable acceptance |
| --- | --- |
| native reading and dock | with a short final reply and spacer over 160 px, two separated 80 px upward wheels each retain progress after settlement and layout. repeat over the short draft in all three engines. a tall reply works too. a long draft consumes the first gesture and chains the next at its edge. dock position holds. keyboard paging on the focused port keeps prose reachable above the dock. |
| follow and receipt | while following, grow an answer across the visible fold. while released, track a unique stable text offset through growth, row reflow and dock resize within one css pixel when physically attainable. verify deliberate end return and `latest` independently. hold the response of a real accepted POST below the exact-write deadline, scroll, then release it. assert one run, stable position and no stale navigation in latest and historical/search origins. |
| modes, focus and citations | from deep history open fresh search. wheel over the draft, reveal the final option by keyboard, open it, then return. check first-frame placement, query, selection and restored result offset. click, tab and type in the dock during a pending return. verify stable reading position. exercise linked `latest` with keyboard focus and a citation near the dock. its target and companion anchor agree with the band. |
| phone | use a disposable Android package and named device/emulator with soft keyboard. use native taps, swipe and long press. independently verify the ime is shown before back dismisses it. check the editable line/caret lies above the keyboard, the draft/selection survives and composition alone sends zero turns. record device vs emulator explicitly. |

the stock fake provider emits one short delta. for the growth case, put a gated multi-chunk response in the temporary **provider fixture** before boot, using matching final text. exercise the real worker, stream and transcript. keep product transports untouched. seed bounded tall/short turns in the disposable account. baseline red must capture both reported failures. controls may already pass.

stage temporary cases in the test checkout before lab startup and keep root/web dotenv files absent. run `./scripts/lab --fake-providers -- node apps/web/node_modules/@playwright/test/cli.js test --config apps/web/scripts/lab/playwright.config.ts`. temporary cases live in `apps/web/.nexus-lab/cases/`. that config defaults to chromium. supply the other drivers explicitly. Android's lab helper clears the selected package. use only an owned disposable install.

obtain green, refactor, rerun the journeys on the final runtime revision, run `./scripts/test` separately, then delete these temporary cases, drivers and provider changes. record each run’s revision, engine or device, measurements and outcome. the lab tears down its fixtures.

**trade-offs.** the spacer spends blank space to keep a short question readable. the shared dock requires explicit visible-area and visit handoffs in exchange for native gesture routing. the timeline measures mounted rows before correcting scroll, spending synchronous layout work to keep the reading point stable. the single action occupies a small area while paused and gives an explicit way back. a transient reveal token protects reading from delayed writes. deleting the tests leaves this replay contract and the external evidence, with no continuous regression coverage for these journeys.

**startup prerequisite.** signed-in webkit hit gateway connection resets while the generated offline worker cached hundreds of assets at once. `apps/web/vite.android.config.ts` installs the closure in batches of 32. bounded fan-out costs some cold-install throughput and activation still waits for every required asset.

**verification.** reproduced both baseline defects. on `258bbd797`, the signed-in chromium journeys passed, as did short and tall native wheels in stock firefox and macos webkit, exact passage return, delayed receipts and minimized-pane reveal. the packaged android 15 emulator preserved the draft and selection with its native keyboard and admitted zero turns during trusted composition. `./scripts/test` and adversarial opus review passed. red and green evidence and cleanup receipts are retained outside the rehearsal checkouts.
