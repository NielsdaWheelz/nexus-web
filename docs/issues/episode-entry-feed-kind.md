# an episode's canonical entry can belong to an article feed

the feed parser chooses episode facts only for a podcast. the catalogue writer rejects a change of feed kind. postgres still accepts an article feed as the parent of an episode's canonical entry.

in an isolated signed session, changing the parent kind to `article` left both entry ids correct. `get /media/{id}` returned the show id, while `get /feeds/{show_id}` returned an article feed. the show link opens the podcast route and the feed pane redirects to the article route. podcast settings and metadata enrichment require a podcast parent.

resolved when a committed episode can only name a podcast as its show, ordinary article occurrences can still share media, and the signed show and feed routes agree after ingestion and refresh.
