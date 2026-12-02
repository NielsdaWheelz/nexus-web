# production lexical discovery can take over a minute

on december 1, 2026, the signed-in workspace found a freshly captured rfc 8791 through ordinary lexical discovery in 67.390 seconds. nexus was on `5f8c6015e` at `0363`. the request `c6b51803-2f07-4634-a77c-147274fb7df1` returned the expected article. separate integration traces spent their time in the indexed read after admission.

to reproduce, save rfc 8791 and run keyword search for `RFC 8791` in the ordinary signed-in workspace. the established discovery deadline lets this query finish, but the wait interrupts conversation. close after attributing the slow indexed stage and verifying a responsive result with the same article and ranking under the normal single-user workload.

the full deadline tail through the deployed edge remains unmeasured. cloudflare documents a default 125-second proxy read timeout today. a bare edge 524 can still bypass the integration gateway’s typed error envelope. reproduce and classify it with the live two-hop path before changing any deadline. [cloudflare connection limits](https://developers.cloudflare.com/fundamentals/reference/connection-limits/)
