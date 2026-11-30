import { expect, test } from "bun:test";
import * as engine from "./index";

// Phase 0 smoke test: the package loads. Real unit tests land in Phase 1.
test("geometry-engine index loads", () => {
  expect(engine).toBeDefined();
});
