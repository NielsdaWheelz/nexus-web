# the imprint: model and effort in the composer

baseline `ecb19f703`. decisions the owner took on 2026-12-08 are marked **owner**. [look and feel](generation-imprint.prototype.html) · [state model](models/GenerationImprint.tla)

**status.** specified, unbuilt. no code has changed. an adversarial review on 2026-12-08 found one blocker and seven major gaps; all are folded in below.

today's popup shows six of some twenty-eight choices through a 12rem window. it groups by billing route, so one model sits under three headings. choosing a model closes it; effort then needs a second opening and a native slider whose labels drift from its stops. this cut replaces it with one table and one control.

## words

| word | meaning | source |
| --- | --- | --- |
| route | how a request travels and who bills it: Codex, Antigravity, one metered api per provider | wire, unchanged |
| maker | who trains the model | new wire field |
| family | one model across routes: the maker's model id and the maker's name for it | new wire field |
| road | one way to run a family: route, model key and mode. one roster row | browser projection; replaces `ModelVariant` |
| ladder | a road's runnable stops, ordered by `effort_order` | today's `selectable` |
| stop | one reasoning row. its identity is `reasoning.key`, never an index | wire |
| default | the stop a ladder marks `chat_default`, if any | wire |
| standing | what a plain press on a road commits: the draft's stop when the draft is on that road, else the default, else nothing | derived |

a selection is one road and one stop. it stays the wire `Selection`. the browser owns no allowlist and substitutes nothing.

## capability and content

| feature | designer's contract |
| --- | --- |
| **the imprint** | the composer's last line is a name button and a ramp. the name reads `{family}`, then ` · {mode}` only when the model has several, then ` metered` when the route bills by use. a subscription is unmarked. the ramp is that road's, live **owner**: a mouse or pen over a rung previews its label; a press, drag or arrow sets that stop on the same road with no popup. a touch tap on the ramp opens the roster instead, since a 5px rung is no target. a one-stop ladder shows its label and no ramp. a selection that does not resolve to a runnable road and stop shows the warning glyph and its saved name, no ramp, and the existing fact line. |
| **the roster** | every road once. heads are makers; under each, families; under each family its roads, subscriptions first, the repeated name faint **owner**. a row is name, tag and ramp. no prices or other figures **owner**. it opens on the draft's road, centred, from the catalog in hand. the panel is 560px wide and as tall as the room above the line. |
| **choosing** | a pointer moving over a name arms its standing; over a rung, that rung. moving never changes the draft. a press on a rung commits road and stop together and closes. a press on a name commits its standing. where the road has no default it commits nothing and the row reads “choose effort” **owner**. keys are below. |
| **by touch** | a roster opened by touch has 48px rows with a quiet ramp. a tap commits the standing and unfolds a labelled ladder under the row. the surface stays open; the ladder sets the stop. one row unfolds at a time. |
| **cannot run** | such a road is listed faint, without a ramp, and skipped by keys and pointer. each unready route says so once at the foot with `retry`: “Codex: this provider isn’t reachable now.” a road's own reason shows in its row. no row is invented for a saved choice the catalog lacks; the imprint already says it. |
| **the ramp** | ordinal stops as rising ticks, sign and control at once. quiet at rest, spread under pointer or focus. accent up to the chosen stop, ink up to the previewed one. |
| **playback speed** | the same ramp as a ladder with a figure under every rung **owner**. the nine rates, their order, the dial and the large figure stay. a retained rate off the ladder shows literally, rests at its nearest stop and is not rewritten on open. |

the **content designer** owns names, tags, stop labels and the one prompt. good: the maker's own spelling for heads and names (`GPT-6.2 Sol`, never the Codex host's `GPT-6.2-Sol`); a tag that separates rows and repeats nothing (`Codex`, `metered`, `metered · pro`); stop labels as lowercase words of at most ten letters (`extra high`). bad: `· Adaptive` on a model with one mode; `OpenAI` under an openai head; `Metered API`; `xhigh`; any figure. reasons stay the closed set in `unreadyReason`. the only new sentence is “choose effort”.

the **interaction designer** owns keys, pointer, touch, focus, motion and timing on desk web, phone web and the installed webview; in press, study and solar; with reduced motion and forced colours. the prototype settles geometry and tone. this document settles behaviour.

**rules.**

1. ↑↓ step through runnable roads in screen order. ←→ step through the ladder. both stop at the ends; nothing wraps.
2. arriving on a road puts the cursor on its standing, or on no stop.
3. from no stop, ←, → and home land on the first stop; end on the last.
4. letters build a buffer that clears 700 ms after the last key. a family matches when any word of its label, split on spaces and hyphens, starts with the buffer, ignoring case. the search runs forward from the armed road, starting past it for a one-letter buffer, and wraps. it arms the family's first runnable road. space is never part of a find.
5. enter or space commits the cursor. on no stop they do nothing.
6. the roster opens by a press, enter or space on the name, and by ↑ or ↓ on it. tab order in the line: text, name, ramp, send.
7. escape or an outside press closes and returns focus to the name. a commit by key or mouse returns it to the text. a commit by touch moves no focus.
8. with no road the roster reads “no chat models available.” with roads but none runnable it has no cursor.
9. the name is the family's label when the road resolves, else the model's label, else the saved model key, and `model` while the draft is uninitialised. loading, failure and recall keep today's chevron, glyph and hidden description.
10. `PickerSurface` picks sheet or panel by viewport, as now. the rows pick grid or touch by how the roster was opened. the two are independent: a tablet gets touch rows in a panel; a narrow window with a mouse or keys gets the grid in a sheet.

## wire

files: `python/nexus/schemas/llm.py`, `services/generation/catalog.py`, `services/generation/policy.py`, `api/edge.py`, and both generated wires.

- `GenerationModelRow` gains `maker: Literal["OpenAI", "Anthropic", "Google", "DeepSeek", "xAI"]` and `family: { key: str, label: str }`. Codex models are OpenAI's. Antigravity models are Google's. an api model takes the second element of its `_PROVIDERS` entry, which already names the organisation.
- `family.key` is the model key without its provider prefix. `family.label` is the registry's label for that id when `api_model_catalog()` knows it, whether or not that provider is enabled; else the row's own label. the server owns this name because the Codex host spells `GPT-6.2-Sol` where the registry spells `GPT-6.2 Sol`, and Codex rows come and go with host health. validators reject two models with one family on a route, and two labels for one family in a catalog.
- `_compose` emits Codex, Antigravity, then the providers. the order of routes and models on the wire is their order on the screen. the browser sorts only stops, by `effort_order`.
- `_reasoning_labels` returns lowercase: standard, pro, adaptive, between tools, thinking off; none, minimal, low, medium, high, extra high, max, ultra. the route label `Antigravity subscription` becomes `Antigravity`. `SubscriptionBilling.label` and `ChatTurn`'s own “antigravity subscription” literal stay. `MessageDetails` prints the stored route label, so new answers say `Antigravity`.
- delete `default_model`, `GenerationModelDefault`, `chat_model_default` and `_CHAT_MODEL_DEFAULTS`. web, android and rust do not read them. the seed keeps a plain model key.
- `WIRE_REVISION` 28 → 29. `bun run gen:wire` rewrites `apps/web/src/lib/api/wire.gen.ts` and `rust/server/src/wire_gen.rs`. no compatibility reader.

unchanged: `Selection`, `/me/chat-selection`, admission, `chat_default`, readiness, `billing`, `privacy`, `processor_chain`.

## browser

dependencies run one way: `ChatComposer` (draft write, focus) → `GenerationPicker` (view and cursor) → `rosterNav` and `selection` (pure). `Ramp` knows neither chat nor playback. catalog reads and draft writes stay where they are. the picker may read the catalog, ask for its revalidation or refetch, and emit a `Selected` for a road and stop in the roster it is showing. it may not send, write memory, emit on navigation, or put forward a choice the catalog does not name.

**`lib/chat/selection.ts`**, pure, rewritten in place.

```ts
type Stop = ReasoningChoice;
type Road = Readonly<{ key: string; route: CatalogRoute; model: CatalogModel; mode: string | null; tag: string }> &
  ({ kind: "Runnable"; ladder: readonly [Stop, ...Stop[]]; default: Stop | null } | { kind: "Unrunnable"; reason: string });
type Family = Readonly<{ key: string; label: string; roads: readonly Road[] }>;
type Maker = Readonly<{ label: CatalogModel["maker"]; families: readonly Family[] }>;
type SelectionEditor = { kind: "Uninitialized" } | { kind: "Selected"; selection: Selection; route: Route };
function roster(catalog: Catalog, refused: (s: Selection) => boolean): readonly Maker[];
function select(road: Road, stop: Stop): Extract<SelectionEditor, { kind: "Selected" }>;
function resolveSelection(catalog, value, refused): { value; road: Road | null; stop: Stop | null; name: string | null; reason: string | null };
```

`roster` groups makers, then families, by first appearance, and keeps roads in source order. it filters each ladder exactly as `modelVariants` does now: a ready route, a `Selectable` state, not refused. the tag is the route label for a `Subscription`, `metered` for `MeteredApi`, plus ` · {mode_label}` when the model has more than one mode. `name` follows rule 9. reasons and their precedence stand, less the two `DefaultUnavailable` sentences.

**`lib/chat/rosterNav.ts`**, pure, new.

```ts
type Cursor = Readonly<{ road: string; stop: string | null }>;   // keys, never indices
function settle(makers, selection: Selection | null, cursor: Cursor | null): Cursor | null;   // null: nothing can run
function move(makers, selection, at: Cursor, key: "up" | "down" | "left" | "right" | "home" | "end"): Cursor;
function find(makers, selection, at: Cursor, text: string): Cursor;
```

the picker holds `null | { cursor: Cursor | null; touch: boolean }` and nothing else. it calls `settle` on every render of an open roster and draws only the result, so no effect repairs a stale cursor. `settle` keeps a road while it is runnable and a stop while its ladder names it. otherwise it arms the draft's road, or the first runnable road, at its standing. it never moves to a neighbouring stop.

**`components/ui/Ramp.tsx`** and its css, new. two exports: the drawing and the control.

```ts
function Rungs(props: { stops: readonly string[]; chosen: number | null; preview: number | null; rest: number | null; labelled: boolean;
  cell?: (index: number) => React.HTMLAttributes<HTMLElement> }): JSX.Element;
function Ramp(props: { label: string; stops: readonly string[]; value: number | null; rest?: number; valueText?: string;
  layout: "inline" | "ladder"; onChange(index: number): void }): JSX.Element;
```

- `Rungs` draws and nothing else. `cell` lets a caller make each rung its own target with its own id, role and handlers. rung height is `floor + i / (n − 1) × rise`. callers never render one stop.
- `Ramp` is `Rungs` under an invisible `<input type="range">` that ignores the pointer. the input supplies keys, the accessible name and value, focus and `disabled`.
- the wrapper owns the pointer. one function maps `clientX` to a stop for both preview and press, so they cannot disagree. drag uses pointer capture and `touch-action: pan-y`. every pointer handler first checks `input.matches(":disabled")`, which a `fieldset` also sets.
- `value` is null when what is stored is not a stop; `rest` then says where the thumb waits and `valueText` what to say. `onChange` fires for a stop other than `value`.
- the inline layout ignores touch pointers. its caller decides what a tap means.

**`components/chat/GenerationPicker.tsx`** and its css, rewritten in place. props stand, except that `onChange` takes only `Selected`. it keeps `PickerSurface`, the loading `Ruling`, the `Failed` retry, the busy chevron, the press-size guard and `returnFocus`. a `click` whose pointer was touch, on the inline ramp, opens the roster.

- grid rows. the scroller is `role="grid"` and keeps focus; `aria-activedescendant` names the cursor's cell. each maker is a `rowgroup` labelled by its head. each road is a `row`: name and tag a `rowheader`, each rung a `gridcell` through `Rungs`' `cell`, named by its stop, `aria-selected` on the draft's stop. an unrunnable row is `aria-disabled` and described by its reason. only `pointermove` arms, so a list scrolling under a still pointer steals nothing.
- touch rows. a `list` of real buttons, since talkback ignores `aria-activedescendant`. each button is named `{family}, {tag}` plus the stop when the draft is on it, with `aria-current` there. its rungs are `aria-hidden`. the unfolded `Ramp` follows its row in the document.
- a listbox option has no second axis, and react-aria's grid hooks start each row at its first cell where this starts at the standing stop. this file therefore stops importing them.

**`components/player/PlaybackRateEditor.tsx`** renders `<Ramp layout="ladder" stops={rates} value={exact index or null} rest={nearestRateIndex(value)} valueText={shown.label}>`. its three callers focus `input[type="range"]` and stay untouched.

deleted: `DefaultUnavailable`, `chooseModel`, `ModelVariant`, `modelVariants`, `variantKey`; the invented “missing” row and its fallback section; both effort renderings and the focus-replacement effect in the picker; `Icon.Effort`; `.rateRange` and `.stops`.

## the machine

the draft is uninitialised or selected. the roster is closed or open with a cursor. events: open, close, arm, point, commit, nudge (the composer's ramp), recall (memory fills an untouched draft), reset (an accepted send empties the draft), and a catalog change at any moment. [`generation-catalog-refresh-races`](issues/generation-catalog-refresh-races.md) shows such changes are real. a draft belongs to one pane, so no other pane writes it.

- **sound.** an open roster rests on a runnable road, or on none when none can run. its cursor is a stop on that road's ladder, or none.
- **exact.** navigation and catalog changes never change the draft. a commit writes only a road and stop the catalog runs at that moment.

tlc 2.19 checked two roads by three stops over all 400 catalogs: 52,117 states, depth 5. four mutations each fail. ignoring a catalog change under an open roster breaks sound. so does keeping a cursor the new ladder does not name. nudging a draft whose road stopped running breaks exact. so does committing on arm, which is today's select-on-activate. ladders are sets in the model, so the order of stops and every step along it are unchecked there; case 8 checks them. the model also abstracts source order, scrolling, type-to-find, focus, the surface and wall time. `Home`, `Rest` and `Refresh` are `settle`; `Arm` and `Point` are `move`, `find` and the pointer.

## three boundaries

| pr | owns | files | needs |
| --- | --- | --- | --- |
| **a. wire** | maker, family, order, labels, the dead default, the revision | the four python files, the two generated wires | none |
| **b. ramp** | `Rungs`, `Ramp`, playback adoption | `components/ui/Ramp.*`, `components/player/PlaybackRateEditor.*` | none |
| **c. imprint** | projection, navigation, picker, deletions | `lib/chat/selection.ts`, `lib/chat/rosterNav.ts`, `components/chat/GenerationPicker.*`, type fallout in `ChatComposer.tsx`, `Librarian.tsx`, `readerIntent.ts`, and `lib/ui/icons.tsx` | a, b |

no file belongs to two; b ships the whole of `Ramp.*`, `cell` included. a ships alone: the old popup draws the new catalog. api, web and an android apk move to wire 29 together. a client on 28 gets 426, and `CatalogStore.kt` discards each device's offline catalog on the new wire, so every device rebuilds it on first connect.

## proof and delivery

**doherty.** every press and key paints its result within 400 ms, every sample. arming, pointing and the composer ramp aim at 100 ms. opening never waits on the network: it draws the catalog in hand and revalidates behind it.

1. **red.** use dev-server's `scripts/rehearse-worktree` on macbook with `scripts/lab --fake-providers`. its catalog holds Codex and metered OpenAI; run `20261112-231010-f551c96b27c1` shows it serves one. write temporary cases in the ignored `apps/web/.nexus-lab/cases/`. the webview legs need `apps/web/scripts/lab/android.ts`, a device and an apk built from the branch. record each case failing at baseline.
   1. type a letter, then open: one openai head. each family reads `GPT-6.2 Sol`, not the host's spelling, and lists `Codex`, `metered · standard`, `metered · pro`. save the `GET /api/llm-catalog` body for case 8.
   2. keys only: ↓ ← enter, send. the draft is unchanged until enter. the send request carries exactly that selection; the answer's signature shows its model and effort.
   3. one press on another road's rung: closed, imprint changed, focus in the text. reopen: the cursor sits on that road and stop.
   4. composer ramp: preview, press, arrow. no popup opens. send; the request and signature agree.
   5. `GPT-6.1 Terra` `metered · pro` has no default: a name press commits nothing and leaves send as it was; a rung commits.
   6. touch, on a phone viewport and the installed webview: a tap on the composer ramp opens the roster; tap a row, unfold, ladder; the surface stays. a vertical swipe that starts on the ramp opens nothing.
   7. playback: press, drag, arrows, a retained 1.33×, the three initial-focus sites, a drag inside a disabled fieldset changes nothing. on the device with talkback: swipe to the control, adjust, double-tap. a double-tap must not set the middle stop. a failure here blocks b.
   8. a throwaway `bun test` over the saved catalog and every catalog made by deleting one road or one stop from it: `roster` lists each road once; `settle` is sound; `move` reaches every runnable pair and obeys rules 1 to 3.
2. **green.** land a and b in either order, then c. verify the three themes, reduced motion and forced colours by eye against the prototype.
3. **refactor.** `rg` finds no `DefaultUnavailable`, `chooseModel`, `Icon.Effort` or `type="range"` under `components/chat`. report lines by `wc -l` over the picker, `selection.ts`, the rate editor and their css (567 today, plus the 18-line `Effort` glyph) and branch sites by `rg -c '\?|&&|\|\||\bif\b|\bcase\b'` over the picker and `selection.ts` (107 today). per platform, time five cold and five warm samples of open, arm, commit and nudge, input to first correct paint. report dataset, host, build and worst sample.
4. **finish.** hash and reopen named red, green, post-refactor, timing and cleanup evidence outside scratch. then delete the cases and the prototype. keep the model and this list. run `scripts/test`. report checks and teardown separately. amend [`composer-effort-keys`](issues/composer-effort-keys.md) (the line now reaches effort by tab and arrow; no chord exists) and [`catalog-disclosures-have-no-reader`](issues/catalog-disclosures-have-no-reader.md) (`billing.kind` gains a reader). close [`composer-single-effort-unobserved`](issues/composer-single-effort-unobserved.md) only if a real one-stop road was seen. add a release record for the paired deploy and the apk. deployment is a separate decision.

## limits and trade-offs

- the lab has one maker. grouping across makers is first seen with live provider keys through `--live-config`, or in production.
- a route failing under an open roster cannot be induced in the lab without a stub. the model and case 8 carry it.
- families join on model id. the four Codex ids match the registry today. a host id the registry lacks lists alone under the host's label.
- new answers sign in lowercase (`extra high`). stored answers keep `Extra High`. no rewrite.
- `billing.kind` gains its first reader for the `metered` tag. the owner chose no chat disclosures on 2026-11-12; this is a row label. `privacy` and `processor_chain` stay unread.
- a roster opened by touch needs one more gesture than today, the dismissal, and in return sets model and effort in one visit.
- how talkback's double-tap reaches a range under our pointer mapping is unknown until case 7 runs on a device.
- playback still fires once per stop crossed in a drag; [`player-native-rate-drag-disk-io`](issues/player-native-rate-drag-disk-io.md) is untouched. keys on a retained rate still step from its nearest stop: [`playback-rate-keys-from-retained-rate`](issues/playback-rate-keys-from-retained-rate.md).
- about fifty lines of navigation that react-aria owned become ours, in exchange for the second axis. the rows have two modes, grid and touch, because the two inputs want different semantics.
- lines rise by about a hundred, nearly all the shared ramp. branch sites in the picker and `selection.ts` should fall by a third. a fivefold cut is not available without dropping behaviour.
- deleting the cases gives up continuous coverage; this repo keeps no suite. the model and the list above remain.

**not in this cut.** prices, context sizes, modalities, privacy text, latency. automatic routing or any substitution. a chord for effort from the caret. search, favourites, recents. the reader's ranges and the seek bar, which are continuous. the defaults policy.
