/** A stable worker URL is account ownership, not a per-build cache identifier. */
import path from "node:path";
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { defineConfig } from "vite";
const worker = path.resolve(__dirname, "src/lib/authored/worker.ts");
const output = path.resolve(__dirname, "public/_nexus/authored");
export default defineConfig({
  base: "./",
  publicDir: false,
  resolve: { dedupe: ["yjs", "prosemirror-model", "prosemirror-state", "prosemirror-view"], alias: { "@": path.resolve(__dirname, "src") } },
  build: { outDir: output, emptyOutDir: true, target: "es2022", assetsInlineLimit: 0, rollupOptions: { input: worker, output: { entryFileNames: "worker.js", assetFileNames: "[name][extname]", inlineDynamicImports: true, format: "es" } } },
  plugins: [{
    name: "authored-text-startup",
    transform(code, id) {
      if (id !== worker) return;
      const rules = path.resolve(__dirname, "node_modules/@nexus/authored/src/rules.ts");
      // Register onconnect synchronously. Chromium can deliver it while wasm compiles.
      const dispatch = "const result = await operation(port, data.op, data);";
      if (!code.includes(dispatch)) throw new Error("Authored worker dispatch changed");
      return `import {ready} from ${JSON.stringify(rules)};
const textReady = ready();
${code.replace(dispatch, `await textReady;\n          ${dispatch}`)}`;
    },
  }, { name: "authored-sqlite-assets", writeBundle() {
    mkdirSync(output, { recursive: true });
    cpSync(path.resolve(__dirname, "node_modules/@journeyapps/wa-sqlite/dist/wa-sqlite-async.wasm"), path.join(output, "wa-sqlite-async.wasm"));
    writeFileSync(path.join(output, "format.json"), JSON.stringify({ format_revision: 1 }));
  } }],
});
