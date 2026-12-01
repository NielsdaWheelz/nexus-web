import { proxyJarvisIntegration } from "@/lib/api/proxy";

export const runtime = "nodejs";

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyJarvisIntegration(request, (await params).path, "library");
}

export { handle as GET, handle as POST };
