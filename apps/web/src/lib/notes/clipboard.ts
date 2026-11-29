/** Block clipboard carries references and explicit parent indices; notes and other
 * resources are both copied by reference. Plain text is indented lines for other apps.
 * No durable format or old clipboard grammar is read here. */
import { DOMParser as PMParser, Fragment, type Mark, type Node as PMNode, type Schema } from "prosemirror-model";
import { bodyFromNode, bodyText, noteBodySchema, parseBody, type NoteBody } from "@nexus/authored/body";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import { RESOURCE_CLIPBOARD_TYPE } from "@/lib/ui/copyText";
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

export function writeOutlineClipboard(clipboard:DataTransfer,items:readonly ClipItem[]):void {
  clipboard.setData(OUTLINE_CLIPBOARD,JSON.stringify(items));
  const depths:number[]=[];
  clipboard.setData("text/plain",items.map((item,index)=>{
    depths[index]=item.parent===null?0:depths[item.parent]!+1;
    return `${"  ".repeat(depths[index]!)}- ${item.kind==="note"?clipboardPlainText(noteBodySchema.nodeFromJSON(item.body.body_pm_json).content):item.label}`;
  }).join("\n"));
}
export function readOutlineClipboard(clipboard:DataTransfer, blockSelection = false):ClipItem[] {
  const own=clipboard.getData(OUTLINE_CLIPBOARD);
  if(own){
    const items:unknown=JSON.parse(own);
    if(!Array.isArray(items))throw new TypeError("Invalid copied outline");
    return items.map((item:unknown,index):ClipItem=>{
      if(!item||typeof item!=="object"||!("parent" in item)||!("kind" in item))throw new TypeError("Invalid copied item");
      const parent=item.parent;
      if(parent!==null&&!(typeof parent==="number"&&Number.isInteger(parent)&&parent>=0&&parent<index))throw new TypeError("Copied parents must precede children");
      if(item.kind==="note"&&"ref" in item&&typeof item.ref==="string"&&parseResourceRef(item.ref)&&"body" in item&&item.body&&typeof item.body==="object"&&"body_pm_json" in item.body)return {kind:"note",parent,ref:item.ref,body:parseBody(item.body.body_pm_json)};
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
  const html=clipboard.getData("text/html");
  if(html){
    const body=new DOMParser().parseFromString(html,"text/html").body;
    const roots=[...body.querySelectorAll("ul,ol")].filter(list=>!list.parentElement?.closest("ul,ol"));
    const rest=body.cloneNode(true) as HTMLElement;
    rest.querySelectorAll("ul,ol").forEach(list=>list.remove());
    const listOnly = roots.length > 0 && !rest.textContent?.trim() && !rest.querySelector("img, [data-resource-ref]");
    const items: Extract<ClipItem, {kind: "note"}>[] = [];
    if(listOnly){
      const visit=(list:Element,parent:number|null)=>{
        for(const li of list.children){
          if(li.tagName!=="LI")continue;
          const own=li.cloneNode(true) as HTMLElement;own.querySelectorAll("ul,ol").forEach(list=>list.remove());
          const nodes:PMNode[]=[];
          const slice=PMParser.fromSchema(noteBodySchema).parseSlice(own);
          slice.content.forEach(node=>{
            if(node.isInline)nodes.push(node);
            else {if(nodes.length)nodes.push(noteBodySchema.nodes.hard_break!.create());node.content.forEach(child=>nodes.push(child));}
          });
          const only=slice.content.firstChild;
          const node=slice.content.childCount===1&&only?.type===noteBodySchema.nodes.body?only:noteBodySchema.nodes.body!.create(null,Fragment.fromArray(nodes));
          items.push({kind:"note",parent,ref:null,body:parseBody(node.toJSON())});
          const index=items.length-1;
          for(const nested of li.querySelectorAll(":scope > ul,:scope > ol"))visit(nested,index);
        }
      };
      roots.forEach(list=>visit(list,null));
    } else {
      // parseSlice accepts any number of paragraphs. A full note document accepts exactly one.
      const slice = PMParser.fromSchema(noteBodySchema).parseSlice(body);
      let inline: PMNode[] = [];
      const paragraph = (node: PMNode) => {
        if (node.content.size) items.push({kind: "note", parent: null, ref: null, body: parseBody(node.toJSON())});
      };
      const flush = () => {
        if (inline.length) paragraph(noteBodySchema.nodes.body!.create(null, inline));
        inline = [];
      };
      slice.content.forEach(node => {
        if (node.isInline) inline.push(node);
        else {flush(); paragraph(node);}
      });
      flush();
    }
    // Some clipboards supply only the first line as HTML. Trust its structure
    // when it accounts for the text. Blank separators do not create bullets.
    const richLines = items.flatMap(item => item.body.body_text.split("\n")).map(line => line.trim()).filter(Boolean);
    if (items.length && (lines.length < 2 || lines.every((line, i) => {
      const plain = line.trim();
      return plain === richLines[i] || listOnly && plain.replace(/^(?:[-*+•]|\d+[.)])\s+/u, "") === richLines[i];
    }))) return items;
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
