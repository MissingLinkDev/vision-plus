import { test } from "node:test";
import assert from "node:assert/strict";
import { feetToPixels } from "./range.ts";

test("converts feet to pixels using grid scale and dpi", () => {
  assert.equal(feetToPixels(30, 150, 5), 900);
});

test("rounds to integer pixels", () => {
  assert.equal(feetToPixels(7, 100, 3), 233);
});

test("clamps negative or non-finite ranges to 0", () => {
  assert.equal(feetToPixels(-5, 150, 5), 0);
  assert.equal(feetToPixels(NaN, 150, 5), 0);
  assert.equal(feetToPixels(Infinity, 150, 5), 0);
});

test("falls back to multiplier=5 when given 0 or non-finite", () => {
  assert.equal(feetToPixels(30, 150, 0), 900);
  assert.equal(feetToPixels(30, 150, NaN), 900);
});
