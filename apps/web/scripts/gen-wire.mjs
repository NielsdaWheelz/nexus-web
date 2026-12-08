// Renders the API's wire schema to TypeScript and Rust. With explicit paths,
// the first is the TypeScript output and the optional second is the Rust output.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import openapiTS, { astToString } from "openapi-typescript";

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = process.argv[2] ?? join(webDir, "src/lib/api/wire.gen.ts");
const rustOutput = process.argv[3] ?? (process.argv[2] === undefined
  ? join(webDir, "../../rust/server/src/wire_gen.rs")
  : undefined);

const schema = execFileSync(
  "uv",
  ["run", "--frozen", "--no-sync", "python", "-m", "nexus.wire_schema",
    ...(rustOutput === undefined ? [] : ["--rust", resolve(rustOutput)])],
  {
    cwd: join(webDir, "../../python"),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  },
);
const document = JSON.parse(schema);
const ast = await openapiTS(document, { silent: true });
writeFileSync(
  output,
  "// GENERATED from the API wire schema by scripts/gen-wire.mjs; do not edit.\n" +
    "// Regenerate: cd apps/web && bun run gen:wire\n\n" +
    `export const WIRE_REVISION = ${document.info["x-nexus-wire"]};\n\n` +
    astToString(ast),
);
