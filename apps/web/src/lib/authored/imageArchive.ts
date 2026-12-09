import type {CapturedImage} from "@nexus/authored/types";
import {imageDigest} from "./imageDigest";

const encoder = new TextEncoder();
function tarHeader(name:string,size:number) {
  const bytes = new Uint8Array(512);
  const field = (at:number,value:string) => bytes.set(encoder.encode(value),at);
  field(0,name); field(100,"0000600\0"); field(108,"0000000\0"); field(116,"0000000\0");
  field(124,size.toString(8).padStart(11,"0")+"\0"); field(136,"00000000000\0");
  field(148,"        "); field(156,"0"); field(257,"ustar\0"); field(263,"00");
  field(148,bytes.reduce((sum,byte)=>sum+byte,0).toString(8).padStart(6,"0")+"\0 ");
  return bytes;
}
export type RecoveryImage = CapturedImage & {conflict: boolean};
export async function* imageArchive(account_id:string, next:(after:string) => Promise<RecoveryImage|null>) {
  const images: {id:string;length:number;sha256:string;conflict:boolean}[] = [];
  let after = "";
  for (;;) {
    const image = await next(after);
    if (!image) break;
    const bytes = new Uint8Array(image.bytes);
    if (await imageDigest(image.bytes) !== image.sha256) throw new Error("frozen original differs from its saved digest");
    images.push({id:image.id,length:bytes.length,sha256:image.sha256,conflict:image.conflict});
    yield tarHeader("images/"+image.id,bytes.length); yield bytes;
    if (bytes.length%512) yield new Uint8Array(512-bytes.length%512);
    after = image.id;
  }
  const manifest = encoder.encode(JSON.stringify({account_id,row_count:images.length,images}));
  yield tarHeader("manifest.json",manifest.length); yield manifest;
  if (manifest.length%512) yield new Uint8Array(512-manifest.length%512);
  yield new Uint8Array(1024);
}
