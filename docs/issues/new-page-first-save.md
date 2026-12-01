# first save disrupts the current page visit

**open.** in a clean chromium profile using the served bundle and a synthetic account, open notes → new page. type `a`, wait for the permanent url, then type `b` without refocusing. the original textarea lost focus during publication and the title remained `a`. the document stayed loaded. the served entry digest was `d552aacdf4edb0e0ff1a7107efc6da2d2e62bb9b3f0a8c94296014bdc5ea5d23`.

the deployed editor tied its lifetime to route callbacks. main `f9f322d7a` kept focus but still published through ordinary pane navigation. the store check showed a 720 px width reverting to the default. chromium measured 345 → 620 px.

the workspace fix is `1ec84cc3c`. the focused release candidate is `059a05a91`, built on the live `b06f509d4` release line with the editor continuity fix. the sealed client passed 13 signed-in chromium journeys. a frozen follow-up verified body editor and history continuity and confirmed that an independent replica received exactly one new page titled `ab` at the original uuid. manifest sha256 `67bde2965941ba9dddffa0ed4529c0b8b4dc1572ab000487e977cac7a63452cc`. workspace entry sha256 `5c4207664672fa39939bb84c168a38e2ac357a38dfc033e0c693c0f28eb6aad7`. the red, green and teardown receipts are under `~/.local/state/nexus/new-page-authoring/` on macbook.

the public web and api still report `b06f509d4`. close after an authorized rollout when the public entry digest and both version endpoints match the qualified candidate. [spec and acceptance](../new-page-authoring.md)
