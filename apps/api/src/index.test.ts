import { expect, test } from "bun:test";
import { app } from "./index";

test("GET /health returns ok", async () => {
  const res = await app.request("/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok", service: "vect3d-font-studio-api" });
});
