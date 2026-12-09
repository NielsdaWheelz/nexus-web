import { onRoad, type Maker, type RunnableRoad, type Stop } from "./selection";
import type { Selection } from "./wire";

export type Cursor = Readonly<{ road: string; stop: string | null }>;
export type Move = "up" | "down" | "left" | "right" | "home" | "end";

const runnable = (makers: readonly Maker[]) =>
  makers.flatMap(maker => maker.families.flatMap(family => family.roads.filter(road => road.kind === "Runnable")));

export function standing(road: RunnableRoad, selection: Selection | null): Stop | null {
  return (onRoad(road, selection) ? road.ladder.find(stop => stop.key === selection?.reasoning) : undefined) ?? road.default;
}

export function settle(makers: readonly Maker[], selection: Selection | null, cursor: Cursor | null): Cursor | null {
  const roads = runnable(makers);
  const road = roads.find(road => road.key === cursor?.road) ?? roads.find(road => onRoad(road, selection)) ?? roads[0];
  if (!road) return null;
  const stop = cursor?.road === road.key && road.ladder.some(stop => stop.key === cursor.stop)
    ? cursor.stop : standing(road, selection)?.key ?? null;
  return { road: road.key, stop };
}

export function move(makers: readonly Maker[], selection: Selection | null, at: Cursor, key: Move): Cursor {
  const roads = runnable(makers);
  const index = roads.findIndex(road => road.key === at.road);
  const road = roads[index];
  if (!road) throw new Error("move requires a settled cursor");
  if (key === "up" || key === "down") {
    const next = roads[index + (key === "up" ? -1 : 1)];
    return next ? { road: next.key, stop: standing(next, selection)?.key ?? null } : at;
  }
  const last = road.ladder.length - 1;
  const stop = road.ladder.findIndex(stop => stop.key === at.stop);
  const target = key === "end" ? last : key === "home" || stop < 0 ? 0
    : Math.max(0, Math.min(last, stop + (key === "left" ? -1 : 1)));
  return { road: road.key, stop: road.ladder[target].key };
}

export function find(makers: readonly Maker[], selection: Selection | null, at: Cursor, text: string): Cursor {
  const query = text.toLowerCase();
  const families = makers.flatMap(maker => maker.families);
  const index = families.findIndex(family => family.roads.some(road => road.key === at.road));
  const start = index + ([...text].length === 1 ? 1 : 0);
  for (const family of [...families.slice(start), ...families.slice(0, start)]) {
    if (!family.label.toLowerCase().split(/[ -]+/).some(word => word.startsWith(query))) continue;
    const road = family.roads.find(road => road.kind === "Runnable");
    if (road) return { road: road.key, stop: standing(road, selection)?.key ?? null };
  }
  return at;
}
