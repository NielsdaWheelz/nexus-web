import { proxySession } from "@/lib/api/proxy";

export const runtime = "nodejs";

async function image(request: Request, {params}: {params: Promise<{id: string}>}): Promise<Response> {
  const {id} = await params;
  return proxySession(request, `/authored/images/${encodeURIComponent(id)}`, "AuthoredImage");
}

export {image as GET, image as PUT};
