/** Pre-cut census. Rebuild with bun build <this file> --target=node --minify --outfile=<sibling .mjs>.
 * Freeze the Yjs decoder with the migration, as in 0327. No application grammar runs here. */
import { createInterface } from "node:readline";
import * as Y from "../../../node/authored/node_modules/yjs/dist/yjs.mjs";

for await (const line of createInterface({input:process.stdin, crlfDelay:Infinity})) {
  const [account, ref, encoded] = JSON.parse(line);
  const doc = new Y.Doc({gc:false});
  try {
    Y.applyUpdate(doc, Buffer.from(encoded, "base64"));
    const [body] = doc.getXmlFragment("body").toArray();
    if (!(body instanceof Y.XmlElement) || !(body.toArray()[0] instanceof Y.XmlText) ||
        doc.store.pendingStructs || doc.store.pendingDs) throw Error("incomplete canonical body");
    for (const structs of doc.store.clients.values()) for (const item of structs) {
      if (item instanceof Y.Item && item.content instanceof Y.ContentEmbed && item.content.embed?.type === "image")
        throw Error("contains a retained image");
    }
  } catch (error) {
    throw Error(`image cut refused: ${account} ${ref}: ${error.message}`);
  } finally { doc.destroy(); }
}
