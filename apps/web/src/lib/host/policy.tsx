"use client";

// The containing document owns image delivery and recovery. Shared content has
// no dependency on Next's router or image runtime.
import { createContext, useContext, type ComponentType, type ImgHTMLAttributes, type ReactNode } from "react";
export type HostImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height"> & {
  src: string; alt: string; width?: number | `${number}`; height?: number | `${number}`;
  fill?: boolean; priority?: boolean; unoptimized?: boolean;
};
export interface HostPolicy {
  Image: ComponentType<HostImageProps>;
  recover(): void;
  project(href: string, replace?: boolean): void;
  hasSourceOffer(href: string): boolean;
  offerSource(href: string, activation: string): void;
  spendSource(activation: string): void;
}
function OriginalImage({ alt, fill, priority, unoptimized: _unoptimized, style, ...props }: HostImageProps) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={alt} loading={priority ? "eager" : props.loading ?? "lazy"} style={fill ? { position: "absolute", width: "100%", height: "100%", inset: 0, ...style } : style} />;
}
// An offered address has an owner even if the document is left before that offer settles.
type SourceReceipt = { readonly href: string; readonly activation: string; readonly phase: "Offered" | "Spent" };
const SOURCE = "nexusReaderArrival";

function currentSource(): SourceReceipt | undefined {
  // justify-type-assertion: this host alone writes the receipt key.
  return (window.history.state as { [SOURCE]?: SourceReceipt } | null)?.[SOURCE];
}

export const installedHostPolicy: HostPolicy = {
  Image: OriginalImage,
  recover: () => window.location.reload(),
  project(href, replace = false) {
    const history = window.history;
    const state = { ...history.state };
    if (!replace || currentSource()?.href !== href) delete state[SOURCE];
    history[replace ? "replaceState" : "pushState"](state, "", href);
  },
  hasSourceOffer: href => currentSource()?.href === href,
  offerSource(href, activation) {
    if (currentSource()?.activation === activation) return;
    const marker: SourceReceipt = { href, activation, phase: "Offered" };
    window.history.replaceState({ ...window.history.state, [SOURCE]: marker }, "");
  },
  spendSource(activation) {
    const marker = currentSource();
    if (marker?.activation !== activation || marker.phase === "Spent") return;
    window.history.replaceState({ ...window.history.state, [SOURCE]: { ...marker, phase: "Spent" } }, "");
  },
};
const Context = createContext<HostPolicy>(installedHostPolicy);
export function HostPolicyProvider({ value, children }: { value: HostPolicy; children: ReactNode }) {
  return <Context value={value}>{children}</Context>;
}
export const useHostPolicy = () => useContext(Context);
const NavigationContext = createContext<string | null>(null);
export function NavigationIdentity({ value, children }: { value: string; children: ReactNode }) {
  return <NavigationContext value={value}>{children}</NavigationContext>;
}
export const useNavigationIdentity = () => useContext(NavigationContext);
