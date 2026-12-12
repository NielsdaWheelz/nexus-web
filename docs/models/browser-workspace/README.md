# browser workspace invariants

[tla+](https://lamport.azurewebsites.net/tla/tla.html) models the admission and receipt contracts. run tlc with each module and its adjacent configuration. models use two account lifetimes, two pane targets, three activations, two replicas, and two commands per replica. the model's protected bit records observed retention. data destruction on a protected device, retroactive loss before a probe, network timing, database isolation and browser api behavior need separate evidence. tlc explored 330 save states and 4,286 read states. nine deliberate faults produced counterexamples.

| contract | invariant and preservation |
| --- | --- |
| admission | a valid cookie identifies an account. only explicit entry can admit it with no binding. entry and retirement serialize around the binding write. a committed retirement clears publication before purge. eviction can remove the fence but leaves the entry requirement. document-only admission supplies no writer. |
| selected view | admission starts with no visible ticket. selecting or retiring clears the current view. completion can change a view only for its account, lifetime, activation and occurrence. a staged snapshot publishes nothing. a negative inventory is observed for the exact remote ticket. only the same activation can adopt the first read's dom. a remote window can promote only after the published replica for the same account has applied through the displayed server head and the target is read in that local snapshot. |
| receipt | zero accepted commands imply no server effects. a local commit allocates one next key and stores its immutable command with the projection in one transaction. only the matching accepted prefix may prune it. observed protection is necessary for an unacknowledged device-save claim. observing loss withdraws that claim and retains the queue. eviction requires a fresh replica. |
| workspace reload | a live document may write normally. a noncached departure captures its last local acknowledgement and current in-flight stamp. a reload of the same history entry and address can claim that snapshot under the binding lock if either stamp is still current. a later outgoing save can commit only against the base it captured. another tab's committed layout makes a stale claim ineligible. |

`BrowserWorkspaceReload` covers one older save, one outgoing final save, a
competing tab and the successor admission. the two routes to committing the
departing layout share its stamp. tlc explored 511 states. bypassing the
reload, history entry, claim stamp, or departing writer checks violates
`ReloadOnly`, `SameHistory`, `OtherTabWins`, or `NoDurableRollback` respectively.
browser delivery of pagehide, history entry identity and availability of tab
storage require live evidence.

## arbitrary prefixes

fix an account and replica. assume immutable command bytes under each sequence, an atomic server transaction covering effects and the recorded accepted prefix, and stable server history. at prefix zero the effect set is empty. for prefix n with one effect per key, n + 1 may be applied only as the next key. its transaction adds one effect and replaces n with n + 1 atomically. a repeated or older key reads the recorded prefix without applying any effect. an interrupted transaction either preserves prefix n or commits n + 1. every finite prefix inherits the invariant. the same argument applies independently to each account and replica. exact identity comparison prevents one replica's receipt from pruning another's bytes.

delivery progress requires an online admitted replica, continued execution and fair turns for send, accept and response. a retained immutable command under those assumptions eventually settles. expiry of the browser copy can lose an unconfirmed command. an authorized selected response eventually paints if its ticket stays current and local publication does not supersede it. with a stable eligible ticket, applying the required server watermark allows promotion. the 400 ms envelope is measured at the actual entry and edit surfaces.
