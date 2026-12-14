import { expect, test } from "vitest";
import { visible, pages, arabic } from "./model";
test("translated navigation and filters", () => {
  expect(pages.length).toBe(20);
  expect(arabic.length).toBe(pages.length);
  expect(visible(6, { category: "funding" })).toBe(false);
  expect(visible(9, { score: { priority: "High" } })).toBe(true);
});
