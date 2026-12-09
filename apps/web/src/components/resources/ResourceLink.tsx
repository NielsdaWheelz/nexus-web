"use client";
import type {Schema} from "@/lib/api/wire";
import {usePaneRuntime} from "@/lib/panes/paneRuntime";
import {activateTargetLink} from "@/lib/panes/targetLinkActivation";
import ResourceReference from "./ResourceReference";

export default function ResourceLink({item, label}: {item: Schema<"ResourceItemOut">; label?: string}) {
  const runtime = usePaneRuntime();
  return <ResourceReference item={item} label={label}
    open={(href, event, labelHint) => activateTargetLink({event, runtime, target: {href, labelHint}})}/>;
}
