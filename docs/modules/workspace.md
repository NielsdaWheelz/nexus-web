# Workspace Module

[recent resources](recent-history.md) consumes accepted resource navigation and
the first visible foreground entry. layout, restoration of inactive panes and
automatic successor focus do not establish use.

## Scope

The workspace module owns authenticated pane composition. It decides which
primary panes, desktop pane-strip controls, desktop canvas affordances,
desktop-attached secondary panes, fixed primary chrome, and mobile companion
tasks are mounted.

Frontend owners live under `apps/web/src/components/workspace/*` and
`apps/web/src/lib/workspace/*`.

`WorkspaceHost` publishes `isPresented` through pane runtime: stored-visible and
either active or intersecting the canvas. `usePaneIsPresented` exposes that fact
without unmounting retained editors. it includes partially visible and side-by-side
panes; keyboard focus and the feedback fully-in-view set are separate concepts.
optional observation combines this demand with document/native foreground.

## failure containment

the composition owner places each failure boundary around the capability that
can stop independently. its fallback depends only on infrastructure outside the
failed subtree. root entry failure must not require a provider inside that
boundary; an inner pane failure must leave the account's writing owner and
unrelated panes alive. rendering a fallback never creates replacement domain
state or clears a stored workspace to conceal its failure.

workspace defects must use the existing bounded, sanitized client report with
failure scope and build identity. retain the initiating exception; exclude authored
content and expected stale-build responses. a visible notice alone is neither
diagnosis nor evidence that reload is safe. [unsaved work](#unsaved-work) owns
the loss decision.

the current outer fallback obtains its loss guard above the boundary and accepts
an explicit account identity when account context is unavailable. workspace
defects still have a [reporting gap](../issues/workspace-defects-have-no-client-report.md).
separate root and inner compositions cost explicit wiring; they keep failure
presentation from depending on the capability it is supposed to contain.

## persisted workspace sessions

the workspace separates routes
([`paneRouteModel.ts`](../../apps/web/src/lib/panes/paneRouteModel.ts), the only
url → pane-kind table, deriving routeKey, resource locator and mount key in one
resolver), state ([`model.ts`](../../apps/web/src/lib/workspace/model.ts), the
api's own type plus entry and pane moves), the store
([`store.tsx`](../../apps/web/src/lib/workspace/store.tsx), one external store
whose commands apply synchronously) and the return memento
([`paneReturnMemento.tsx`](../../apps/web/src/lib/workspace/paneReturnMemento.tsx)).

durable state is one json object per authenticated user/device pair:
`WorkspaceState = {active_primary_pane_id, panes}`. panes are one ordered array;
each pane is `{id, current_visit, primary_width_px, visibility, history:{back,
forward}, secondary}` with its inspector embedded. `primary_width_px: null` means
"the reader column": such a pane follows the column when the reader font or
column changes, and only a user resize stores a number. each visit stores
`{id, href, title_hint}`; its nullable hint is settled display evidence, not a
canonical title. recently closed panes, mementos, visit data, the transient
inspector are not persisted.

python owns the shape and validates every save and every stored read
([schema](../../python/nexus/schemas/workspace_session.py),
[service](../../python/nexus/services/workspace_sessions.py)): structure and
bounds (at least one pane, no pane-count cap, back + forward ≤ 12 per pane,
≤ 48 history in all, ids ≤ 64, title hints ≤ 512 unicode code points), canonical
hrefs (≤ 4096 printable ascii characters, `/` and never `//` first, a path before
`?`/`#` with no `\` and no dot segment: `.`, `..` or their `%2e` forms; the
web's normalized `pathname+search+hash` always passes and anything that passes
restores without re-parsing elsewhere; launcher history,
`POST /me/nexus-selections`, refuses a target path that fails the same rule), unique pane and visit ids, an active pane that
is visible, and an inspector surface inside its group. the web has no decoder:
its state type is the generated `Schema<"WorkspaceState-Output">`. only a missing
row is absent. invalid present state raises `500 E_INTERNAL` and remains intact;
entry cannot install a default store over it.
which inspector group a route offers is the web's rule, applied on every write.

`GET /me/workspace-session` returns
`Data[WorkspaceSessionsOut]` = `{data:{own, most_recent_elsewhere}}`, each a
`WorkspaceState` or null; elsewhere is the same user's newest other-device row
(`updated_at DESC, id DESC`). `PUT /me/workspace-session` takes a
`WorkspaceState` body and answers 204 (last write wins); a model violation is
400 `E_INVALID_REQUEST`. the same transaction keeps the user's newest 10 rows
(`updated_at DESC, id DESC`) and deletes the rest: a device whose row was pruned
resumes the newest other device's workspace, as a new device does. retry rule:
the body is the absolute state and the prune is idempotent. the device is `X-Nexus-Device`, which only the bff and
`callFastAPI` stamp from the server-owned httpOnly `nx_device` cookie, so a
client cannot name one; without it the api answers 400.

a durable edit restarts the 200ms save debounce. a visibility flush skips the
wait. hosted workspace writes commit to indexeddb before they enter the serial
server mirror. the mirror can wait or fail while newer edits commit locally.
renewed admission flushes the current state. an acknowledged local state only
retries the mirror. the installed app mirrors its selected state independently while
its device binding commits and reconciles its own revision.

[`BrowserWorkspace.tsx`](../../apps/web/src/lib/authored/BrowserWorkspace.tsx)
opens a confirmed local account binding without requiring a credential read.
first provisioning reads the verified account, reader profile and workspace
session concurrently, then saves the binding. failure in those required reads
mounts no store.

for both saved and fresh bindings, browser entry resolves the incoming url and
workspace layout before reading their distinct remote presentation locators.
`INITIAL_FACTS_TIMEOUT_MS` in `BrowserWorkspace` gives that complete operation
one five-second `requestWithDeadline` allowance, including response bodies and
sequential batches. each request asserts `X-Nexus-Account`. the desktop shell
is published after that read settles: success seeds its presentation owner;
modeled network/auth failure still admits local writing and seeds the existing
title failure/retry state. defects retain startup failure containment.
this trades up to five seconds of desktop admission latency for resolved remote
facts on the workspace's first frame; remote metadata is not a credential or
local-writing prerequisite. the result is mount-scoped, never a persisted
metadata cache, and changes no native or wire contract.

[`DeviceWorkspace.tsx`](../../apps/web/src/lib/native/DeviceWorkspace.tsx)
opens the installed binding from the device; later account refresh cannot replace
live navigation. `enterWorkspace` picks own-if-nontrivial, else
elsewhere-if-nontrivial, else one lectern pane. it merges a deep link: `/` and
invalid paths resume; bare `/daily` resolves in the account zone; another path
reuses its resource and material view or appends a pane. neither entry seeds
authored text from the server. the authenticated group has one optional catch-all
page (`[[...path]]/page.tsx`); unknown paths render unsupported panes.
when several saved panes match an incoming address, entry prefers the saved
active matching instance, then the first match. null incoming href resumes
unchanged. the existing view replacement and visibility rules apply; this does
not add restore metadata or alter live target activation.

primary note, page and daily authoring code is a workspace prerequisite; its
bodies still mount only for their actual pane. this increases initial workspace
code in exchange for removing their navigation-time module load. new-page entry
normalizes to page, and route-kind keys still distinguish page from daily bodies.
the pane registry owns one cached `Pending` → `Ready` or `Failed` module outcome
per secondary route. client navigation renders loading while code is pending, then defers
the ready body's render so module arrival does not incur suspense's fallback
retry delay. import failure keeps its stage and requires document reload. this
registry holds code, never account data.

failure in required first-provisioning reads mounts no store and offers retry.
only a
missing stored row is null; invalid state returns `500 E_INTERNAL` without
modifying its row or timestamp. after mounting, the shell retains its local
binding and live store across remote admission changes. account retirement
discards the subtree. local room selection writes its browser cookie without
an authenticated request or refresh.

notes, pages, the journal and habits admit their local bodies while remote
credentials are unavailable. mounted local content grants no remote capability;
each existing writer and reader retains its account and admission contract.

launcher `?nexus=…` commands are one-shot entry input, never pane identity.
`nexus/urlIntent.ts` supplies one strict parser. restored states are used as
stored; the web never writes a command into an href, so stored data never
dispatches a command. the client captures once, strips browser history, then
delivers through the existing receiver after mounting.

[`useWorkspaceSession.tsx`](../../apps/web/src/lib/workspace/useWorkspaceSession.tsx)
saves after 200 ms. browser saves the local binding first; the installed app
saves through its device workspace owner. an admitted online session also sends
a best-effort cloud copy. one request is in flight; a newer state is sent after
it settles. pagehide and hidden flush the current state. local failure offers
retry; cloud failure cannot veto the local save.

the address bar names the active pane. the store projects through next's patched
history methods, preserving `window.history.state`. an href change in the same
active pane and visit replaces the browser entry; a changed active pane or visit
pushes. unchanged hrefs project nothing. this is the projection contract for all
pane-router and target-activation writers; view rows never write browser history.
next's router url follows, so a server action or refresh cannot revert it.
next installs that patch in a passive effect
that runs after the first commit's layout effects; the first projection then
writes the entry directly and projects again on the next frame. a location hash
(cold load, `hashchange`, `popstate`) is folded into the active pane only when
the location's path and search equal the pane's, an empty hash included (Back
from a fragment entry to the bare path clears the pane's hash); an entry for
another path (browser Back onto a fragment entry) is re-projected to the active
pane.

## Layout Modes

`WorkspaceHost` owns the workspace layout mode. Viewport classification comes
from the render environment path, but workspace composition policy is decided in
`WorkspaceHost`.

Desktop mode:

- renders the pane strip
- renders every visible/minimized primary pane shell in the horizontal canvas
- first mounts a body only when its pane is effectively visible and either active
  or intersecting the canvas viewport; once admitted, it stays mounted through inactivity,
  off-canvas movement and minimization until its existing body key or composition
  replaces it, preserving editor drafts and reader state
- enables `usePaneCanvas` in desktop mode
- renders edge fades only from desktop canvas edge state
- renders each pane's companion as a column, or a sheet when maximized geometry
  cannot fit the primary minimum, reader rail and companion minimum
- applies a reader's published layout (a pdf's intrinsic width, the Document
  Map overview rail)
- mounts pane resize handles

Mobile mode:

- renders only the active visible primary pane in the main canvas
- disables desktop canvas measurement
- renders no edge fade DOM
- renders no pane strip
- renders no Companion column and ignores published reader layout
- renders no pane resize handle
- presents the companion as a full-screen task (the same `Companion`)
- presents sequential adjacent pane switching through a primary-touch
  horizontal swipe on the Nexus control
- presents random pane access, complete-order rearrangement, recently closed
  restoration and minimized-pane restore through the thumb index: a
  shell-mounted bottom sheet listing every pane in strip order, with drag-only
  reorder and folded `earlier` recovery

Mobile mode is not a narrow desktop canvas. It is a different composition
contract.

desktop maximize is transient `Data.desktopMaximized` in the workspace store,
outside persisted `WorkspaceState`. it follows the active pane, including
close/minimize successors. host remounts preserve it; reload and account
replacement reset it. mobile suspends its projection and desktop resumes it;
mobile title activation does not clear the dormant flag. the active wrapper fills the
canvas; siblings stay mounted, hidden and inert. the runtime receives effective
visibility, while stored visibility, widths, visits and history stay unchanged.
maximized primary resize is absent; error, loading and unsupported panes keep
the same full-width host geometry.

`maximizePane(id)` and `restoreCanvas(id)` resolve the live target, select and
unminimize it through ordinary activation, and atomically publish the requested
mode with that selection. both return the committed `WorkspaceSelection`; a
missing target returns null without effects. an already selected, visible target
in the requested mode does not publish again. mode-only changes preserve
`state` identity and schedule no cloud or native save. these management commands
request no content focus, history entry or loss decision. title activation keeps
the current mode. the host owns effective visibility, inertness and geometry;
[panes](panes.md) owns controls and focus.

The workspace store is the sole owner of sequential traversal. It follows
stored-visible panes in strip order, clamps at the first and last pane,
and never wraps. The Nexus swipe and `pane-next` / `pane-previous` keybindings
invoke that same store command. the strip, adjacent keys and Nexus swipe check
`hasWorkspaceNavigationBlocker()` before changing panes: the persistent passage
composer permits navigation, while child choices and modals retain their normal
blocking policy. this does not change escape ownership or the work guard.

## Pane Resource Identity

a pane's resource is its route's own locator (`resource_ref` or
`contributor_handle`), resolved synchronously by `resolvePaneRouteModel`; the
runtime's `resourceRef` is that ref (null for authors and routes naming no
resource). this inspector identity is separate from the workspace title read:
the author body takes its contributor ref from the author it loaded, and a pane
for deleted media shows the body's own not-found. editors that open a typed link resolve it with
`resolveResourceItem` (`lib/resources/items.ts`, `GET /resource-items/{ref}`).

## workspace titles

[`presentations.tsx`](../../apps/web/src/lib/workspace/presentations.tsx) owns one
account-scoped projection for nexus, pane chrome and the document title.
`useWorkspacePresentations().forVisit(visit)` returns its title, name, detail,
status and, where the media's kind is known, that kind; `name` is the real name the
title shows, or null while the title is a placeholder (kind noun, loading,
unavailable, untitled). `retryTitles()` revalidates the shared read in place. readers never
publish canonical titles. a media kind, once a canonical read returns it for a
locator, stays in memory until a page reload or account change, because
`media.kind` never changes; a later read that blanks the facts never reverts it.

`presentationRead.ts` owns remote-locator admission, account-asserted batched
reads and the resulting facts map. authored locators remain local; captures
retain their authored upload barrier. browser admission supplies its completed
success or modeled failure through `initialPresentations`. success seeds the
pane-free owner immediately; its token is fresh only when every current remote
locator is covered, otherwise the owner retains those facts while revalidating.
a completed failure starts at the existing title error/retry state. the
[completed read seed](api-edge.md) is consumed only for initial admission,
not cached for later mounts.

the remote read key is stable for the account. locators, revisions and freshness
signals change its stale token, so refresh and nexus open retain loaded facts
until the new read settles. catalog projections supply their existing titles
and media contributor bylines when remote facts are not present; they are not
a second metadata writer.

current authored resource locators retain singular resource subscriptions.
each locator has a keyed subscription lifetime; sibling pane changes do not restart
its read.
the title projection publishes only changed ref, caption or local date; unchanged
read replies do not invalidate pane chrome. missing rows remain distinct from unread titles.

`POST /me/workspace-presentations` resolves resource, contributor and capture
locators, including minimized panes, in ordered batches of at most 100. journal
dates are local recent targets, outside this lookup contract. batches run
sequentially under one cancellable read. this bounds concurrency without capping
panes; large workspaces pay serial request latency. history and closed visits use
their hints without starting reads. journal dates derive `journal` plus the
arrival date locally; neither visible-day changes nor authored titles retarget
their labels, recent destinations or inspector identity.

the existing text owner supplies live and acknowledged note/page titles. live
unacknowledged notes survive a missing canonical row as `unsaved`; dirty writing
never becomes a persisted hint. acknowledged text wins over an older canonical
version. empty settled names render `untitled {kind}` and clear the old hint.
missing/invisible resources retain a known name with an unavailable state.
title failure keeps names, exposes one retry, and is contained independently of
workspace saving and content. request identity fences late replies; account
change discards the projection.

committed `Libraries`, `Entries`, `Metadata`, `Podcasts`, `Chats` and `Notes`
signals, existing link observations, imports observations and foreground/online
refresh the read. outline batches and independent text saves each publish
`Notes` once after acknowledgement; passage-note saves publish at their own
acknowledgement. reads never publish changes. this deliberately rereads some
unchanged names rather than adding another cache or invalidation protocol.

every persisted visit requires nullable `title_hint`. accepted semantic links,
settled identities and resolved previews may supply it; action labels, loading
copy and unsaved drafts may not. the store checks pane id, visit id and title key
before accepting a publication, collapses whitespace and bounds it to 512 code
points. same-resource view replacement preserves the hint; another destination
clears it. fork/history/reopen carry only settled evidence. a preview uses its
exact sealed target and publishes only after its active provider read resolves;
cold inactive previews use hints without contacting providers.

an accepted-source media visit retains its admitted pointer hint while its attempt is
read or waits for settlement. canonical title reconciliation still supplies navigation
labels, but does not replace that visit's hint. replacing the handoff with the ordinary
media route resumes settled-title publication; no second hint is stored.

## Pane Canvas

`usePaneCanvas` owns desktop horizontal canvas measurement, wheel-to-horizontal
panning, header drag panning, in-view pane tracking, edge state, and
scrolling the active pane into view.

activation centers instantly and holds that pane
through actual layout growth. a changed pane position/width or canvas width
re-exposes it instantly using nearest native alignment; observer setup and
scroll events alone never re-aim. a pane that fits must remain fully visible;
oversized panes use native alignment/clamping. sibling observer rebinds retain
the target; removal, disable and unmount clear it.
activation has no smooth transition; browser animation must not outlive the
layout it targeted.

content pointer entry and focus entry that changes the active pane release the
target. same-active programmatic chrome focus preserves an explicit reveal.
deliberate horizontal canvas pan also releases it, including wheel, header
drag, its native scrollbar gutter, unhandled horizontal keys and horizontal touch. inner
horizontal scrolling and vertical reading do not. key classification runs after
react handlers. no gesture prevention or custom touch scrolling is added.

the hook takes `Canvas`, `Maximized` or `Disabled`. canvas mode observes the
canvas and every pane wrap for resize, tracks in-view panes and publishes edge
fades. maximized mode measures the canvas content width minus the shell's inline
borders, with no panning or fades. disabled mode measures and scrolls nothing;
it clears the width so desktop resumption cannot reuse the measurement from
before mobile. null denotes an unmeasured width.

`WorkspacePaneCanvas` owns browser scroll continuity during keyed pane placement.
its pre-mutation react snapshot captures both axes of scrolled descendants;
its post-mutation lifecycle restores the same connected nodes before paint.
react keeps the canonical dom order. only a changed relative order among
surviving panes triggers replay; additions, removals and breakpoint membership
changes alone do not. hidden panes retain their last visible
offsets until reveal, restoring only after relocation and only for the same
pane, body and visit. navigation, reader cursors and progress writes remain with
their existing owners. the local descendant scan runs on layout transitions,
not on scrolling or ordinary content updates. react's commit restores focus and
textarea selection after native placement; the canvas adds no focus/caret repair.

## Pane Headers and Primary Chrome

Every supported route declares one `PaneRouteHeaderContract`:

- `Section` declares its owning destination plus
  `context: "None" | "Destination"`, which decides whether that destination
  label appears beside the title
- `Resource` declares the pending support label shown until the body resolves
  its metadata

the workspace presentation supplies the title for both kinds. bodies publish a
typed `PaneHeaderMeta` — `None`, `Pending`, or `Count` — for section routes, or
a typed `Ready`/`Unavailable`/`Failed` resource status with its structured
credit groups. No publication carries a title. The route decides the header
kind; a publication of the other kind is ignored. Counts are whole rows and
credit groups are non-empty by their single producers; nothing re-validates
them.

A body contributes to its shell by rendering, into a store that `PaneShell`
creates for that mounted body (`lib/panes/paneChrome.tsx`), through four hooks:
`usePaneChrome` (`{ header, displayTitle, navigation, primaryAction, resourceActions, query, menuActions,
resourceRef, refresh, drawing }` with independent navigation, principal-task and query capabilities),
`usePaneCompanion` (the Companion's tabs and default) and `usePaneLayout` (a
reader's intrinsic width and rail), plus `usePaneTitleYield` (a title page's
visible name). the latter owns `titleYielded` and `titleYieldReady`: the first
post-layout measurement commits without a transition. shared trusted navigation
attention relinquishes pending return placement and arms the transition from
the last displayed opacity before measuring the reader's new position, including
when passive scrolling precedes input delivery. passive scroll events coalesce to one frame; resize remeasures
the scrollport. only changed yield values publish, without body state. the h1
retains its box and accessibility semantics. `drawing` projects one visit-owned
exclusive value into header segments and the menu. each hook writes its slot in a layout effect and
clears its own value as it unmounts; the shell subscribes in a layout effect
and so re-renders before paint. Other descendants read only the published
`resourceRef`, through `usePaneSubject`. The body's mount is the publication and its
unmount the withdrawal: there are no route or source keys, registries, prunes
or equality checks. The last writer of a slot wins (the exclusive publishers,
`PagePaneBody` and the imports list, hand over within one commit). The store
lives exactly as long as the body: when the body remounts (`paneMountKey`
changes) `PaneShell` creates a fresh store in the same render, so the new route
never shows the previous body's chrome, even while the new body suspends (a
React commit that holds a suspended lazy body can delay the shell's follow-up
render past a paint). A body that stays mounted across an in-place navigation
republishes in the same commit. Find's results and the Companion's return
focus live in the store too, so they end with the body. A body that passes a fresh object
republishes on every render, which re-renders the shell and each `usePaneSubject`
reader (the republish passes through null); hot publishers (media,
`Librarian`) memoize theirs.
There is no route-level chrome descriptor, body-mode inference, or ambient title
override.

`refresh` publishes one source-fenced, abortable, awaitable owner operation.
`PaneShell` owns the refresh descriptor, mobile top-edge pull gesture, progress,
and announcement; both activation paths invoke the same fenced operation. The
pane owner resolves only after its canonical first page is installed. Only the
explicitly supported finite panes publish it (authors,
librarian, librarian settings, lectern, libraries, library, podcasts,
podcast). refresh never
reloads the route or polls for completion, and the gesture is never its only
path.

`PaneShell` composes identity, supported views/sections, navigation and query above
its existing content scrollport (`auto minmax(0, 1fr)`). controls stay stationary;
readers keep their own document viewport and collection return anchors stay in
`.routeContent`. the header and controls stand on the canvas. the lowest visible
chrome surface draws a hairline when its active scrollport has content above.
standard panes use their body. document readers use their text or pdf
scrollport, and the librarian uses its transcript or search list. the atlas has
no vertical offset. loading/failed reader states do not publish scroll. companion
headers retain their own rule and the solar keeps its header vine. a brushed
strip chip lights the addressed pane's foot at rest. canvas dragging begins only in the identity header's
noninteractive region. controls and option labels never drag the canvas.

`query` is `Collation {collation}` or `Find {session}`. absence means unsupported;
a null find controller means the promised source is not ready. bodies publish
words, dimensions, order and reset through `usePaneChrome`; they own urls, read
keys, timing and list meaning. `lib/panes/collation.ts` owns the contract and word
derivation. reset clears words, dimensions and order, never the view, and exists
only while a dimension or order is off its default.

every selected value must name a published option or order way. `One` uses null
for rest; `Many` uses an empty array. an optional `restCount` supplies the total
when a pane can count it. `Span.unit` names its step controls, and `backward` and
`forward` state whether each step is allowed; unavailable steps remain focusable.
the body supplies the displayed date, optional return-to-now command and native
date-input value/bound, so the shell knows no calendar or url semantics.

`PaneShell` draws views/sections and `CollationLine` on one wrapping canvas row. the tabs retain their own short rail.
only the tab scroller scrolls horizontally. dimensions and order use
`PickerSurface` and collection listboxes; a single choice closes, multiple choices
stay open. reasons block inclusion, not removal of an already-selected multiple
choice. asides hold finders or read state outside listbox markup. withdrawal and
reset leave focus on a surviving row control, else pane chrome.

`QueryField` owns the bare input, reserved clear slot, caret line, parts and
notice. submitted words use a native search form; other words keep their own
key handling. local fields open through `Pane.Search`, bare `/` outside editable targets,
or the header magnifier. each opens, focuses and selects. standing, filled and
explicitly opened fields survive blur. `requestOpen` opens and latches the field for
the current source while an entry delivery is pending; the body’s input ref claims
and focuses it. `onClear` receives `Clear` or `Close` so a body can preserve that
intent across a source change. clear retains focus; close clears and
returns to the opener or pane chrome. escape belongs first to an open picker,
then the body handler, then clears text, then closes an empty non-standing field.
reopening from inside the field preserves its opener. a picker word withdrawn
after selection restores focus to a surviving row control if it still held focus.
browse submits on enter; search retains its settle timing. `Refused` notices
describe and invalidate the input; `Ready` notices inform. `PaneFilterRowsStatus`
keeps its description and 400ms local-query announcement; views, dimensions and
order are silent.

phone views and dimensions start folded behind the header statement: the
non-default view, lit words and count, or the current view when otherwise empty.
unfolding reveals the line and field; filled and standing fields survive folding.
settings sections remain visible. phone more supplies the field command; desktop
supplies the magnifier. find keeps its one-escape close and transient companion
results; close returns to its opener or pane chrome. only visible find holds
reader chrome; visit retirement ends disclosures.
reader reflow owns passage continuity when find changes the control height.

`usePaneFilterRows` captures its committed source and query in the existing
per-visit memento. pane back/forward restores that query before list and scroll
restoration; a fresh visit starts empty, and a query applies only to its captured
source. this memory lasts only while the visit remains reachable and never
enters browser storage.

clear and reset preserve a live focus target; chip removal uses the surviving
neighbour/input. options escape collapses only options, preserving selections.
ordinary input escape clears nonempty text; find escape clears and collapses at
every width. clearing its input alone leaves find open. closing stays at the
shown passage and returns focus to pane chrome or its surviving landmark,
without scrolling; returning to the held reading position is a separate command.
only the active capable pane consumes `Pane.Search` (cmd/ctrl+f); existing
interaction overlays win and unsupported/resolving panes retain native find.
find publishes `find in document…` in overflow at every width. that command and
the shortcut open or refocus the input and select its text; neither toggles find
closed nor opens results. the command is disabled while its source is unavailable.
menu dismissal leaves focus transfer to find. permanent query fields have no
duplicate menu entry. source identity is
`paneSourceKey(runtime)` (`visitId:routeId:pathname`), excluding query/hash.

`usePaneFilterRows` owns source-local text and honest complete/partial/failed
status for local rows. shared lists expose only current-key rows and metadata;
same-key refresh retains usable data. `useCollectionReadFeedback` owns only
continuation failure recovery and a single outcome after an announced active
initial wait, bound to `list.requestedKey` so restoring another ready query
retires the abandoned wait. its notice is literal null when quiet; mount its persistent live
node outside optional footer/state wrappers so hidden speech creates no gap.
initial/refresh errors remain with their feature owner. inactive/abandoned waits
retire without replay; restored-ready mounts and passive traversal stay silent.
`useFind` supplies the pane's mounted `FindSession`: a nullable source-ready
controller and a clear command that remains effective through source replacement.
the shell owns disclosure/results; clear preserves find preferences and the
reader's held return origin. [reader implementation](reader-implementation.md)
owns scope, computation, navigation supersession and painting. `FindBar` adapts
`QueryField`: idle is silent, complete counts are compact, and partial/failure
details stay explicit. position and steps precede pressed case, word and scope
words, followed by `results` and `close`. failures supply a notice with retry;
the companion's transient tab is the lowercase word `search results`. results opens its existing companion presentation and never
toggles it closed. one persistent status region supplies full descriptions.
retry transfers focus before its control disappears; companion results remain
transient. `useFind` owns find movement and cancellation; the shell owns
disclosure/focus, and the shared field primitives own ordinary text editing and
keyboard behavior.
the chrome's canonical resource identity is `resourceRef?: CanonicalResourceRef`.
[the visual system](visual-system.md) owns field sizing, wrapping and
picker presentation. historical #628 browser/dom and native zoom observations
make no spoken assistive-technology claim.

a resource pane publishes its canonical `resourceRef`
(`CanonicalResourceRef`) and explicit inline `resourceActions` subject.
`PaneShell` composes its pane commands and the body's
`menuActions` through `ContextualActionMenu`; the canonical resource
descriptors are one ordered contiguous suffix
([resource-action owner](resource-actions.md)). Membership, current verb,
order, and danger-last come from the server's verbs, read when the menu opens;
a pane's own subject omits open and fork
([target activation](#target-activation) rule 3). Pane bodies never build
resource action arrays. Both header projections render inside the pane, so a
menu defect breaks only that pane.

podcast discovery headers additionally publish their current explicit podcast
subject through `resourceActions`; their immediate menu shares the shortcut
projectors. canonical headers retain prepared resource menus. `resourceActions`
also carries media subjects; it replaces the former media-only chrome slot.
the host owns compact promotion and original-control/more/pane focus recovery.

A delete settles panes after the command succeeds: the active pane on the
deleted ref adopts its collection and other panes on it close; they are not
offered in recently closed, which holds closes only. A failed or lost
response reports the command error and leaves the view for refresh; the browser
neither retries the delete nor reads a commit witness.

`primaryAction` is one link or command descriptor with a required decorative
icon. `PaneShell` binds workspace activation; `SurfaceHeader` owns its icon-only
ghost button or native anchor, accessible name, tooltip, projected state and
disabled explanation. libraries publish `new library` and an
individual library `add content`, drawn `Add`. the register publishes `New page` with
that same sign. podcasts `browse podcasts`, drawn
`Browse`. existing menu entries reuse those descriptors; `Libraries.Create`
exists only as the primary action, independent of list loading, filtering and
invalid views. native anchors retain modified-click behavior; commands receive
their actual invoking button. query controls contain no primary action.

libraries creation is a pane-owned dialog. its immutable id/name survives
uncertainty in visit memory; close relinquishes automatic opening without
canceling the write. acknowledged foreground creation opens in its origin;
later completion offers explicit open. pane back restores filter/sort/position.
`usePaneVisitDataWriter` records or clears the attempt synchronously against the
latest committed visit key before navigation can unmount the body.

desktop and mobile headers order back/forward, identity, optional primary action,
the shared media action group when published,
optional passive subscription status, exactly one more trigger when contextual
commands exist, and the optional typed companion action. identity yields width;
controls retain whole targets. authored page and note panes keep the editor and
its feedback on the paper. the shell names the pane with
`paneHeaderAccessibleName`. its single semantic heading retains its untruncated
label and yields visually while the paper's title is in view. focused titles use ink, other panes
muted ink. press and study use regular weight. solar keeps its display weight.
at primary-pane widths up to 479px, media shortcuts
move into the existing more menu; history, identity, more and inspector stay in
one line. the fixed mobile header uses the same viewport threshold outside the
desktop containment boundary. search/return, refresh, route share,
published view commands, and canonical resource actions appear in that order;
empty groups disappear. Route Share is omitted for a resource pane because its
canonical plan owns Share. A single marker on More represents hidden status.
Owner separation never creates a second trigger.

the overflow control uses `OverflowMenuButton`: 32px desktop, at least 44px with a
coarse pointer, and 48px in the mobile bar. its glyph and open/disabled/focus
paint belong to the [visual system](visual-system.md#overflow-buttons).
for overflow, headers own only placement and the decorative status marker. the
menu retains its existing commands, composition, refs and focus policy.

every primary header starts with `--pane-chrome-header-height`; compact media
commands move into overflow instead of adding an action row. desktop, coarse-pointer
and mobile controls retain 32px, 44px and 48px shared-control targets. mobile
headers can grow naturally. expanded note content is capped at the lesser of
20rem and half the available pane height, then scrolls internally. that budget
excludes stationary controls and actual occlusions, not the expanding content;
android's resized viewport does not subtract its keyboard again. the viewport
owner measures stationary frames
and places controls with `--mobile-controls-top`; `--mobile-pane-content-offset`
publishes their shown envelope in each content surface, measured at that surface's
top. a document-mode route consumes it exactly once: whatever stands at the body's
top takes it as padding, and anything stacked below inherits `0px`. media's
`.strip` (the downloaded-copy switch, a refresh failure) does this for the
surface beneath it. reader ports measure their own `--reader-content-inset-top`,
so they need no reset. routes reserve no extra
media action row. hidden reader chrome follows the measured overlay contract,
not a permanent header reservation. the content row explicitly occupies grid row two, the declared fill row,
so loading content cannot determine scrollport height. reader composition is
selected from the active route before publication loading; mounting a reader
does not change layout.

the typed companion action remains separate. `PaneShell` derives it
(`companionAction` in `Companion.tsx`) iff the body publishes a Companion, and
it is the only source of its name and sign (both `Inspector`) and disclosure
state. both headers render its decorative 20px glyph with the stable accessible
name `Inspector`. both projections use the shared icon-only ghost `Button` and
header density. its open state is visually distinct and
announced through `aria-expanded`; `aria-controls` names the mounted region
while open. the shared text-only `Tooltip` shows the projected
`Show inspector`/`Hide inspector` command copy on mouse/pen hover or keyboard
focus, including mobile keyboard use. it preserves button focus and ordinary
commands; touch only activates the inspector. its lifecycle and passive overlay
contract live in [overlays](overlays.md).

`ContextualActionMenu` projects every remaining command through the existing
`ActionMenu` in desktop and mobile chrome. hosted `ReaderNavigation` presents a
running head inside the desktop reader frame, and in `PaneChrome.navigation` on
the phone, where it retreats with shell controls. it shows canonical section
navigation for structured text, or page entry/navigation/zoom for a ready pdf.
without a sectioned document or pdf page state the host publishes nothing.
the running head keeps one row at every width; queries keep their own wrapping
contract. the journal instead publishes its running date in pane navigation at
every width. it yields while the active day's own heading is visible, including
the band's date when today's leaf lends its menu there. [reader implementation](reader-implementation.md) owns its controls,
measure, inspection semantics and responsive disclosure.

`PaneHeaderIdentity` owns the single route-level `h1` for every pane kind. Body
outlines start at `h2`, and imported reader headings are projected beneath the
chrome heading. Each pane landmark is named from the exact title plus its
optional context, never from a count or date. pending support metadata is marked
`aria-busy`; title loading uses the shared projection's non-empty copy.
`WorkspaceHost` projects the active pane's title as the browser document title
`Title · Nexus`; workspace state always has a visible active pane. inactive
panes never write it. the
route-scoped error boundary wraps the whole `PaneShell` (runtime, chrome, body
and Companion), so one pane failure cannot replace its siblings or the
workspace; it reserves the primary width, or the full canvas when maximized.
it resets on every new visit (`paneId:visitId:routeKey`), so Back retries. a
failed pane with history offers "go back" (after "reload app" for a module
load failure; a stale build offers only its reload), which asks the loss guard
like any Back and then focuses the pane's chrome (desktop) or landmark (phone).
on a phone a failed pane shows no top bar.

Activation from the strip or the adjacent-pane keys focuses the pane chrome
(desktop) or landmark (mobile); on mobile a newly active pane takes focus into
its landmark, except an appended note that keeps its editor. A desktop↔mobile
flip moves focus only when the focused element went away (focus on the body):
a focused editor, find, filter or collection input keeps focus and the soft
keyboard. an active interaction owner retains focus when one of its commands
changes the workspace selection.
removed shortcut recovery runs before the host's generic breakpoint fallback,
so a surviving more control keeps focus. the host rechecks for lost focus before
choosing the pane landmark.

pointer or focus entry physically inside a visible pane synchronizes active
ownership from the live store, preserving the reached control and suppressing
canvas reveal. react events from a portaled menu or modal do not count as pane
entry. a newer focus/pointer action or interaction owner cancels delayed host
focus. strip management retains strip focus; its contract lives in
[panes](panes.md).

### mobile reader chrome

`lib/mobileShell/chrome.tsx` owns one visibility target for the hosted reader's
top bar, active pane controls, player footer and nexus button. `useMobileChromeSurface` registers
those roots; the controller alone writes `inert`,
`data-mobile-chrome-visibility` (`Shown`/`Hidden`) and
`data-mobile-chrome-motion` (`Animated`/`Instant`). `lib/mobileShell/chrome.css`
owns interpolation: `--duration-base`, `--ease-snap`, an 8px retreat and opacity.
each surface supplies its travel direction. hiding makes the
roots inert immediately and defers `visibility:hidden` until the fade ends;
showing restores interactivity immediately. reversal starts at the current
visual values. reduced motion and command focus reveal instantly. the hosted mobile reader uses a stable canvas inside platform protection. header,
controls, player and nexus occupy overlays; hiding removes their paint and input
without changing document extent or position. stationary frames supply shown
geometry independently of animated visibility. ordinary panes retain their flow
composition. the player registers its moving inner footer and stable outer frame
through every runtime state and reader retreat.
chrome alone owns the footer's inertness; local keyboard/sheet suppression owns
the outer slot. desktop anchored player pickers leave the footer interactive.
the player drawer uses the shared sheet's native handle button; playback and
chapters are mutually exclusive inline regions inside its existing body.
`MobileSheet` accepts either `handleLabel` or `renderHeader`, never both.
its captured header drag uses sticky 8px tap slop and a 96px downward dismissal
threshold. moved/cancelled gestures suppress only their own click; every exit
uses the same dismissal guard. default title/close and custom headers retain
their existing behavior.

the text/pdf scrollport registers through `ReaderHost.scrollport`; the hosted
media pane composes chrome and viewport `registerReaderScrollport` capabilities.
the viewport registry gates local reader geometry by the active route-owned
`data-reader-composition` marker, including breakpoint and active-pane changes. the newest mobile registration
accepts taps; desktop has no driver. fresh reader entry, pane return and viewport
breakpoint changes start shown. scrolling, reflow and same-mounted reader
navigation preserve the target. a new chrome surface inherits it immediately.
reader disposal restores the surrounding shell.

`readerTap.ts` admits a trusted, primary, unmodified completed pointer sequence
and its native click, within 8 css px. selection and overlay ownership are
sampled before light-dismiss; interactive targets and consumed clicks retain
their actions. reader-owned focusable reading surfaces mark
`data-reader-input-boundary`; the bounded interactive-target check still excludes
their links and controls. pdf text layers retain native keyboard focus.
semantic handlers finish before the toggle decision. browser
momentum-stop suppression, pan, pinch and context menus produce no toggle.
completed presses await their own pointer's native click, even when later
presses arrive first. cancellation retires only its pointer; unmatched numeric
ids retire on reuse, context menu, blur or reader disposal.
there is no scroll visibility policy, tween or visibility persistence.

`hold()` synchronously shows controls and returns an idempotent release. the
last release leaves shown. find and menus use `useMobileChromeHold`; reader
positioning owns no chrome hold. `focusPaneChrome` reveals synchronously and
focuses More, otherwise the pane landmark, next frame. hiding transfers focus
from a chrome control to the existing pane landmark with `preventScroll`.

`useMobileChromeState()` publishes `Shown`, `Hidden`, `Held`, or `null` for no
mobile reader. one stable native recovery button sits before the top bar,
outside every inert root. its exact action is “hide reader controls” or “show
reader controls”, with `aria-expanded`; `Held` disables hide. it stays visually
clipped until keyboard focus, when it shows the full label above the bar inside
the safe insets. accessibility navigation can discover it in either state.

the phone's top bar is the active pane's own header: `PaneShell` renders
`SurfaceHeader` in its `Mobile` projection (back, forward, identity, More,
Inspector, after the recovery button) at the same react tree position as desktop,
inside `.chromeFrame` before the separate controls surface. on mobile,
`.primaryContentRow` owns inline-size containment so the header remains fixed to
the viewport. mobile header and controls retain separate stationary measurements;
desktop measures the complete chrome frame. nothing publishes chrome out of a pane, so the bar's
links, defects and focus stay with that pane; its More trigger, when present,
carries `data-pane-chrome-focus`, and every chrome focus path falls back to the
pane landmark without it.

`usePaneCanvas.subscribeSpans(listener)` immediately supplies the whole readonly
map of visible pane-wrap fractions, including companions. the existing scheduled
measure reads all rects before publishing, only in canvas mode; hidden/off-screen
wraps are absent. changes of at least 0.001 and every mode transition notify.
the strip writes bracket fractions directly to chip tokens without react state
per frame; maximized mode clears other brackets and gives the active chip one
full span. intersection sets independently retain presentation/feedback ownership.
reciprocal chip/header brushing is dom-only, with no workspace persistence.

## Companion

A pane's Companion is its one secondary region: the durable Inspector tabs the
body publishes (`usePaneCompanion`) plus Find's transient `search results` tab.
`Companion.tsx` renders the committed `Column`, `Sheet` or `FullScreen` presentation and owns
every companion command (`createCompanionController`, exposed to bodies as the runtime's
`requestSecondarySurface(id | null)`, `closeSecondaryPane` and
`toggleSecondaryPane`, the inspector action's toggle, and `revealPrimary`).
the shared `MobileFullScreenTask` on mobile and `MobileSheet` on constrained
desktop retain the overlay stack's modal, keyboard and back contracts. their
region id is also their interaction scope. `Companion` owns identity, tabs and
bodies; its close uses the frame's dismissal request. full-screen identity uses
the resolved pane title even without a canonical resource ref; only the resource
menu requires that ref. mobile keeps the direct inspector button at every width.

multiple surfaces use lowercase word tabs, without glyphs, on an inset hairline.
the column header takes `--pane-chrome-header-height`, aligning its support line
with the pane header, and centres close; the sheet keeps its height. full screen
has identity followed by a 48px tab row. one surface is a plain solo title,
without tablist/tabpanel roles, and full screen omits its second row entirely.

`PaneShell` commits presentation: mobile uses a full-screen task; ordinary desktop uses a
column; maximized desktop uses a column only when measured content width fits
320 px of primary content, the reader rail and the 280 px companion minimum.
an unmeasured maximized width retains presentation. transitions wait while
another interaction owner is active, with a live ownership check before commit.
the effective width limit is `max(280, min(720, contentWidth - 320 - railWidth))`
when maximized, otherwise 720 px. rendering never overwrites the stored preference.

one companion-owned portal host moves between column, sheet and full-screen slots.
each destination supplies its actual `OverlayContext`, preserving local drafts
and dom identity while closed child layers bind to their current parent on
admission. presentation changes retain the active body; close and tab switches
keep their existing body lifetimes. new modal admission waits for other owners;
an admitted modal stays mounted under covering overlays and retires when closed
or its pane becomes effectively hidden.
relocation captures focus before removing the old host/header. the column
restores it after replacement refs commit; modal admission prefers a live retained
body control before its selected-tab/close default. another owner or deliberate
focus move takes precedence.

The durable state is the store's `pane.secondary`
(`{id, groupId, activeSurfaceId, widthPx, visibility}`), persisted; the runtime
fact `secondaryPane` is that record unchanged. a control patches the primary pane and
companion id it was rendered for. a delayed drag is ignored while a different
companion occupies that pane.
A command acts only on a surface
the pane publishes now. Restoring a workspace and publishing a Companion never
change durable visibility or the remembered tab: while the remembered tab is
unpublished (reader contents before its read lands) the companion shows the
default without rewriting the tab, so a later publication brings it back. Only
the Inspector toggle, a tab, ✕/Esc and explicit requests (a target's
`secondaryActivation`, the media `g` keys, the imports selection) open, retarget
or close it. one width law serves all groups: `companionWidthPx` clamps
`round(stored ?? 360)` to 280–720, in the store's writes and at render.

accepted departure captures `{secondary}` under the private session visit key
`Workspace.Companion`. back/forward atomically restores the compatible captured
value, including null. forks do not copy it; normal visit pruning retires it.
only the current `pane.secondary` is durable across reload. librarian publishes
`librarian-references` in `librarian-inspector` and starts closed. shell-owned
presentation context includes the primary body and its companion portal, so the
body can choose inline or column figures without duplicating breakpoint rules.

Find's results are this pane's transient tab, never persisted
(`results: {expanded, widthPx}` in the pane store): FindBar's Results shows
them over whatever the durable Companion was doing; picking a durable tab ends
them and selects that tab. column result close, closing Find or leaving the source
ends results and restores the durable presentation. explicit covering close/back
ends results and collapses durable visibility, retaining query and remembered tab.
their width is the durable record's when one exists. a covering result preview hides it while
the results live on. a single published surface, including find alone, uses the solo-title contract.

The region id is `paneSecondaryRegionId(paneId)` (`pane-<id>-companion`) for
all groups; the Inspector's disclosure names it only while it is open.
A command opening the desktop column (the record turning visible or changing
group, Find's results expanding) scrolls it into the canvas so its ✕ is
reachable; a restore, a late publication or a breakpoint round trip never moves
the canvas.
covering close names the task: `close inspector`, or `close search results` when
there is no durable companion. a fresh media companion prefers connections;
tab order and remembered/explicit selection remain independent of that default.
`revealPrimary({focusTarget})` closes a covering companion and transfers focus
after modality releases; a column stays open and uses guarded source focus.
column close returns focus to its opener or explicit destination, else pane
chrome. a covering frame initially focuses its selected tab and returns without scrolling
to a live external opener, else the pane landmark. promotion records the live
external opener; demotion retains inspector focus on the same connected control,
else its selected tab. a hidden pane and another interaction owner take precedence
over these repairs.

## Browse And Preview Panes

Browse is a standard section pane at `/browse`; Preview is a standard resource
pane at `/browse/preview`. Both use `PaneShell` as their vertical scroll owner.
The Browse visit identity is the exact normalized `q`, `kind`, `source`, and
`sort` query. each kind/source section uses the shared server list with its own
stable pane-visit key. external candidate identity is its top-level sealed target,
which survives resolution into an owned resource; nexus candidates use their
resource identity. accepted pages publish immediately, then continue in
source order while the pane is active and the document visible. one provider
failure stops only its section and retains its rows. the parent aggregates loaded
counts and section status. its route-owned memento captures committed pages and
cursors with focus and scroll, so back restores the accepted snapshot; unfinished
sections resume when eligible.

Preview identity is its sealed discovery target. It re-resolves provider truth,
publishes a matching-visit title hint and a source credit plus an
explicit acquisition action, but no
canonical resource target before acquisition. Open/reload/play/leave Preview
writes no Media, subscription, Library entry, job, progress, completion, or
activity fact. Successful Add or Subscribe replaces Preview with the canonical
owned pane; failure leaves Preview and its staged destination choices intact.

empty browse presents its retained curated publication. submitting nonempty
search pushes a separate browse visit. clearing returns to the preceding empty
browse visit when present; clearing a direct search opens an empty browse visit.
the shared pane memento therefore restores feed order, rationales and scroll.
search refinements replace only the search visit. explicit refresh alone adopts
a later curated publication.

browse publishes its submitted query and inline facets as stationary query controls. its form
retains draft/commit semantics; the shared list owns section continuation.
preview keeps its resource controls and publishes no query capability.

## Target Activation

The workspace owns cross-pane product-target activation through
`activateWorkspaceTarget`. Callers provide an href, a semantic disposition and
an optional label hint or inspector surface; they never choose a pane or invoke
pane creation directly.

- `Follow`: activate an exact match; otherwise push the target in the origin
  pane.
- `Fork`: always create and activate a fresh pane immediately after the origin.

ordinary destination opening uses `Follow`; shifted activation uses `Fork`.
explicit open-in-new-pane actions also use `Fork`. fork affordances follow these
rules:

1. a menu offers verbs on its own subject. adjacent pages are not the pane
   menu's subject.
2. no menu or trigger exists only to carry a fork.
3. a menu inside a pane never offers to open the pane's own subject:
   `ContextualActionMenu` omits `Open` and `OpenInNewPane` when its resource is
   the subject the pane's body publishes (`PaneChrome.resourceRef`, read through
   `usePaneSubject`), not the route's ref, which author and daily routes lack.
4. a fork is shift on the visible control. pointer-visible help discloses it
   with `NEW_PANE_HINT`; keyboard-only help (nexus, the pane strip) names
   shift+enter.
5. exception: a multi-verb row menu on a coarse pointer may offer
   `open in new pane` (`Row.OpenInNewPane`), because shift does not exist there;
   resource menus with no displayed activation, unless their resource is the
   pane's own, keep the server `OpenInNewPane`.

materialising an already placed provisional view replaces that view without
another opening.
acquisition uses `originHistory: "replace"` for its already-placed preview:
only a `NavigatedOrigin` landing replaces the origin visit instead of pushing.
matching existing panes retain their navigation history; `Fork` starts independently. an offered result
is a fresh opening and never inherits this replacement request.

identity is resource plus material view: arrival parameters and fragments do not
defeat reuse; collection filters and sorts still distinguish views. an explicit
chat `leaf` matches that endpoint. bare/message-only chat targets preserve the
chosen pane's endpoint; a new untargeted view seeds from the last admitted send.
with duplicate
matches, selection is origin first, then the first visible match, then the first
minimized match. a different arrival href pushes in the selected pane; repeating
the same target still delivers a new activation. An unsupported
href opens the unsupported pane instead of throwing; it has the standard section
header, so its pane Back and Forward work like any route's. A requested inspector
surface is attached in the same commit (when the route offers its group); if the
body never publishes that surface, the host shows its publication's default.

there is no pane-count cap or eviction. activation commits directly; close and
minimize return the exact committed `{paneId, visitId}` selection. nexus absorbs
only its own close selection into its navigation baseline;
outside navigation or target activation dismisses it, including activation of
the current target. root pane results expose direct close;
held enter cannot close surviving rows repeatedly. its inline open-pane list
and recently-closed recovery work at every pane count.

`/daily/{date}` identifies a journal visit; `/pages/{id}` identifies a standalone
page. explicit daily activation supplies `RevealDailyDate` unless a more specific
entry exists. the delivered visit supplies its date; same-route activation
reveals again, while back/resume restore that visit's saved eye line. passive
scrolling and sequential day movement create no history.

Accepted activation may carry one pane-entry delivery addressed to the chosen
pane and the exact visit the target lands on (`WorkspacePaneEntry`: a page's new
empty row or one of its notes, a typed `InspectSource` target, or a resource menu's edit: page title, note body,
highlight colour, note, bounds or delete); the store mints its activation id. The
pane body reads its entry and acts only once ready. commands claim before acting
and act only when `claim` returned true (the one call that removed it). source
inspection persists its pending target in visit data BEFORE claiming, so an
unmount cannot lose it; the destination owns resolution, positioning and paint.
ready but unable to serve a command (the subject is gone), it claims and
says so through shared feedback; it owns every outcome. a newer entry supersedes
the pane's previous delivery; a commit that changes its visit drops that delivery.
focus-only brief entry cancellation is defined below; other entries do not expire
otherwise. source arrivals also cancel
on source replacement. focus requires an active destination and no intervening
user interaction; a background arrival can paint without taking focus.

`FocusReadingBrief` opens the reading brief at `/settings/librarian` without carrying
text or a return url. the librarian's ordinary edit command pushes settings in
its originating pane, even when another settings pane exists; explicit new-pane
gestures use `Fork`. back restores the source visit and its retained draft and
position. save stays in settings. ordinary settings entry, history travel and
reload create no brief-focus intent.

the brief entry shares the destination's pending focus request. claiming consumes
both atomically; canceled focus, departure, deactivation, replacement or a new
generic activation retires the entry. the host yields its chrome focus until the
enabled field claims. after shell scrollport registration, the field requests
anchor reveal without deferred focus, then focuses synchronously with
`preventScroll`. it neither selects all text nor owns a second focus lifetime.

`ComposeChat {text}` delivers a transient draft to the librarian. the launcher
asks before replacing the destination's draft. the store retains the accepted
text in visit memory until the composer adopts it. browser history carries the
query-free librarian address.

`FocusPageField` delivers focus. unnamed creation opens the title at
`/pages/new`. named creation commits a fresh page locally, then opens its
canonical address at the first writing line. focusing that line creates no
child. if navigation is declined or attention moves before the commit returns,
the receipt offers `open page` for the committed id.

`activateWorkspacePane` selects an exact pane or forks its current visit; missing
panes return null. `goBackPane`/`goForwardPane` require a disposition: `Follow`
traverses the exact adjacent occurrence; `Fork` peeks without changing either
source stack. named forks insert after the named pane, preserving minimization.
all forks create fresh pane/visit ids, empty history, default width and no inspector.

history traversal may carry an explicit pane entry. admission, the visit move
and that entry's delivery commit together: `Follow` addresses the restored visit;
`Fork` addresses the new fork, leaving both source stacks intact. without an
explicit entry, ordinary history retains its `InspectSource` restoration.
explicit entries use the same claim, authored-seed ownership and replacement
rules as target activation. clearing librarian search returns to its origin with
an empty `FocusLibrarianSearch`; closing returns without a focus entry.

named/history forks copy only shell scroll/eye-line (without keyboard focus) and
`Reader.InspectionView` from the exact visit/route key. authored data, drafts and
pending commands retain their owners. generic href forks carry a fresh target.
`InspectSource.purpose` is required: `Open` invalidates old arrival presentation;
on mobile it dismisses a covering companion except for evidence-item arrivals.
`RestoreVisit` retains the restored companion and waits for destination validation
of its copied view. a valid view
wins even over an obsolete locator; absent/obsolete views inspect the canonical
href; failed restoration refuses visibly. admission precedes capture/copy/delivery
and one focused commit. refusal changes no workspace state or presentation.
canonical source hrefs and their single parser cover current resources, captured
quote messages, citation edges and saved retrieval ids. native tab, copy, reload
and in-app activation identify the same target. see [resource references](resource-references.md).

`lib/panes/openResult.ts` owns delayed landing for create/lookup consumers and
the shared `readForNavigation` attention check for those results.
the feature retains its mutation id, inputs and sticky opening intent. landing
requires the captured account, pane/visit, foreground generation, overlay owner
and no subsequent trusted input (including wheel). its initiating layer may remain;
a closing transient may expose only its captured underlying owner. a competing
layer, user back or modal dismissal revokes authority. departure revokes placement,
never the write.
`readForNavigation` returns `Aborted` for account departure, admitting no feedback;
otherwise it returns the read value and whether it still owns attention. callers
act on that result immediately, without another await. read errors propagate;
the helper always removes its input listeners.
superseded success offers its exact result. that action captures a fresh origin
and intent; ordinary offered open follows. result offers are session-local.
targets, surfaces and entries travel through one workspace commit; the workspace
owns destination focus, including exact named-pane selection. the palette keeps
its local handoff only for reopening closed panes. delayed offers inherit neither
automatic create/send placement nor obsolete source discard owners.
add's media and import controls share one accepted-source lookup and busy id.
the durable attempt is read once before placement: a settled media target uses
its resolved media id; an unsettled target keeps the exact attempt selector on
that resolved id. native media links retain their durable href. the opening
gesture owns intent; shifted dismissal confirmation can upgrade it to `Fork`,
and ordinary confirmation cannot downgrade it.
the store's nonpersisted `foregroundGeneration` advances synchronously on active
pane, visit or resolved source replacement; same-source query/hash refinement
does not advance it. leaving and returning cannot regain an earlier token.

Pane Find movement is inspection, not pane navigation. reader Find consumes the
shared mounted-reader navigation owner: its origin survives closing Find and
ordinary input, and only verified return or explicit adoption ends inspection.
previews write no pane history entry. named result rows also carry pure
canonical hrefs: ordinary activation reveals locally, shift opens independently.
`activate(row)` and `targetHref(row)` validate the captured computation/source;
stale rows never dispatch. local sheets close after successful reveal; fork
sheets close only after workspace admission.

`lib/ui/targetActivation.ts` is the pure gesture classifier;
`lib/panes/targetLinkActivation.ts` binds it to a complete workspace target.
shift-click and shift-enter create one fresh, focused pane after the origin,
including an already-open/current target. plain activation uses `Follow`.
`onDefault` is only for same-source local inspection or materialising an already
placed provisional view; it cannot choose placement. owned repeated enter is
consumed; composition on destination controls is inert and multiline shift-enter
remains editor-owned. normal anchors use scoped pane/queue/metadata capture;
rich targets bind both handlers and bypass capture. global controls capture the
active origin at activation. accepted modal openings close and suppress trigger
return-focus; cancelled or unavailable openings keep their presenter open. Meta/Ctrl/Alt,
middle-click, downloads, external links, `_blank`, fragments, browser-owned
paths and already-prevented events remain browser- or route-owned. Browser-owned
paths are `/` (the workspace entry) and what Next serves outside the catch-all
(app pages and handlers such as `/login`, `/account`, `/auth`, `/s`, `/api`;
metadata files; `public/`; `/_next`). Every other path is a pane's, so a stale
link follows in its pane to the unsupported pane instead of reloading the
document. only an explicit semantic `data-pane-label-hint` supplies an anchor's
title hint; menu text is never inferred as identity.

`activateResource` passes the canonical resource href to the workspace. the store
derives its `InspectSource` arrival from that href in the same activation commit.

every semantic target activation commits one transient pane/visit focus request.
`WorkspaceHost` waits for the initiating overlay to close, then focuses chrome or
the mobile landmark,
unless the destination entry already focused its editor/source. intervening
input, foreground/visit change or closure cancels it. the request is never saved.
claims compare the exact request object, so an earlier activation cannot clear a
newer request for the same pane and visit.
ordinary rail activation claims its request so the surviving rail link keeps
focus. an unchanged account-menu destination also claims before restoring its
trigger; a changed destination uses the host's handoff.
the host, source arrival and delayed-result owner share the native input rule:
modifier keys and consumed enter repeats preserve attention; real editor input
and composition relinquish it.

librarian arrivals name a message in the account timeline. message selectors do
not change the append destination or material view identity. there is no mutable
reply endpoint; successful sends reveal the latest bounded window.

## Recently Closed Panes

The store keeps a page-lifetime, newest-first stack of at most five closed panes
(`{pane, index}`, the inspector inside the pane) outside the persisted state.
closing the active pane selects the right stored-visible neighbour, else the
left; if only minimized panes remain, it restores the nearest survivor. closing
the last pane creates a fresh lectern pane. closing an inactive pane preserves
activation. restore reinserts at the clamped former index, visible and active,
keeping its inspector while the route still offers its group. reload clears the
stack. minimize preserves one stored-visible pane and uses the same right/left
selection order. close and minimize return the committed pane/visit selection
so callers need not repeat that policy; close returns null when refused.

## unsaved work

`lib/unsavedWork.tsx` owns one account-scoped memory registry. feature owners
supply `id`, lifetime scope, live risk read and subscription; the registry holds
no text or request bytes. risk separates changed input, unconfirmed requests and
unfinished browser work. existing content compares against its acknowledged or
loaded value; new input compares against canonical empty. rich-only content and
deletion to empty count; search and model choice alone do not.

workspace commands build and trim a prospective state, compute lost pane/visit
owners, then ask one synchronous browser-native confirmation. only approval may
capture mementos, retire owners, deliver entries, commit, dismiss the source or
move focus. activation returns `Cancelled`; navigate/back/forward return
`committed | unchanged | cancelled`. cancelled gestures are consumed. retained
history and mobile remounts keep owners and do not prompt. recently closed panes
restore navigation without discarded authored input.

the same registry conditionally installs `beforeunload` and answers the android
shell's cancelable `nexus:request-exit` event. false or suppressed confirmation
refuses loss. browser-owned unload text and controls are intentional. uncommitted
memory-only input can still be lost to process death or tab discard. locally
committed writing is durable and pending sync alone never requires a loss warning;
[notes](notes.md#merge-and-local-commit) owns that acceptance boundary.
canonical deletion is applied independently: refusal of later pane removal keeps
unavailable changed input copyable and cannot undo the deletion.

elective signout asks before purge/session mutation, makes the document inert
while pending, then arms a one-shot immediately before form submission. the first
unload consumes it; observable failure or `pageshow` restores protection.
forced account teardown remains unconditional and fences old callbacks.

## Mobile Viewport And Bottom Geometry

`globals.css` alone adapts platform insets to `--viewport-safe-{top,right,bottom,left}`.
`readMobileCssLength` resolves those tokens to css pixels. the route owner derives
mobile reader composition from the active route's `returnKind === "Reader"`;
the pane and global player consume the same value. reader composition excludes
platform protection once and overlays shell controls. ordinary panes reserve the
measured `--mobile-header-height` and retain a normal-flow player.

`MobileViewportProvider` owns top surfaces (`Header`, `Controls`), bottom surfaces
(`Nexus`, `Player`), pane content and hosted reader scrollports. each
shell registration supplies a stationary frame and nullable animated surface;
the frame determines shown endpoint extent,
while computed visibility determines current obstruction. the one border-box
resize observer and coalesced viewport/transition pass own invalidation.

one ordered pass measures the header, places controls, then measures the
stationary player. the active touch outline shows its commands in the third
grid track when no overlay owns interaction. the viewport aligns the row to
the bottom edge available after the player, safe area and residual
visual-viewport keyboard inset. on mobile, nexus sits 12px above the row, or
above the player or safe area when the row is absent. wide touch panes use
only the row placement.

the grid reserves the row. content, reader and stage clearance use the final
nexus frame. local clearance projects the shell envelope into each content
rect, so a player outside that rect contributes no extra space. stage anchors
use the shown bottom envelope and the residual keyboard inset. overlapping
rectangles form a conservative full-width envelope.
nexus placement uses shown frames and stays fixed during chrome retreat and
reveal. `--mobile-content-bottom-clearance` and its subscribers report current
visible obstruction. the chrome controller refreshes geometry synchronously
after visibility writes and before holds and focus return.
fade-out retains conservative bounds until computed visibility is hidden;
reduced motion needs no transition event.

reader scrollports receive `--reader-content-inset-top/bottom` for real scrollable
endpoint extent and `--reader-occlusion-top/bottom` for current obstruction.
the first pair stays fixed on hide/show. the second releases hidden surfaces.
registration measures immediately; release or loss of active mobile composition
removes all local values. desktop,
public and downloaded readers retain their own spacing. geometry callbacks report
`Layout` for endpoint/dimension changes and otherwise `Occlusion`; layout wins
when both change. reader-local feedback adds its measured height outside hidden
roots and follows current shell obstruction without changing endpoint extent.

keyboard reporting retains its existing stack owner: the newest sheet/task
report wins, and release restores the prior report. focused root text entry and
the expanded player sheet suppress and unregister the outer player frame;
playback continues. hiding reader controls retains its registration. ordinary
pane scrollports consume their nearest content clearance; readers consume their
explicit endpoint/occlusion contract. consumers never recalculate shell or
platform geometry independently.

the [android device contract](device-startup.md) owns native window
insets. the shell receives the usable web viewport and a separate keyboard
visibility signal.

## Reader Layout

The media reader publishes its geometry with `usePaneLayout`
(`{intrinsicWidthPx, rail}`): a pdf's own width becomes the pane's minimum once
known, and the document map overview rail (32px, owned by `MapRail`) sits beside the body and widens
the pane. Both are desktop-only; mobile ignores the publication. Clamping is
render-only (`primaryWidth`): the stored `primaryWidthPx` is what the user chose
(null follows the reader column), and is clamped only at render time to the 320px floor or a pdf
intrinsic minimum. the reader column is the preferred default, rather than a
minimum; typography changes preserve a manually narrowed pane.

The passive mobile reader position ribbon does not participate in fixed primary
chrome. It remains reader-relative, uses the reader-owned semantic range, and
paints at the reader surface bottom (`bottom: 0`). It consumes no bottom
clearance and does not rise above Nexus, Player, or Android navigation; a
higher-priority surface may cover it. Its range is the reader's visible band
(`PositionRibbon` in `lib/documentReader/chrome/MapRail.tsx`).

the hosted document map is desktop-only. its visual lanes show sections and
located evidence; full-width regions activate one destination or open a named
chooser. reader destinations and evidence destinations keep their respective
inspection and connections behaviour.

ordinary desktop primary panes have a separate 8px resize boundary between the
primary pane and companion. it consumes the existing `--resize-handle-width`
without overlapping body or map controls. stored primary width and pdf minima
still describe the body; map and separator are additional extent. maximized and
mobile panes have no primary separator. the canvas measures the resulting extent.

## Pane History

Each primary pane owns one current `PaneVisit` and Back/Forward stacks of
visits. a visit is a canonical workspace href, unique uuid and nullable settled
title hint; duplicate visits to the same href retain independent presentation. the
workspace is the sole owner of `push`, `replace`, Back, and Forward mechanics.

- `push` records the exact current visit in Back, mints the target visit, and
  clears Forward.
- `replace` retains the current visit id and changes its href without changing
  either stack.
- Back and Forward traverse visit occurrences.
- The workspace never infers push-versus-replace from URL shape or resource
  equality. Feature owners choose the operation for every navigation they
  perform; the workspace only executes it.
- A pane's back + forward is at most 12 (push clears forward, traversal
  conserves the sum) and all panes hold at most 48 entries; past that, Back
  trims its head and Forward its tail, non-active panes first.
- A move keeps the pane's width and inspector within one resource, or within
  one route and path for routes naming no resource (query-only changes).

For every `ShellScroll` route, `PaneShell` is the one primary vertical
scrollport. The return memento keeps current-tab-only presentation state per
visit: scroll offset, the eye-line row and its offset, the keyboard focus row,
and route-owned visit data (`usePaneVisitData`). The store captures a pane
synchronously before its visit leaves the screen: push and traverse capture the
navigated pane, and any command that moves activation captures the pane losing
it (mobile unmounts it). Keyboard-ness is read at capture: the focused element
is inside the pane, matches `:focus-visible` and is not editable. A new visit's
registration restores the measured eye-line occurrence once, then focuses the
row's `[data-row-focusable]` or the pane landmark with `preventScroll`.
named returns and reveals can demand their target and its enclosing subtree.
a numeric return waits for the settled extent. newer input, native scroll
displacement or foreground departure revokes pending placement.
Visit data is written on every commit and tagged with its routeKey, so a replace
to another route never restores stale data; a list's snapshot carries the change
stamp it was read under. complete value readers paint the visit snapshot and
reread; paged readers retain their stamp-based return policy (architecture §8.12).
`PaneRefreshAnchor` and `usePaneBeforeLayout` capture the current reading line
before layout changes. the first readable start in the port wins, or a clipped
occurrence when no start is visible. nested captures share one commit correction.
a pending child can yield to its measured parent's displacement. a measured
successor can take a deleted occurrence's line. the correction is relative to
the live offset and accounts for native clamping. at scroll zero the pane keeps
its origin for ordinary refresh. when an explicit journal reveal is clamped,
its input lease protects the visible destination heading from a stationary
change that would push it out of view. the same correction uses the heading's
fresh displacement for that commit. if publication removes the heading from
the mounted window, the pane translates its prior measured inset by the
journal's new exact reservation coordinate. the correction never admits rows
or becomes a visit restore.
for named returns in intrinsic flat lists, the closest surviving row in the old
order takes a deleted anchor's place. the following row wins a tie.

`AnchorGeometry` is the common committed-frame contract for uniform collections
and variable journal days and rows. it gives the pane ordered identities,
position proof and scoped demand. a day can prove its heading while its subtree
opens. offset commits rebase logical windows on their live roots so an agenda
shift and an outline shift contribute once. the pane disables native anchoring
on ports it corrects. unwindowed flow uses native anchoring.

`usePaneScrollMotion` reports native displacement and settlement to the
journal's reservation owner. the pane accounts for its own placements and
clamps separately. settlement samples the offset after native scroll end and
waits for a held mouse pointer to release. while travelling the pane discards
passive corrections, and the journal retains any changing reservation above
the line. deferred measurements publish against the line visible at rest.

`CollectionView` keeps the most recently interacted row and its neighbours
mounted in a large index; an active menu or drag adds scoped demand. this preserves
the source through menu/dialog handoff without a second overlay lifecycle. a
menu's existing geometry guard may retire it when geometry changes. the
collection's focus owner retains the logical source through its own portal and
recovers that source after remount, or the next survivor after removal. lists
through 200 stay fully mounted. larger windows retain complete data and filter
scope, while native find, selection and accessibility traversal inspect mounted
content only; see [resource presentation](resource-references.md#presentation-contract).

`usePaneVisitDataWriter` records an immutable snapshot
synchronously before a write or navigation can outlive its presentation. its
stable function uses the mounted visit's latest committed route key; callers
own delivery lifetime and stop writing after departure. it adds no task owner
or durable storage. `usePaneScrollRetention` holds the live offset across a
same-path view swap. The scrollport registers its route content
(`usePaneReturnScrollport`'s `contentRef`), so the anchor search starts past
the stationary query controls. Reader, Chat transcripts, and Atlas keep their separate
scroll/location owners. Mementos and visit data are never persisted and are
forgotten when their visit leaves every stack.

## reader-to-librarian handoff

a passage-composer gesture uses `activateWorkspaceTarget` with `Fork`, opening
an adjacent view of the same account timeline. its retained pane draft receives
literal user input and a live resource reference before asynchronous admission.
with a question, the mounted composer submits using its current model; without
one, it focuses the attached empty draft. the existing loss guard protects both.
acceptance consumes only the submitted draft object. editing before admission
never destroys newer input. no source copies, quote review or destination chooser
travel with the draft. source-link activation retains ordinary `Follow`/shift-`Fork`.
