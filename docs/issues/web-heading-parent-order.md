# an article heading can name an unavailable parent

a valid section may use a later heading as its accessibility label. the web outline chooses that owner as the parent of an earlier heading, then looks it up before assigning it an outline position. the publisher fails before storing a fragment. a historical fragment with the same body raises the same key error in the hosted reader, document map, navigation proof and lexical block reader.

reproduce with `<section aria-labelledby="later"><h3>first</h3><h2 id="later">later</h2></section>`. placing the label first publishes and reads normally. malformed nested headings, for example `<h1><h2>same</h2></h1>`, expose a related problem. both headings occupy one canonical offset. the later one wins that position but names the superseded heading as its parent.

resolved when both sources publish and read, every emitted parent exists and contains its child’s start within its proved extent, toc and search preserve source order, and a uniquely labelled container still supplies valid cuts to the heading that owns it.
