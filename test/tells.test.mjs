import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadTells, findTells, flagAssignment } from "../scripts/lib/tells.mjs";
import { fixedText } from "../scripts/lib/layout.mjs";

const load = (t) => JSON.parse(readFileSync(new URL(`../fixtures/${t}.json`, import.meta.url), "utf8"));

test("the tells list has at least 40 entries and each compiles", () => {
  const t = loadTells();
  assert.ok(t.length >= 40);
  for (const x of t) assert.ok(x.label && x.tell && x.re instanceof RegExp);
});

test("fixtures have no tells", () => {
  for (const t of ["worksheet", "lab", "quiz", "cer"]) assert.deepEqual(flagAssignment(load(t)), [], t);
});

test("fixed template wording has no tells", () => {
  for (const s of fixedText()) assert.deepEqual(findTells(s), [], s);
});

test("common tells are caught", () => {
  const cases = {
    "Let's delve into this fascinating topic.": ["let's", "delve", "fascinating"],
    "Water moves — fast.": ["em dash"],
    "Great work! \u{1F680}": ["encouragement", "exclamation mark", "emoji"],
    "It is not just water but also air.": ["not just X but Y"],
    "Write a clear, concise, and engaging answer.": ["rule of three adjectives"],
    "Imagine you are a cell.": ["imagine"],
    "Have you ever wondered why it rains?": ["have you ever wondered"],
    "In conclusion, cells are small.": ["in conclusion"],
    "Remember, label the axes.": ["remember,"],
    "**Key idea:** cells": ["bold label"],
    "The membrane plays a crucial role.": ["crucial", "plays a key role"]
  };
  for (const [text, labels] of Object.entries(cases)) {
    const got = findTells(text).map((h) => h.label);
    for (const l of labels) assert.ok(got.includes(l), `${text} -> ${l} (got ${got})`);
  }
});

test("plain science wording is not flagged", () => {
  for (const s of ["The membrane lets water pass through.", "Record the mass of each egg.", "Explain why the ball slows down.", "It lets water in."])
    assert.deepEqual(findTells(s), [], s);
});
