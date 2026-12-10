import type { ArtworkSource } from "@/components/ui/Artwork";
import type { PlaybackSource } from "@/lib/actions/playbackSource";
import type { Schema } from "@/lib/api/wire";
import type { PlayerDescriptor } from "@/lib/player/playerRuntime";
import type { ItemLinkSource } from "@/lib/resourceGraph/links";
import type { ReturnFocusTarget } from "@/lib/ui/overlay";
import type { OpenIntent } from "@/lib/ui/targetActivation";
import type { WorkspaceTargetActivationRequest } from "@/lib/workspace/targetActivation";
import type { VerbId } from "./catalog";

export type MediaThing = Readonly<{
  kind: "Media";
  href: string;
  summary: Schema<"MediaSummaryOut">;
  playbackSource: PlaybackSource | null;
  knownDescriptor: PlayerDescriptor | null;
}>;

export type Thing = MediaThing | { readonly kind: "Ref" };

export type MenuHead = Readonly<{ title: string; byline?: string | null; cover?: ArtworkSource }>;
export type OpenTarget = Omit<WorkspaceTargetActivationRequest, "disposition">;
export type MenuOrigin = Readonly<{
  opener: HTMLElement | null;
  returnFocus: ReturnFocusTarget;
  paneId: string | null;
  menuRect: DOMRectReadOnly | null;
  openIntent: OpenIntent;
  word: string;
}>;
export type HereChoice = Readonly<{ kind: "Here"; run: (origin: MenuOrigin) => void | Promise<void> }>;

export type HereRow = Readonly<{
  verb: VerbId;
  key?: string;
  word?: string;
}> & (
  | { readonly kind: "Available"; readonly run: HereChoice["run"] }
  | { readonly kind: "Blocked"; readonly reason: string }
);

export type Subject = Readonly<{
  head: MenuHead;
  thing: Thing;
  open: OpenTarget | null;
  link: ItemLinkSource | null;
  here: readonly HereRow[];
  revalidate: () => void;
}>;
