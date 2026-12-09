import {imageDigest} from "./imageDigest";
import {authoredImageFits, MAX_IMAGE_BYTES, type CapturedImage} from "@nexus/authored/types";

export type Failure = "too_large" | "unsupported" | "malformed";
export type DecodeRequest = {bytes:ArrayBuffer; declaredMime:string; nativePicker:boolean};
export type DecodedImage = Omit<CapturedImage,"id"> & {preview: Blob};
export type DecodeReply = DecodedImage | {failure: Failure};
const fail = (reason: Failure): never => {throw new Error(reason);};
const crcTable = Uint32Array.from({length:256}, (_, value) => {
  for (let bit=0; bit<8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function pngCrc(data:Uint8Array, start:number, end:number) {
  let crc = -1;
  for (let at=start; at<end; at++) crc = crcTable[(crc ^ data[at]!) & 255]! ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}
// Chunk lengths through stop have already been checked.
function checkPngCrcs(data:Uint8Array, view:DataView, stop:number) {
  for (let at=8; at<stop;) {
    const start=at+4, end=at+8+view.getUint32(at);
    if (pngCrc(data,start,end)!==view.getUint32(end)) fail("malformed");
    at=end+4;
  }
}
function dimensions(width:number,height:number) {
  if (!width || !height) fail("malformed");
  if (!authoredImageFits(width,height)) fail("too_large");
}
async function decodedDimensions(bytes:ArrayBuffer, preview:Blob, nativePicker:boolean, checkPng?:()=>void) {
  if (nativePicker && typeof ImageDecoder !== "undefined" && await ImageDecoder.isTypeSupported(preview.type)) {
    const decoder = new ImageDecoder({data:bytes,type:preview.type,colorSpaceConversion:"none"});
    try {
      const decoding = decoder.decode({frameIndex:0,completeFramesOnly:true});
      // The codec can inflate pixels while this worker verifies the exact chunk bytes.
      try {checkPng?.();} catch (error) {
        void decoding.then(({image})=>image.close(),()=>{});
        throw error;
      }
      const {image,complete} = await decoding;
      try {
        if (!complete) fail("malformed");
        const track = decoder.tracks.selectedTrack;
        if (!track) fail("malformed");
        else if (track.animated || track.frameCount !== 1) fail("unsupported");
        return {width:image.displayWidth,height:image.displayHeight};
      } finally {image.close();}
    } finally {decoder.close();}
  }
  checkPng?.();
  const bitmap = await createImageBitmap(preview,{imageOrientation:"from-image"});
  try {return {width:bitmap.width,height:bitmap.height};}
  finally {bitmap.close();}
}
// A browser may paint an incomplete JPEG. Walk segment boundaries, also skipping
// escaped ff and restart markers inside entropy-coded scans, until actual EOI.
function jpegComplete(data:Uint8Array, view:DataView) {
  let at=2, inScan=false, seenScan=false;
  while (at<data.length) {
    if (inScan) {at=data.indexOf(0xff,at); if (at<0) break;}
    if (data[at++]!==0xff) fail("malformed");
    while(data[at]===0xff) at++;
    const marker=data[at++];
    if (marker===0xd9) return seenScan;
    if (marker===undefined) break;
    if (inScan && (marker===0 || marker>=0xd0 && marker<=0xd7)) continue;
    inScan=false;
    if (marker===1) continue;
    if (marker===0 || marker===0xd8 || marker>=0xd0 && marker<=0xd7 || at+2>data.length) fail("malformed");
    const size=view.getUint16(at);
    if (size<2 || at+size>data.length) fail("malformed");
    if (marker===0xe2 && size>=6 && view.getUint32(at+2)===0x4d504600) fail("unsupported"); // APP2 MPF directory
    if (marker>=0xc0 && marker<=0xcf && ![0xc4,0xc8,0xcc].includes(marker)) dimensions(view.getUint16(at+5),view.getUint16(at+3));
    if (marker===0xda) {inScan=true; seenScan=true;}
    at+=size;
  }
  return false;
}
interface WorkerScope {
  onmessage: ((event: MessageEvent<DecodeRequest>) => void) | null;
  postMessage(message: DecodeReply, transfer?: Transferable[]): void;
}
const scope = self as unknown as WorkerScope;
// Browser decoders often silently decode the first frame of an animated image.
// Read container lengths so compressed pixels cannot be mistaken for chunk tags.
scope.onmessage = async ({data:{bytes,declaredMime,nativePicker}}) => {
  try {
    if (bytes.byteLength > MAX_IMAGE_BYTES) fail("too_large");
    const data = new Uint8Array(bytes), view = new DataView(bytes);
    const tag = (at:number) => String.fromCharCode(...data.subarray(at, at+4));
    let mime: "image/png" | "image/jpeg" | "image/webp";
    let checkPng: (()=>void) | undefined;
    if (tag(0) === "\x89PNG" && view.getUint32(4) === 0x0d0a1a0a) {
      mime = "image/png";
      if (data.length < 33 || tag(12) !== "IHDR") fail("malformed");
      dimensions(view.getUint32(16),view.getUint32(20));
      let end = false;
      for (let at = 8; at + 12 <= data.length;) {
        const start=at+4, name = tag(start), size = view.getUint32(at); at += size + 12;
        if (at > data.length || !nativePicker && view.getUint32(at-4)!==pngCrc(data,start,at-4)) fail("malformed");
        if (name === "acTL") {
          if (nativePicker) checkPngCrcs(data,view,at);
          fail("unsupported");
        }
        if (name === "IEND") {if (size !== 0 || at !== data.length) fail("malformed"); end = true; break;}
      }
      if (!end) fail("malformed");
      if (nativePicker) checkPng = () => checkPngCrcs(data,view,data.length);
    } else if (tag(0) === "RIFF" && tag(8) === "WEBP") {
      mime = "image/webp";
      const end = view.getUint32(4,true) + 8;
      if (end > data.length || end < 20) fail("malformed");
      for (let at = 12; at+8 <= end;) {
        const name = tag(at), size = view.getUint32(at+4,true);
        const bits = at + 8;
        if (name === "VP8X" && size >= 10) dimensions(1+(data[bits+4]! | data[bits+5]! << 8 | data[bits+6]! << 16),1+(data[bits+7]! | data[bits+8]! << 8 | data[bits+9]! << 16));
        if (name === "VP8L" && size >= 5) {const n = view.getUint32(bits+1,true); dimensions(1+(n&0x3fff),1+((n>>>14)&0x3fff));}
        if (name === "VP8 " && size >= 10) dimensions(view.getUint16(bits+6,true)&0x3fff,view.getUint16(bits+8,true)&0x3fff);
        if (name === "ANIM" || name === "ANMF" || name === "VP8X" && (data[at+8]! & 2)) fail("unsupported");
        at += 8 + size + size%2;
        if (at > end) fail("malformed");
      }
    } else if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
      mime = "image/jpeg";
      if (!jpegComplete(data,view)) fail("malformed");
    }
    else return fail(declaredMime === "image/jpeg" || declaredMime === "image/png" || declaredMime === "image/webp" ? "malformed" : "unsupported");
    if (declaredMime && declaredMime !== "application/octet-stream" && declaredMime !== mime) {
      checkPng?.();
      fail("unsupported");
    }
    // Decode and display the same captured original.
    const preview = new Blob([bytes],{type:mime});
    const [{width,height}, sha256] = await Promise.all([decodedDimensions(bytes,preview,nativePicker,checkPng),imageDigest(bytes)]);
    dimensions(width,height);
    scope.postMessage({mime,width,height,sha256,bytes,preview}, [bytes]);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    scope.postMessage({failure:reason === "unsupported" || reason === "too_large" ? reason : "malformed"});
  }
};
