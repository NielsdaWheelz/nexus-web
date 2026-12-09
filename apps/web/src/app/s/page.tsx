import localFont from "next/font/local";
import type { Metadata } from "next";
import PublicShareReader from "./PublicShareReader";
import { loadRenderEnvironment } from "@/lib/renderEnvironment/server";
import { RenderEnvironmentProvider } from "@/lib/renderEnvironment/provider";
import { MobileViewportProvider } from "@/lib/mobileShell/viewport";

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

export const metadata: Metadata = {
  // No title element here: the reader renders the only one, naming the shared document.
  title: null,
  description: "A document shared through Nexus.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PublicSharePage() {
  const environment = await loadRenderEnvironment();
  return <div className={`${literata.variable} ${literataItalic.variable}`}>
    <RenderEnvironmentProvider value={environment}>
      <MobileViewportProvider><PublicShareReader /></MobileViewportProvider>
    </RenderEnvironmentProvider>
  </div>;
}
