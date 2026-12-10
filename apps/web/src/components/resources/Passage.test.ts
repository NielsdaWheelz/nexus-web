import assert from "node:assert/strict";
import { test } from "node:test";
import { lemma } from "./Passage";

test("a short lemma keeps its words and punctuation", () => {
  assert.deepEqual(lemma("  one\n  two, three.  ", "en", 2, 2), { head: "one two, three.", tail: null });
});

test("a long lemma keeps each end and skips punctuation after the head", () => {
  assert.deepEqual(lemma("one two, three four five six.", "en", 2, 2), { head: "one two", tail: "five six." });
});

test("a lemma segments words without spaces", () => {
  assert.deepEqual(lemma("私は東京に住んでいます。", "ja", 1, 1), { head: "私", tail: "ます。" });
});

test("a wordless lemma keeps at most 24 code points", () => {
  assert.deepEqual(lemma("★".repeat(26), undefined, 6, 2), { head: "★".repeat(24), tail: null });
});
