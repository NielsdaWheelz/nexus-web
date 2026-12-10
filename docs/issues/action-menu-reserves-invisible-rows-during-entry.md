# an action menu can reserve height for invisible rows

**problem.** a reader’s more-actions menu publishes its size control and `link to…` before the resource action request settles. when `GET /api/resource-items/{ref}/actions` returns, the prepared region enters layout at full height. `ActionMenu.module.css` starts its `late-in` animation at zero opacity. the menu can show a large blank area and a spinning trigger while the added rows are already mounted.

**reproduction.** on desk, open the menu of a newly imported epub with the actions request delayed. release the response and examine the first frames. the 2026-12-10 size review measured a 99 px menu while waiting and 603 px after the response, with the new rows in a 495 px region at zero opacity. selecting steps both during preparation and after the rows settled kept the published rows in place. the subsequent media observation kept the settled geometry and rows.

**resolved when** no frame presents a blank region the height of the prepared rows on this sequence. the initial controls remain usable while the request is pending.
