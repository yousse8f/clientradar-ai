import { test, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Score } from "./Score";
test("score includes the denominator for screen readers", () => {
  expect(renderToStaticMarkup(<Score total={0} />)).toContain(
    'aria-label="0 / 100"',
  );
});
