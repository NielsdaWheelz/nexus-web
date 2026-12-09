import "@/app/workspaceFonts.css";
import ShareCapture from "@/app/share/ShareCapture";
import { MobileViewportProvider } from "@/lib/mobileShell/viewport";
import { RenderEnvironmentProvider } from "@/lib/renderEnvironment/provider";
import type { RenderEnvironment } from "@/lib/renderEnvironment/types";

export default function PackagedShareCapture({ environment }: { environment: RenderEnvironment }) {
  const params = new URLSearchParams(location.search);
  return <RenderEnvironmentProvider value={environment}>
    <MobileViewportProvider>
      <ShareCapture text={params.get("text") ?? ""} files={Number(params.get("files") ?? "0")} />
    </MobileViewportProvider>
  </RenderEnvironmentProvider>;
}
