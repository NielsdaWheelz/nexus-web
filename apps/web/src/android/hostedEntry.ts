import { beginBrowserEntry } from "@/lib/authored/browserEntryLaunch";

if (location.pathname !== "/share" && !("nexusApp" in window)) {
  const launch = beginBrowserEntry();
  // The initial app module may fail before the parser has created the body.
  const failed = (event: Event) => {
    const moduleLoadFailed = event.target instanceof HTMLScriptElement && event.target.type === "module";
    const exception = event instanceof ErrorEvent && event.target === window &&
      event.filename.startsWith(location.origin + "/_nexus/app/assets/");
    if (!window.nexusBrowserEntry || !(moduleLoadFailed || exception)) return;
    launch.controller.abort();
    window.nexusBrowserEntry.release();
    delete window.nexusBrowserEntry;
    const show = () => {
      const retry = document.createElement("a");
      retry.href = location.href;
      retry.textContent = "retry";
      const failure = document.createElement("p");
      failure.setAttribute("role", "alert");
      failure.append("couldn’t open your workspace. ", retry);
      document.body.prepend(failure);
    };
    if (document.body) show();
    else document.addEventListener("DOMContentLoaded", show, {once: true});
  };
  window.addEventListener("error", failed, true);
  window.nexusBrowserEntry = {...launch, release() {
    window.removeEventListener("error", failed, true);
    launch.release();
  }};
}
