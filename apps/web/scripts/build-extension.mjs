// Builds the Firefox capture extension into apps/extension/dist.
//
// The output tree is a build artifact, not source: it is git-ignored and
// `./scripts/test` builds it before the CSS-token closure check. The source
// manifest and icons in apps/extension have one owner; this script copies them,
// pins the build's nexus origin into the bundles, and fails on any manifest
// reference the build did not produce.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const extensionDir = join(webDir, "../extension");
const outputDir = join(extensionDir, "dist");

// A bare https origin as URL serializes it: no path, credentials or trailing slash.
const origin = process.env.NEXUS_EXTENSION_NEXUS_ORIGIN ?? "https://127.0.0.1:3000";
const nexus = new URL(origin);
if (nexus.protocol !== "https:" || nexus.origin !== origin) {
  throw new Error("NEXUS_EXTENSION_NEXUS_ORIGIN must be a bare https origin");
}

rmSync(outputDir, { recursive: true, force: true });
for (const mode of ["popup", "background", "content", "xShare"]) {
  await build({
    configFile: join(webDir, "vite.extension.config.ts"),
    mode,
    define: {
      __NEXUS_ORIGIN__: JSON.stringify(nexus.origin),
    },
  });
}
cpSync(join(extensionDir, "icons"), join(outputDir, "icons"), { recursive: true });

const manifest = JSON.parse(readFileSync(join(extensionDir, "manifest.json"), "utf8"));
if (typeof manifest.version !== "string" || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(manifest.version)) {
  throw new Error(`manifest version must be MAJOR.MINOR.PATCH; got ${JSON.stringify(manifest.version)}`);
}
const references = [
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.browser_action?.default_icon ?? {}),
  manifest.browser_action?.default_popup,
  ...(manifest.background?.scripts ?? []),
  ...(manifest.content_scripts ?? []).flatMap(script => [...(script.js ?? []), ...(script.css ?? [])]),
  // injected by scripting.executeScript rather than declared
  "content.js",
];
for (const reference of references) {
  if (typeof reference !== "string" || !existsSync(join(outputDir, reference))) {
    throw new Error(`manifest references a file the build did not produce: ${JSON.stringify(reference)}`);
  }
}
writeFileSync(join(outputDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
