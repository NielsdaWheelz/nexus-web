/** Block clipboard carries references and explicit parent indices; notes and other
 * resources are both copied by reference. Plain text is indented lines for other apps.
 * No durable format or old clipboard grammar is read here. */
import { DOMParser as PMParser, Fragment, type Mark, type Node as PMNode, type Schema } from "prosemirror-model";
import { bodyFromNode, bodyText, noteBodySchema, parseBody, type NoteBody } from "@nexus/authored/body";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
export const RESOURCE_CLIPBOARD_TYPE = "application/x-nexus-reference+json";
export const INLINE_CLIPBOARD = "application/x-nexus-note-slice+json";
export const OUTLINE_CLIPBOARD = "application/x-nexus-authored-outline+json";
/** A note item's `ref` is null only when it arrives from a foreign format: it is then a line to be born. */
export type ClipItem = {kind:"note";ref:string|null;body:NoteBody;parent:number|null}|{kind:"resource";ref:string;label:string;parent:number|null};
/** Copy writing literally; the canonical search-text projection trims spaces. */
export function clipboardPlainText(content: Fragment): string {
  return content.textBetween(0, content.size, "\n", node => node.type.name === "hard_break" ? "\n"
    : node.type.name === "image" ? node.attrs.alt ?? ""
    : node.type.name === "resource_embed" ? node.attrs.label ?? node.attrs.resource_ref : "");
}

/** A line break within a prose note is an inline node, including consecutive and trailing breaks. */
export function plainTextFragment(schema: Schema, text: string, marks: readonly Mark[] = []): Fragment {
  const inline: PMNode[] = [];
  for (const [index, line] of text.split(/\r\n?|\n/u).entries()) {
    if (index) inline.push(schema.nodes.hard_break!.create());
    if (line) inline.push(schema.text(line, marks));
  }
  return Fragment.fromArray(inline);
}

export function plainClipboardBody(text: string): NoteBody {
  return bodyFromNode(noteBodySchema.nodes.body!.create(null, plainTextFragment(noteBodySchema, text)));
}

export function writeOutlineClipboard(clipboard:DataTransfer,items:readonly ClipItem[],accountId:string):void {
  const images = items.some(item => item.kind === "note" && item.body.body_pm_json.content?.some(node => node.type === "image"));
  clipboard.setData(OUTLINE_CLIPBOARD,JSON.stringify(images ? {accountId, items} : items));
  const depths:number[]=[];
  clipboard.setData("text/plain",items.map((item,index)=>{
    depths[index]=item.parent===null?0:depths[item.parent]!+1;
    return `${"  ".repeat(depths[index]!)}- ${item.kind==="note"?clipboardPlainText(noteBodySchema.nodeFromJSON(item.body.body_pm_json).content):item.label}`;
  }).join("\n"));
}
export function readOutlineClipboard(clipboard:DataTransfer, blockSelection: boolean, accountId: string):ClipItem[] {
  const own=clipboard.getData(OUTLINE_CLIPBOARD);
  if(own){
    const payload:unknown=JSON.parse(own);
    const ownAccount = payload !== null && typeof payload === "object" && "accountId" in payload && payload.accountId === accountId && "items" in payload;
    const items:unknown=ownAccount ? payload.items : payload;
    if(!Array.isArray(items))throw new TypeError("Invalid copied outline");
    return items.map((item:unknown,index):ClipItem=>{
      if(!item||typeof item!=="object"||!("parent" in item)||!("kind" in item))throw new TypeError("Invalid copied item");
      const parent=item.parent;
      if(parent!==null&&!(typeof parent==="number"&&Number.isInteger(parent)&&parent>=0&&parent<index))throw new TypeError("Copied parents must precede children");
      if(item.kind==="note"&&"ref" in item&&typeof item.ref==="string"&&parseResourceRef(item.ref)&&"body" in item&&item.body&&typeof item.body==="object"&&"body_pm_json" in item.body){
        const body = parseBody(item.body.body_pm_json);
        if (!ownAccount && body.body_pm_json.content?.some(node => node.type === "image")) throw new TypeError("This image belongs to another account");
        return {kind:"note",parent,ref:item.ref,body};
      }
      if(item.kind==="resource"&&"ref" in item&&typeof item.ref==="string"&&parseResourceRef(item.ref)&&"label" in item&&typeof item.label==="string")return {kind:"resource",parent,ref:item.ref,label:item.label};
      throw new TypeError("Invalid copied resource");
    });
  }
  const reference=clipboard.getData(RESOURCE_CLIPBOARD_TYPE);
  if(reference){
    const value:unknown=JSON.parse(reference);
    if(!value||typeof value!=="object"||!("ref" in value)||typeof value.ref!=="string"||!parseResourceRef(value.ref))throw new TypeError("Invalid copied reference");
    if (!("field" in value) || value.field !== null && value.field !== "annotation" || value.field === "annotation" && parseResourceRef(value.ref)?.scheme !== "highlight") throw new TypeError("Invalid copied reference field");
    if (value.field === "annotation") return [{kind: "note", parent: null, ref: null, body: parseBody({type: "body", attrs: {presentation: "prose"}, content: [{type: "resource_embed", attrs: {resource_ref: value.ref, field: "annotation", label: null}}]})}];
    return [{kind:"resource",ref:value.ref,label:value.ref,parent:null}];
  }
  const text = clipboard.getData("text/plain");
  const lines = text.split(/\r\n?|\n/u).filter(line => line.trim());
  const html = clipboard.getData("text/html");
  if (html) {
    try {
      const items = htmlClipboardItems(html, lines);
      if (items.length) return items;
    } catch (error) {
      // A foreign fragment can contain an atom outside the note grammar.
      if (!(error instanceof TypeError) || !text) throw error;
    }
  }
  // Item selection imports an indented outline. In prose, indentation belongs
  // to the paragraph unless the clipboard explicitly supplies list markers.
  if (!blockSelection && !lines.every(line => /^\s*[-*+]\s+/u.test(line))) {
    return lines.map(line => ({kind: "note", parent: null, ref: null, body: bodyText(line)}));
  }
  const parents:{indent:number;index:number}[]=[];
  return lines.map((line,index)=>{
    const [,space="",text=""]=/^(\s*)(?:[-*+]\s+)?(.*)$/su.exec(line)!;
    const indent=space.replaceAll("\t","  ").length;
    while(parents.length&&parents.at(-1)!.indent>=indent)parents.pop();
    const parent=parents.at(-1)?.index??null;parents.push({indent,index});
    return {kind:"note",parent,ref:null,body:bodyText(text)};
  });
}

/** parseSlice admits multiple paragraphs and unwrapped inline text. Each paragraph
 * stays a body so a soft break, link or mark keeps its place inside the bullet. */
function htmlParagraphs(element: Element): PMNode[] {
  const paragraphs: PMNode[] = [];
  let inline: PMNode[] = [];
  const flush = () => {
    if (inline.length) paragraphs.push(noteBodySchema.nodes.body!.create(null, inline));
    inline = [];
  };
  PMParser.fromSchema(noteBodySchema).parseSlice(element).content.forEach(node => {
    if (node.isInline) inline.push(node);
    else {flush(); paragraphs.push(node);}
  });
  flush();
  return paragraphs;
}

function htmlClipboardItems(html: string, plainLines: readonly string[], checkImageAlts = true): Extract<ClipItem, {kind: "note"}>[] {
  const template = document.createElement("template");
  template.innerHTML = imageAltHtml(html);
  const body = document.createElement("div"); body.append(template.content);
  const lists = [...body.querySelectorAll("ul, ol")];
  const roots = lists.filter(list => !list.parentElement?.closest("ul, ol"));
  const items: Extract<ClipItem, {kind: "note"}>[] = [];
  let listOnly = false;
  if (roots.length) {
    const rest = body.cloneNode(true) as HTMLElement;
    rest.querySelectorAll("ul, ol").forEach(list => list.remove());
    listOnly = !rest.textContent?.trim() && !rest.querySelector("img, [data-resource-ref]");
  }
  if (listOnly) {
    const visit = (list: Element, parent: number | null) => {
      for (const li of list.children) {
        if (li.tagName !== "LI") continue;
        const own = li.cloneNode(true) as HTMLElement;
        own.querySelectorAll("ul, ol").forEach(nested => nested.remove());
        const paragraphs = htmlParagraphs(own);
        let content = paragraphs[0]?.content ?? Fragment.empty;
        for (const paragraph of paragraphs.slice(1))
          content = content.append(Fragment.from(noteBodySchema.nodes.hard_break!.create())).append(paragraph.content);
        const node = paragraphs.length === 1 ? paragraphs[0]! : noteBodySchema.nodes.body!.create(null, content);
        const index = items.length;
        items.push({kind: "note", parent, ref: null, body: parseBody(node.toJSON())});
        for (const nested of li.querySelectorAll("ul, ol"))
          if (nested.parentElement?.closest("li") === li) visit(nested, index);
      }
    };
    for (const list of roots) visit(list, null);
  } else {
    for (const node of htmlParagraphs(body))
      if (node.content.size) items.push({kind: "note", parent: null, ref: null, body: parseBody(node.toJSON())});
  }
  // Some sources supply only the first line as HTML. Keep rich paragraphs when
  // they account for the nonblank lines. Lists may add markers to the plain text.
  if (plainLines.length > 1) {
    const richLines = items.flatMap(item => item.body.body_text.split("\n")).map(line => line.trim()).filter(Boolean);
    const complete = plainLines.every((line, i) => {
      const plain = line.trim();
      return plain === richLines[i] || listOnly && plain.replace(/^(?:[-*+•]|\d+[.)])\s+/u, "") === richLines[i];
    });
    if (!complete && !(checkImageAlts && omittedImagesExplainPlain(html, plainLines))) return [];
  }
  return items;
}


/** Some applications omit images from their accompanying plain-text flavor. Keep
 * the rich text only when removing the images explains the whole discrepancy. */
export function omittedImagesExplainPlain(html: string, lines: readonly string[]): boolean {
  if (!/<img\b/iu.test(html)) return false;
  try { return htmlClipboardItems(imageAltHtml(html, false), lines, false).length > 0; }
  catch (error) { if (error instanceof TypeError) return false; throw error; }
}

/** Parse in an inert template. No external image is inserted or fetched. */
export function imageAltHtml(html: string, includeAlts = true): string {
  if (!/<(?:img|picture)\b/iu.test(html)) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const image of template.content.querySelectorAll("img")) image.replaceWith(includeAlts ? image.alt || "[image omitted]" : "");
  for (const source of template.content.querySelectorAll("picture source")) source.remove();
  return template.innerHTML;
}
