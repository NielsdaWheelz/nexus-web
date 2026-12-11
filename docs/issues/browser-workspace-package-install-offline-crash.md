# a fresh browser workspace stops if the connection drops during package install

a signed browser admitted the workspace, then lost its connection before the service worker had finished caching the package. the open account menu displayed its offline line. a pending reader pane then failed to import its browser chunk. the authenticated workspace error boundary removed the entire workspace, including the still-open menu.

the first desktop repeat at `ebdcc0a92` reproduced this in the macbook signed menus rehearsal `integrated-browser-ebdcc0a92-v3/g`. the trace still showed the account menu about 115 ms after the disconnect. failed network requests included `authored-queries.json`, `authored-schema.json` and the reader pane js/css. the root reported a type error roughly 132 ms after the disconnect. the other desktop repeat survived.

reproduce with a fresh signed browser context with no activated workspace package and a persisted reader pane. admit the workspace and disconnect before the worker finishes caching. the exact late import depends on which restored pane is loading. use the browser's real connection transition.

resolve when an interrupted pane import leaves the admitted workspace and its open surfaces usable, tells the truth about the unavailable pane, and can resume that pane after reconnect. verify separately that the current complete package still opens offline.
