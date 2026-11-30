import { expect, test } from "bun:test";
import App from "./App";

// Phase 0 smoke test: the component module loads. Real component tests (Vitest) land in Phase 3.
test("App component loads", () => {
  expect(typeof App).toBe("function");
});
