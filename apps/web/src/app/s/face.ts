import localFont from "next/font/local";

const literata = localFont({
  src: "../fonts/literata-normal-latin.woff2", weight: "350 700", style: "normal",
  display: "swap", adjustFontFallback: false, variable: "--font-literata",
  declarations: [{ prop: "font-family", value: "Nexus Literata" }],
});
const literataItalic = localFont({
  src: "../fonts/literata-italic-latin.woff2", weight: "350 700", style: "italic",
  display: "swap", preload: false, adjustFontFallback: false, variable: "--font-literata",
  declarations: [{ prop: "font-family", value: "Nexus Literata" }],
});

export const publicReaderFace = `${literata.variable} ${literataItalic.variable}`;
