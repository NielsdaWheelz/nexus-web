import { SRCSET_CANDIDATES } from "@/lib/text/srcset";
import { ApiError } from "@/lib/api/client";
import type { ReaderSource } from "@/lib/documentReader/ports";
import { readerDocument, type ReaderDocumentOut } from "@/lib/documentReader/model";
import type { EditionLease, PinMember } from "./pins";

export const editionMember = (lease: EditionLease, role: string, source?: string): PinMember | undefined =>
  lease.manifest.components.find(member => member.role === role && (source === undefined || member.source === source) && member.coverage === "present");

export async function readEdition<T>(lease: EditionLease, role: string, signal?: AbortSignal, source?: string): Promise<T> {
  const member = editionMember(lease, role, source);
  if (!member) throw new ApiError(404, "E_LOCAL_CONTENT_UNAVAILABLE", "this component isn’t on this device");
  let response: Response;
  try { response = await fetch(lease.memberUrl(member.key), { signal }); }
  catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "E_LOCAL_CONTENT_UNAVAILABLE", "the saved component couldn’t be read");
  }
  if (!response.ok) throw new ApiError(response.status, "E_LOCAL_CONTENT_UNAVAILABLE", "the saved component couldn’t be read");
  return response.json();
}

const assetUrls = new WeakMap<EditionLease, ReadonlyMap<string, string>>();

export function editionHtml(html: string, lease: EditionLease): string {
  const root = document.createElement("template");
  root.innerHTML = html;
  let urls = assetUrls.get(lease);
  if (!urls) {
    urls = new Map(lease.manifest.components.flatMap(member =>
      member.coverage === "present" && ["image", "asset", "artwork"].includes(member.role)
        ? [[member.source, lease.memberUrl(member.key)] as const] : []));
    assetUrls.set(lease, urls);
  }
  function local(source: string): string {
    const fragment = source.indexOf("#");
    const absolute = fragment > 0 ? source.slice(0, fragment) : source;
    const saved = urls?.get(absolute);
    return saved ? saved + (fragment > 0 ? source.slice(fragment) : "") : source;
  }
  for (const element of root.content.querySelectorAll("img,source,svg image,svg use")) {
    const attributes = element.namespaceURI === "http://www.w3.org/2000/svg" ? ["href", "xlink:href"] : ["src"];
    for (const attr of attributes) {
      const source = element.getAttribute(attr);
      if (source !== null) element.setAttribute(attr, local(source));
    }
    const srcset = element.getAttribute("srcset");
    if (srcset !== null) {
      element.setAttribute("srcset", Array.from(srcset.matchAll(SRCSET_CANDIDATES),
        ([, url, descriptors = ""]) => local(url) + descriptors).join(", "));
    }
  }
  return root.innerHTML;
}

export function editionReader(lease: EditionLease): ReaderSource {
  const pdf = () => {
    const member = editionMember(lease, "pdf");
    if (!member) throw new ApiError(404, "E_LOCAL_CONTENT_UNAVAILABLE", "the saved pdf couldn’t be read");
    return { url: lease.memberUrl(member.key), expiresAtMs: null };
  };
  return {
    async load(signal) {
      const reply = await readEdition<{ data: ReaderDocumentOut; navigation_key?: string | null }>(lease, "reader", signal);
      const doc = readerDocument(reply.data, reply.navigation_key);
      if (doc.kind === "pdf") return { ...doc, file: { ...doc.file, ...pdf() } };
      return { ...doc, units: doc.units.map(unit => ({ ...unit, html: editionHtml(unit.html, lease) })) };
    },
    async refreshPdf() { return pdf(); },
  };
}
