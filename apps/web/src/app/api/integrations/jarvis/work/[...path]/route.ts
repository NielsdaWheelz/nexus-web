import { proxyJarvisWork } from "@/lib/api/proxy";

export const runtime = "nodejs";

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyJarvisWork(request, (await params).path);
}

export { handle as GET, handle as POST };
