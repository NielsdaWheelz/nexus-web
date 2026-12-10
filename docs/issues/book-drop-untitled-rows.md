# a toolbar click refused before its card is named by its host

a toolbar click starts its record with `cardOf(tab.url)` (`apps/web/src/extension/background.ts`, `act`'s hello path): the host and nothing else, as the contract's first-glance row gives a click's card only what the page script returns. a read that ends before `card()` answers (a tab closed while `executeScript` waits, a page that refuses injection) keeps that card, so its slip and its row in the drop are titled `fixtures.nexus-capture.test` rather than the page's title.

impact: the reader sees a refusal under a host name and must guess which page it was. nothing is lost.

evidence: the slip designer's final table, `~/.local/share/nexus-book-drop/evidence/pr2/design/final/table.md` (the drop under a slip). seeding the card with `tab.title` was tried and reverted during the build, because a `<title>` often differs from `og:title` (`headline | site`) and the slip would then swap titles once the page answered.

resolved when the contract says what names such a row (e.g. `tab.title` only while no card has arrived, replaced by `card()`), and a case closes a stalled tab and finds the row titled.
