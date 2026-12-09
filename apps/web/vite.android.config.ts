// Complete installed application closure. The APK serves these bytes locally;
// shared CSP generation remains the owner of executable-content policy.
// Authored reads and scope hydration use a fixed packaged SQL allowlist; renderer
// requests carry statement identities and values, never executable SQL.
import path from "node:path";
import { cpSync, readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { build, defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { Features } from "lightningcss";
import { compileQuery, compileOutlineWindows, INCIDENT_LINKS_SQL, SEARCH_INDEX_SQL, SEARCH_REMOVE_SQL, SEARCH_READ_SQL, SEARCH_MATCH_SQL, LITERAL_SOURCE_SQL, LITERAL_MISSING_SQL, LITERAL_WRITE_SQL } from "../../node/authored/src/queries";
import { SCOPE_SQL } from "../../node/authored/src/scope";
import { nativeQueryPlans } from "./src/lib/authored/nativeQuery";
import { MAX_IMAGE_BYTES, MAX_IMAGE_DIMENSION, MAX_IMAGE_PIXELS, type AuthoredQuery, type CapturedIndexSource } from "../../node/authored/src/types";
import { DEVICE_PRAGMAS, DEVICE_SCHEMA, PENDING_CHANGES_SQL, REBUILD_DEVICE_SQL } from "../../node/authored/src/schema";
import { PANE_PATHS, WORKSPACE_ENTRY_PATHS } from "./src/lib/panes/paths";
import { appCsp } from "./src/lib/security/csp";
import { STATIC_SECURITY_HEADERS } from "./src/lib/security/headers";
import { BRAND_BG_DARK } from "./src/lib/brand";
import { assertPdfJsRuntimeClosure, copyPdfJsRuntime } from "./scripts/copy-pdfjs.mjs";

const outDir = path.resolve(__dirname, "public/_nexus/app");
const nativeOutDir = path.resolve(__dirname, "../android/app/build/generated/workspaceAssets/app");
const storage = process.env.R2_S3_API_ORIGIN;
const connect = storage ? [new URL(storage).origin] : [];

export default defineConfig({
  root: path.resolve(__dirname, "src/android"),
  base: "/_nexus/app/",
  publicDir: false,
  // dir=auto follows the excerpt's first strong character; language is not its direction.
  css: { lightningcss: { exclude: Features.DirSelector } },
  html: { cspNonce: "__NEXUS_NONCE__" },
  define: { __NEXUS_PDF_RUNTIME_ROOT__: JSON.stringify("/_nexus/app/pdfjs") },
  resolve: { dedupe: ["yjs", "prosemirror-model", "prosemirror-state", "prosemirror-view"], alias: { "@": path.resolve(__dirname, "src") } },
  plugins: [
    react(),
    {
      name: "installed-assets",
      async writeBundle() {
        for (const directory of ["brand", "oracle-plates"])
          cpSync(path.resolve(__dirname, "public", directory), path.join(outDir, directory), { recursive: true });
        copyPdfJsRuntime(path.join(outDir, "pdfjs"));
        assertPdfJsRuntimeClosure(path.join(outDir, "pdfjs"), "the installed application");
        const entry = path.join(outDir, "index.html");
        writeFileSync(entry, readFileSync(entry, "utf8").replace("__NEXUS_CHROME__", BRAND_BG_DARK));
        writeFileSync(path.join(outDir, "security-headers.json"), JSON.stringify({
          ...Object.fromEntries(STATIC_SECURITY_HEADERS.map(header => [header.key, header.value])),
          "Content-Security-Policy": appCsp({ workspace: true, nonce: "__NEXUS_NONCE__", dev: false, https: false, ws: [], connect }),
        }));
        writeFileSync(path.join(outDir, "authored-schema.json"), JSON.stringify({
          image_limits: {bytes: MAX_IMAGE_BYTES, dimension: MAX_IMAGE_DIMENSION, pixels: MAX_IMAGE_PIXELS},
          pragmas: DEVICE_PRAGMAS, create: DEVICE_SCHEMA, rebuild: REBUILD_DEVICE_SQL,
        }));
        const cursor = JSON.stringify(["a0", ""]);
        type PackagedQuery = Exclude<AuthoredQuery, {kind: "search_preview" | "search_admission"}>;
        const workDate = "2026-11-11";
        const capturedSamples = (source: CapturedIndexSource): PackagedQuery[] => [
          {...source, at: {kind: "describe"}, expected_revision: null},
          {...source, at: {kind: "range", start: 0, limit: 1}, expected_revision: "0"},
          {...source, at: {kind: "locate", refs: []}, expected_revision: "0"},
          {...source, at: {kind: "retain", token: ""}, expected_revision: "0"},
          {...source, at: {kind: "held", token: "", start: 0, limit: 1}, expected_revision: "0"},
          {...source, at: {kind: "successor", token: "", ref: null}, expected_revision: "0"},
          {...source, at: {kind: "landing", token: "", rank: 0}, expected_revision: "0"},
          {...source, at: {kind: "release", token: ""}, expected_revision: null},
        ];
        const samples: Record<PackagedQuery["kind"], PackagedQuery[]> = {
          page_register: (["worked", "title"] as const).flatMap(order =>
            ["", "words"].flatMap(text => capturedSamples({kind: "page_register", text, order}))),
          register_label: [{kind: "register_label", ref: ""}],
          outline_filter: [{kind: "outline_filter", parent_ref: "", text: "words", start: 0, limit: 1, expected_revision: null}],
          daily_index: [
            {kind: "daily_index", arrival: "2026-11-11", retained: [], at: {kind: "describe"}, expected_revision: null},
            {kind: "daily_index", arrival: "2026-11-11", retained: [], at: {kind: "range", start: 0, limit: 1}, expected_revision: "0"},
            {kind: "daily_index", arrival: "2026-11-11", retained: [], at: {kind: "locate", dates: []}, expected_revision: "0"},
          ],
          work_agenda: [...capturedSamples({kind: "work_agenda", local_date: workDate}),
            {kind: "work_agenda", local_date: workDate, at: {kind: "place", rows: []}, expected_revision: "0"}],
          work_waiting: [...capturedSamples({kind: "work_waiting", local_date: workDate}),
            {kind: "work_waiting", local_date: workDate, at: {kind: "place", rows: []}, expected_revision: "0"}],
          work_habits: capturedSamples({kind: "work_habits", local_date: workDate}),
          work_record: capturedSamples({kind: "work_record", local_date: workDate, today: workDate}),
          work_row: [{kind: "work_row", ref: "", local_date: workDate}],
          cards_due: [{kind: "cards_due", local_date: workDate, new_per_day: 10}],
          habits: capturedSamples({kind: "habits"}),
          habit_days: [{kind: "habit_days", ref: "", year: 2026}],
          latest_habit_date: [{kind: "latest_habit_date"}],
          mentions: capturedSamples({kind: "mentions", ref: ""}),
          outline_windows: [
            {kind: "outline_windows", ref: "", ranges: [{start_rank: null, cursor: null, anchor_link_id: null, limit: 48}], excluded_link_ids: [], entering_link_id: null},
            {kind: "outline_windows", ref: "", ranges: [{start_rank: null, cursor, anchor_link_id: null, limit: 48}], excluded_link_ids: [], entering_link_id: null},
            {kind: "outline_windows", ref: "", ranges: [{start_rank: null, cursor: null, anchor_link_id: "", limit: 48}], excluded_link_ids: [], entering_link_id: null},
            {kind: "outline_windows", ref: "", ranges: [{start_rank: 1, cursor: null, anchor_link_id: null, limit: 48}], excluded_link_ids: [], entering_link_id: null},
          ],
          binding: [{ kind: "binding", key: { kind: "daily", local_date: "" } }, { kind: "binding", key: { kind: "link", endpoint_a: "", endpoint_b: "" } }, { kind: "binding", key: { kind: "passage", source_ref: "", normalized_exact: "", prefix: "", suffix: "" } }],
          outline_children: [{ kind: "outline_children", occurrences: [] }],
          resource: [{ kind: "resource", ref: "" }],
          excerpt: [{kind:"excerpt",ref:"",reading_ref:null}],
          source_alias: [{ kind: "source_alias", ref: "" }],
          daily: [{ kind: "daily", local_date: "" }],
          annotations: [{ kind: "annotations", source_ref: "", cursor: null, limit: 100 }],
          backlinks: [{ kind: "backlinks", ref: "", cursor: null, limit: 100 }],
          search: [{ kind: "search", text: "", link_from: null, cursor: null, limit: 100, scopes: [{kind: "all", id: null}], families: null }],
          adjacency: [null, cursor].map(cursor => ({ kind: "adjacency", ref: "", cursor, limit: 100 })),
          positions: [{ kind: "positions", ref: "", exclude_link_id: null, at: { kind: "tail" } }, { kind: "positions", ref: "", exclude_link_id: null, at: { kind: "neighbors", link_id: "", side: "before" } }, { kind: "positions", ref: "", exclude_link_id: null, at: { kind: "neighbors", link_id: "", side: "after" } }, { kind: "positions", ref: "", exclude_link_id: null, at: { kind: "bounds", position: "a0" } }, { kind: "positions", ref: "", exclude_link_id: null, at: { kind: "tie", position: "a0", cursor: null, limit: 100 } }],
          resolve: [{ kind: "resolve", refs: [] }],
        };
        const statements: Record<string, string> = { incident_links: INCIDENT_LINKS_SQL, pending_changes: PENDING_CHANGES_SQL, search_index: SEARCH_INDEX_SQL, search_remove: SEARCH_REMOVE_SQL,
          literal_source: LITERAL_SOURCE_SQL, literal_missing: LITERAL_MISSING_SQL, literal_write: LITERAL_WRITE_SQL, ...SCOPE_SQL, ...SEARCH_MATCH_SQL };
        for (const sql of SEARCH_READ_SQL) statements[`search_read:${createHash("sha256").update(sql).digest("hex")}`] = sql;
        for (const query of Object.values(samples).flat()) {
          const compiled = query.kind === "outline_windows" ? compileOutlineWindows(query) : [compileQuery(query)];
          const plans = await nativeQueryPlans(query);
          for (const [index, {plan_key}] of plans.entries()) {
            const sql = compiled[index]!.sql;
            if (statements[plan_key] !== undefined && statements[plan_key] !== sql) throw new Error("native query plan collision");
            statements[plan_key] = sql;
          }
        }
        writeFileSync(path.join(outDir, "authored-queries.json"), JSON.stringify(statements));
        rmSync(nativeOutDir, { recursive: true, force: true });
        mkdirSync(nativeOutDir, { recursive: true });
        cpSync(outDir, nativeOutDir, { recursive: true });
        // Only the hosted shell advertises installation. Hash the exact bytes it serves.
        cpSync(path.resolve(__dirname, "../android/ic_launcher-playstore.png"), path.join(outDir, "brand/launcher.png"));
        const hostedHead = [
          '<link rel="manifest" href="/manifest.webmanifest">',
          '<link rel="apple-touch-icon" href="/_nexus/app/brand/launcher.png">',
          '<meta name="nexus-offline-package" content="__NEXUS_PACKAGE__">',
        ].join("\n");
        // The hosted first read uses system faces.
        const hostedDocument = readFileSync(entry, "utf8").replace(/<link rel="preload" as="font"[^>]*>/u, "");
        const prelude = await build({configFile:false,publicDir:false,resolve:{alias:{"@":path.resolve(__dirname,"src")}},build:{
          write:false,lib:{entry:path.resolve(__dirname,"src/android/hostedEntry.ts"),name:"NexusHostedEntry",formats:["iife"]},
        }});
        const preludeBundle = Array.isArray(prelude) ? prelude[0] : prelude;
        if (!("output" in preludeBundle) || preludeBundle.output[0]?.type !== "chunk") throw Error("hosted workspace entry was not bundled");
        const charset = /<meta\s+charset=[^>]+>/i;
        if (!charset.test(hostedDocument)) throw new Error("hosted workspace document lacks a charset");
        const code = preludeBundle.output[0].code;
        if (/<!--|<\/?script/i.test(code)) throw new Error("hosted entry contains an HTML script delimiter");
        const script = '<script nonce="__NEXUS_NONCE__">' + code + "</script>";
        writeFileSync(entry, hostedDocument.replace(charset, tag => tag + script).replace("</head>", hostedHead+"\n</head>"));
        function closure(directory: string, prefix: string): string[] {
          return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? closure(path.join(directory, entry.name), `${prefix}/${entry.name}`) : [`${prefix}/${entry.name}`]);
        }
        const assets = ["/manifest.webmanifest", ...closure(outDir, "/_nexus/app"), ...closure(path.resolve(__dirname, "public/_nexus/authored"), "/_nexus/authored")].filter(asset => !asset.endsWith("security-headers.json"));
        const policy = appCsp({ workspace: true, nonce: "__NEXUS_NONCE__", dev: false, https: true, ws: [], connect });
        const routing = await build({ configFile: false, publicDir: false, build: {
          write: false,
          lib: { entry: path.resolve(__dirname, "src/lib/offline/browserPinRoute.ts"), name: "NexusPinRoute", formats: ["iife"] },
        } });
        const bundle = Array.isArray(routing) ? routing[0] : routing;
        if (!bundle || !("output" in bundle) || bundle.output[0]?.type !== "chunk")
          throw new Error("workspace member route was not bundled");
        writeFileSync(path.resolve(__dirname, "public/workspace-sw.js"), bundle.output[0].code + "\n" + serviceWorker(assets, policy, entry, bundle.output[0].code));
      },
    },
  ],
  build: { outDir, emptyOutDir: true, assetsDir: "assets", sourcemap: false },
});


function serviceWorker(assets: string[], policy: string, entry: string, routeCode: string): string {
  const checksums = Object.fromEntries(assets.map(asset => [asset, createHash("sha256").update(readFileSync(path.join(__dirname, "public", asset))).digest("base64")]));
  // The cached document also admits the historical bare and unmatched settings paths.
  // Pane parameter validity remains with the pane model after the document opens.
  const paths = [
    ...WORKSPACE_ENTRY_PATHS,
    ...Object.values(PANE_PATHS).map(path => `/${path}`),
    "/settings", "/settings/:section",
  ];
  const navigation = new RegExp(`^(?:${paths.map(path => path
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\/:[^/]+/g, "/[^/]+")
  ).join("|")})$`);
  // Normalize the package's self-reference before hashing, then seal the final HTML.
  const revision = createHash("sha256").update(JSON.stringify([checksums, policy, navigation.source, routeCode])).digest("hex");
  const html = readFileSync(entry, "utf8").replace("__NEXUS_PACKAGE__", revision);
  writeFileSync(entry, html);
  checksums["/_nexus/app/index.html"] = createHash("sha256").update(html).digest("base64");
  return String.raw`const REVISION=${JSON.stringify(revision)};
const CACHE="nexus-workspace-"+REVISION;
const CHECKSUMS=${JSON.stringify(checksums)};
const ASSETS=Object.keys(CHECKSUMS);
const staticRequest=asset=>new Request(asset,{cache:"reload",credentials:"omit",redirect:"error",integrity:"sha256-"+CHECKSUMS[asset]});
const POLICY=${JSON.stringify(policy)};
async function fillAssets(cache,assets){
  // Bound the number of responses the browser verifies and stores concurrently.
  const batchSize=8;
  for(let start=0;start<assets.length;start+=batchSize)
    await cache.addAll(assets.slice(start,start+batchSize).map(staticRequest));
}
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>fillAssets(cache,ASSETS))));
self.addEventListener("activate",event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith("nexus-workspace-")&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
async function readAsset(asset){
  const cache=await caches.open(CACHE);
  return await cache.match(asset)||fetch(staticRequest(asset));
}
async function ready(revision){
  if(revision!==REVISION)return false;
  const cache=await caches.open(CACHE);
  const missing=async()=>(await Promise.all(ASSETS.map(async asset=>
    await cache.match(asset)?null:asset))).filter(Boolean);
  const lost=await missing();
  if(!lost.length)return true;
  await fillAssets(cache,lost);
  return !(await missing()).length;
}
self.addEventListener("message",event=>{if(event.data?.op==="ready")event.waitUntil((async()=>{
  let complete=false;
  try{complete=await ready(event.data.revision);}catch{}
  event.ports[0]?.postMessage({ready:complete,revision:REVISION});
})());});
self.addEventListener("fetch",event=>{const request=event.request,url=new URL(request.url);if(request.method!=="GET"||url.origin!==self.location.origin)return;
if(ASSETS.includes(url.pathname)){event.respondWith(readAsset(url.pathname));return;}
if(request.mode!=="navigate"||!${navigation}.test(url.pathname))return;
event.respondWith((async()=>{const cached=await readAsset("/_nexus/app/index.html");if(!cached.ok)throw Error("offline workspace shell incomplete");const nonce=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));const html=(await cached.text()).replaceAll("__NEXUS_NONCE__",nonce);return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":POLICY.replaceAll("__NEXUS_NONCE__",nonce),"Cache-Control":"no-store"}});})());});`;
}
