# first save of a new page

the first edit gives the current writing session a permanent address. the writing runtime owns persistence, the workspace owns navigation, and the browser owns the caret. [reproduction and release status](issues/new-page-first-save.md)

**scope.** web workspace, title-first and body-first creation, same-session pane back/forward. the owner requires return before or after the first commit and preservation of a still-valid menu. a committed page survives restart in notes. recovering a provisional history link across restart, installed android, native browser back policy and named palette creation are outside scope.

## product contracts

| designer | required experience |
| --- | --- |
| writing | allocate one uuid per account and authoring visit. retain placeholder `untitled page`, accessible name `page title` and one-time new-page focus. direct url entry permits a click. abandoning an untouched page creates nothing. commit creation and the first effective edit together. erasing a saved title leaves an untitled page. failure retains the words, uuid and existing retry feedback. |
| workspace | publish the address on local visibility, including offline. preserve the mounted editor, caret, selection, composition, undo history, pane width and reading position. the save causes no activation, focus request, scroll replay or additional history step. |
| menus and recents | a valid open menu retains its focused action. existing opener, subject, geometry and action-validity rules still apply. one foreground use lists the canonical page with its authored title. background publication is silent. no new UI copy. |

## implementation

paths are relative to `apps/web/src/`. each owner edits only the files named in their section.

**workspace owner — `lib/workspace/store.tsx`.** add `materializePage({paneId, visitId, page}): void`. ids are strings. reuse `NewPageIdentity = {accountId, id}`. trust the caller's observed local read. require the pane's current visit id, route `pageNew`, and both fields matching `memento.read(visitId, previousRoute.routeKey, NEW_PAGE_IDENTITY.name)`. repeats, mismatches, closed or evicted visits have zero effects.

- use `updatePane` and `replaceVisit` to set the descriptor’s href to `/pages/<id>`. reuse synchronous `commit` and its `rekeyVisit` before `forget`. preserve layout, stacks, scrollport, work owners and valid focus/delivery. retain the departure exception. **add** the foreground-generation exception for this command only.
- use existing browser replacement and `record(updatedPane, previousPane)` once if active. a background pane records zero uses until activation. `replaceVisit` clears the title hint. ordinary presentations resolve and reconcile the title without another use.
- publish transient `navigationKeys: {shell: number; panes: ReadonlyMap<string, number>}`. start at zero. in `commit`, advance shell on active-href change and pane on visit-id or full-href change. skip both for verified materialization. drop closed pane keys.
- hard cut the materialization predicate, commit argument and extra foreground-record condition from `navigatePane`. remove `admit`’s unused retained-visit exemption. **keep the preview-recents rekey.** ordinary replacements retain `moveTo` layout and loss-admission semantics.

**integration owner — `lib/panes/paneRuntime.tsx`, `app/(authenticated)/AuthenticatedShell.tsx`, `app/(authenticated)/pages/[pageId]/PagePaneBody.tsx`.** feed the existing navigation identity providers strings `shell:<n>` and `<paneId>:<n>`. genuine query/hash and same-visit page changes still dismiss menus. inside the pane-id commands memo, forward the captured `{visitId, page}` to the current store with `paneId: pane.id`. all guards belong to the store.

replace `PageEditing`’s router effect. when its provisional page becomes locally visible, supply the **render's** `pane.visitId`, `useAuthoredAccountId()` and page id. depend on these values, visibility, provisional status and the stable command. the identity layout effect precedes this passive effect. a stale call cannot retarget another visit. returning remounts against the retained uuid and reads the same resource.

**writing owner — `components/notes/LocalOutline.tsx`, scrollport registration in `lib/workspace/paneReturnMemento.tsx`, conditionally `lib/notes/runtime.ts`.** retain the controller and scrollport continuity from `542395297` and the shared page-authoring mount key. reuse the pending document on early return. if that test fails, inspect `getOrOpenDocument` rearming the creation prelude on remount. the runtime must keep one owner of the pending creation through settlement/retry and attach subsequent edits to it. preserve explicit restore. the public changes are the workspace command and menu keys. existing persistence and wire schemas suffice.

## red → green → refactor → delete

use the signed-in macbook lab, disposable account and fresh persistent chromium profile. focus red is the served bundle from `b06f509d4`. width red is main `f9f322d7a`. distinguish observed reds, passing controls and setup failures. fail on unexpected dialogs.

| journey | observable acceptance |
| --- | --- |
| first title | notes → new page. resize via the desktop pane handle. focus title, attach its focusout listener, capture element, window marker, history length and pane bounding width. send `a` through the page keyboard. await canonical uuid, published title in pane chrome and two animation frames. same focused element, zero focusouts, caret at 1, same document, history length and width. send `b` without refocusing. caret at 2. reopen that uuid and read `ab`. pane back skips the provisional address. |
| commit while away | after title focus, use a second same-origin tab on `/robots.txt` to hold `nexus-authored-command-${accountId}` with a releasable promise. type `a` and verify `/pages/new` and a queued request on that lock. pane back to notes, release, observe one local page. focus stays in notes. pane forward reopens its uuid and title. |
| return while pending | go forward **before** releasing the lock. verify `a`, deliberately focus its end after this navigation, type `b`, release. require one page with `ab` and a settled writer. repeat with the original pane current but in the background. verify its address updates while the active pane keeps its address and focus. |
| menus | hold the first write and open the shell’s `account` menu by keyboard. release. expect dismissal on pre-change main and a working, still-focused item on the candidate. for pane scope use a temporary browser integration with a fixed immediate-action menu beside the page under the real `PaneRuntimeProvider`. hold subject, trigger, actions and geometry constant. prove dismissal on main, continuity through save, then dismissal on genuine navigation. a header whose resource actions change cannot prove this. |
| controls | in a temporary store check assert equal `foregroundGeneration`, identical pending focus/delivery objects and zero effects on wrong/repeated calls. count canonical uses at the injected `recordUse`. expect zero on background save and one on subsequent activation. the device-local list deduplicates. check blank abandon, body-first creation, title undo/redo and offline reopen after provisioning. hold the first write through desktop ime preedit, release and confirm once. selected text is replaced once. if runtime changes, force one local failure and retry under the same uuid. |

the verifier uses `openLabBrowser` and `./scripts/lab`. release locks in fixture teardown. if a destination needs the held lock, use an already-loaded read-only destination and verify the original visit is reachable. for detached runs use dev-server’s `scripts/rehearse-worktree REPO REV NEW_EVIDENCE_DIR --expect FILE -- COMMAND`. obtain green, refactor, replay final code and run `./scripts/test`.

**release owner.** integrate on main. for focused delivery, carry both fixes onto the then-live release line through the matched backend/web pipeline. serve the sealed archive’s public client assets under the disposable lab origin with its normal shell and authenticated backend. replay the live journeys in a fresh profile. identify the candidate by manifest digest, source revision and served asset digests. distinguish the temporary provider/store integrations from sealed-artifact evidence. after authorized rollout, match the public workspace entry and `/version`.

delete **all** task-specific tests and timing controls after verification. retain named red/green/final evidence outside scratch, reopen and hash it, and report inner fixture and checkout cleanup separately.

**trade-offs.** lazy creation costs one address change and avoids empty pages. visit memory avoids durable draft tracking at the cost of the restart history link. transient menu keys preserve interaction through a verified save. a focused release costs a port and exact-artifact replay. deleting tests leaves the replay contract and receipts without continuous regression coverage.

**review.** adversarial opus 5.5 review covered the implementation, race ordering, both menu scopes and exact-candidate proof. its final two verification amendments are incorporated above.
