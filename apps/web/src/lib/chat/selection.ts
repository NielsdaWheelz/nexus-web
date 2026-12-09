import type { Catalog, Selection } from "./wire";

export const CHOICE_UNAVAILABLE = "this choice isn’t available now.";

type CatalogRoute = Catalog["routes"][number];
type CatalogModel = CatalogRoute["models"][number];
export type Route = CatalogRoute["route"];
export type Stop = CatalogModel["reasoning"][number];
type Unready = Exclude<Stop["chat_state"], { kind: "Selectable" }> | Exclude<CatalogRoute["readiness"], { kind: "Ready" }>;

type RoadIdentity = Readonly<{ key: string; route: CatalogRoute; model: CatalogModel; mode: string | null; tag: string }>;
export type RunnableRoad = RoadIdentity & Readonly<{ kind: "Runnable"; ladder: readonly [Stop, ...Stop[]]; default: Stop | null }>;
export type Road = RunnableRoad | (RoadIdentity & Readonly<{ kind: "Unrunnable"; reason: string }>);
export type Family = Readonly<{ key: string; label: string; roads: readonly Road[] }>;
export type Maker = Readonly<{ label: CatalogModel["maker"]; families: readonly Family[] }>;

export type Selected = { readonly kind: "Selected"; readonly selection: Selection; readonly route: Route };
export type SelectionEditor = { readonly kind: "Uninitialized" } | Selected;

const modelKeyOf = (selection: Selection) => selection.route === "ProviderApi" ? selection.model_ref : selection.model;
const routeKey = (route: Route) => route.kind === "ProviderApi" ? `ProviderApi:${route.provider}` : route.kind;

export const selectionKey = (selection: Selection) =>
  JSON.stringify([selection.route, modelKeyOf(selection), selection.reasoning]);

function wireSelection(route: Route, model: string, reasoning: string): Selection {
  return route.kind === "ProviderApi"
    ? { route: route.kind, model_ref: model, reasoning }
    : { route: route.kind, model, reasoning };
}

export function select(road: RunnableRoad, stop: Stop): Selected {
  return { kind: "Selected", route: road.route.route, selection: wireSelection(road.route.route, road.model.key, stop.key) };
}

export function onRoad(road: Road, selection: Selection | null): boolean {
  return selection !== null && selection.route === road.route.route.kind && modelKeyOf(selection) === road.model.key
    && road.model.reasoning.some(stop => stop.key === selection.reasoning && stop.mode === road.mode);
}

function makeRoad(route: CatalogRoute, model: CatalogModel, mode: string | null, refused: (s: Selection) => boolean): Road {
  const reasoning = model.reasoning.filter(stop => stop.mode === mode).sort((a, b) => a.effort_order - b.effort_order);
  const tag = route.billing.kind === "Subscription" ? route.label : "metered";
  const road = {
    key: JSON.stringify([routeKey(route.route), model.key, mode]),
    route, model, mode,
    tag: reasoning.length === model.reasoning.length ? tag : `${tag} · ${reasoning[0].mode_label}`,
  };
  if (route.readiness.kind !== "Ready") return { ...road, kind: "Unrunnable", reason: unreadyReason(route.readiness) };
  const [first, ...rest] = reasoning.filter(stop => stop.chat_state.kind === "Selectable"
    && !refused(wireSelection(route.route, model.key, stop.key)));
  if (!first) return { ...road, kind: "Unrunnable", reason: choiceUnavailable(reasoning[0]) ?? CHOICE_UNAVAILABLE };
  const ladder: readonly [Stop, ...Stop[]] = [first, ...rest];
  return { ...road, kind: "Runnable", ladder, default: ladder.find(stop => stop.chat_default) ?? null };
}

export function roster(catalog: Catalog, refused: (s: Selection) => boolean): readonly Maker[] {
  type Group = { key: string; label: string; roads: Road[] };
  const makers = new Map<Maker["label"], Map<string, Group>>();
  for (const route of catalog.routes) {
    for (const model of route.models) {
      const { key, label } = model.family;
      const families = makers.get(model.maker) ?? new Map<string, Group>();
      const family = families.get(key) ?? { key, label, roads: [] };
      for (const mode of new Set(model.reasoning.map(stop => stop.mode))) {
        family.roads.push(makeRoad(route, model, mode, refused));
      }
      if (family.roads.length === 0) continue;
      families.set(key, family);
      makers.set(model.maker, families);
    }
  }
  return [...makers].map(([label, families]) => ({ label, families: [...families.values()] }));
}

/** The server's explanation is operator voice. Display only the closed reason set. */
export function unreadyReason(state: Unready): string {
  switch (state.kind) {
    case "TemporarilyUnavailable":
      return "this provider isn’t reachable now.";
    case "OperatorActionRequired":
      switch (state.code) {
        case "codex_host_unavailable": return "this provider needs repair.";
        case "required_tool_unavailable": return "chat tools aren’t set up.";
      }
    case "Ineligible":
      switch (state.code) {
        case "unsupported_capability": return "this model can’t run chat.";
        case "selection_not_configured": return "the default model isn’t set up.";
      }
  }
}

function choiceUnavailable(stop: Stop): string | null {
  return stop.chat_state.kind === "Selectable" ? null : unreadyReason(stop.chat_state);
}

export type ResolvedSelection = {
  value: SelectionEditor;
  road: Road | null;
  stop: Stop | null;
  name: string | null;
  reason: string | null;
};

export function resolveSelection(catalog: Catalog | null, value: SelectionEditor, refused: (s: Selection) => boolean): ResolvedSelection {
  if (value.kind === "Uninitialized") return { value, road: null, stop: null, name: null, reason: null };
  const key = modelKeyOf(value.selection);
  const route = catalog?.routes.find(item => routeKey(item.route) === routeKey(value.route));
  const model = route?.models.find(item => item.key === key);
  const effort = model?.reasoning.find(item => item.key === value.selection.reasoning);
  const road = route && model && effort ? makeRoad(route, model, effort.mode, refused) : null;
  const stop = road?.kind === "Runnable" ? road.ladder.find(item => item.key === value.selection.reasoning) ?? null : null;
  const name = road?.model.family.label ?? model?.label ?? key;
  let reason = null;
  if (catalog) {
    if (refused(value.selection)) reason = CHOICE_UNAVAILABLE;
    else if (!route) reason = "this provider isn’t available now.";
    else if (route.readiness.kind !== "Ready") reason = unreadyReason(route.readiness);
    else if (!model) reason = "this model isn’t available now.";
    else if (!effort) reason = "this setting isn’t available for this model.";
    else reason = choiceUnavailable(effort);
  }
  return { value, road, stop, name, reason };
}
