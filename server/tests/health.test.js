import assert from "node:assert/strict";
import { describe, it } from "node:test";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";

const { default: app } = await import("../server.js");

describe("health and base routes", () => {
  it("GET /health returns 200 and { status: 'ok' }", async () => {
    const res = await request(app).get("/health");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: "ok" });
  });

  it("GET / returns 200 and text containing 'SEO Rank Tracker'", async () => {
    const res = await request(app).get("/");
    assert.equal(res.status, 200);
    assert.match(res.text, /SEO Rank Tracker/);
  });

  it("GET /does-not-exist returns 404", async () => {
    const res = await request(app).get("/does-not-exist");
    assert.equal(res.status, 404);
  });
});
