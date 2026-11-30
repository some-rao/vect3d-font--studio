import { expect, test } from "bun:test";
import * as engine from "./index";

// Phase 0 smoke test: the package loads. Real unit tests land in Phase 2.
test("grid-font-engine index loads", () => {
  expect(engine).toBeDefined();
});
