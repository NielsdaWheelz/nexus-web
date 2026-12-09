# Local application fonts

These WOFF2 files are immutable production build inputs. The Literata subsets
were built from the upstream repository. The other faces come from Google Fonts.
The application builds and runs with these local files.

| File | Upstream | SHA-256 |
| --- | --- | --- |
| `inter-latin.woff2` | Google Fonts, Inter v20 | `3100e775e8616cd2611beecfa23a4263d7037586789b43f035236a2e6fbd4c62` |
| `jetbrains-mono-latin.woff2` | Google Fonts, JetBrains Mono v24 | `83c005d49d8a6a50474c73a5a36ac0468076e9c4a29da7bdb14995d80560a5be` |
| `literata-normal-latin.woff2` | googlefonts/literata 3.103 (`0c2761b`), variable opsz 12–48 wght 350–700, built as below | `cb8634c5e1318e775d3b3bf4967240df3e600b3f0c916f8e5bb98dba7a19f588` |
| `literata-italic-latin.woff2` | googlefonts/literata 3.103 (`0c2761b`), variable opsz 12–48 wght 350–700, built as below | `2cbc250b1de7f72b8802ab4b756e03db7894dfe633e024aed04c5b5dbef11e6e` |
| `eb-garamond-normal-latin.woff2` | Google Fonts, EB Garamond v33 | `88603384163d301aebd5bd769832a8bfe3c9004ec24178417b9817f0ad32c63b` |
| `eb-garamond-italic-latin.woff2` | Google Fonts, EB Garamond v33 | `c664773f7e1d42d36326aa457becf7674236168c74cf7d74e87e5778ef7640f9` |
| `im-fell-english-normal-latin.woff2` | Google Fonts, IM Fell English v14 | `248300df1647bec49155a5cada1d65f719ae633ef48564d1f19b135a8a5b7f5f` |
| `im-fell-english-italic-latin.woff2` | Google Fonts, IM Fell English v14 | `8fc678575e83868f82ce5aa6e023f056ea68d480e16dd108b3e14bc375c8fdea` |
| `unifraktur-maguntia-latin.woff2` | Google Fonts, UnifrakturMaguntia v22 | `a467466874b50cd9ffbe10e5caccd9b261f2bc2252bcfa7d160c744ed9da6f15` |
| `cormorant-normal-latin.woff2` | Google Fonts, Cormorant v24 | `e03dc2adb45285809183c820ce54bf020b60a99ebe3218631357230bc97b3954` |
| `cormorant-italic-latin.woff2` | Google Fonts, Cormorant v24 | `3c1ca32f6da662e7b2e6f6fa8f90993bbf59ca55fa672ac4833b1331d862d0af` |

Each family is distributed under the SIL Open Font License included in
`licenses/`.

## Literata build

Both files come from github.com/googlefonts/literata at tag 3.103, commit
`0c2761b727a1b3a7cffd313c37f0f5163dfc7a63`:

| Source | SHA-256 |
| --- | --- |
| `fonts/variable/Literata[opsz,wght].ttf` | `b41138c9373112f32abb589cc22e8674b06ed4048b0c513be922bdd26f274440` |
| `fonts/variable/Literata-Italic[opsz,wght].ttf` | `d483dfaeba9cbf4ce71d32a52ee65df82f7e35b15fff8d1011cdb242d1fcd465` |

Built with fonttools 4.69.1 and brotli 1.2.1 (`uv tool run --from 'fonttools[woff]'`).
The epoch pins `head.modified`; with it the build reproduces the hashes above.

```sh
export SOURCE_DATE_EPOCH=1684501047
UNI='U+0000-00FF,U+0100-017F,U+0131,U+0152-0153,U+0192,U+0218-021B,U+0237,U+02B9-02DD,U+0300-036F,U+1E80-1E85,U+1E9E,U+1EF2-1EF3,U+2000-206F,U+2070-209F,U+20A0-20C0,U+2100-215F,U+2190-2193,U+2202-2265,U+FB01-FB02,U+FEFF,U+FFFD'
fonttools varLib.instancer 'Literata[opsz,wght].ttf' wght=350:700 opsz=12:48 -o roman.ttf
fonttools varLib.instancer 'Literata-Italic[opsz,wght].ttf' wght=350:700 opsz=12:48 -o italic.ttf
pyftsubset roman.ttf --unicodes="$UNI" --flavor=woff2 --output-file=literata-normal-latin.woff2 \
  --layout-features=kern,liga,ccmp,locl,mark,rvrn,smcp,c2sc,onum,lnum,pnum,tnum,sups,subs
pyftsubset italic.ttf --unicodes="$UNI" --flavor=woff2 --output-file=literata-italic-latin.woff2 \
  --layout-features=kern,liga,ccmp,locl,mark,rvrn,onum,lnum,pnum,tnum,sups,subs
```
