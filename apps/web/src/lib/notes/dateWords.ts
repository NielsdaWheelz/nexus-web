import {nextWeekday, shiftLocalDate} from "@/lib/localDate";

const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function trailingDate(text: string, today: string) {
  const match = /(?:^|\s)(today|tomorrow|next week|sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)\s*$/i.exec(text);
  if (match === null) return null;
  const word = match[1]!, lower = word.toLowerCase();
  const weekday = lower === "next week" ? 1 : weekdays.findIndex(name => name.startsWith(lower));
  const date = lower === "today" ? today : lower === "tomorrow" ? shiftLocalDate(today, 1) : nextWeekday(today, weekday);
  return {word, words: text.slice(0, match.index).trimEnd(), date};
}
