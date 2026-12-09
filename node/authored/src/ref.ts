const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const SCHEMES = new Set(["media","library","evidence_span","content_chunk","highlight","page","note_block","fragment","message","oracle_reading","oracle_passage_anchor","external_snapshot","contributor","podcast","feed","reader_apparatus_item","passage_anchor"]);
export function isResourceRef(ref: unknown): ref is string {
  if (typeof ref !== "string") return false;
  const [scheme,id,...rest] = ref.split(":");
  return rest.length === 0 && SCHEMES.has(scheme ?? "") && UUID.test(id ?? "");
}
