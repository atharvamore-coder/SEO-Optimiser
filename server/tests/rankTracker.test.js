import assert from "node:assert/strict";
import { describe, it } from "node:test";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";

const { default: app } = await import("../server.js");

describe("rank-tracker routes auth guard (no database)", () => {
  it("GET /api/rank-tracker/list returns 401 without a token", async () => {
    const res = await request(app).get("/api/rank-tracker/list");
    assert.equal(res.status, 401);
  });

  it("POST /api/rank-tracker/track returns 401 without a token", async () => {
    const res = await request(app)
      .post("/api/rank-tracker/track")
      .send({ keyword: "seo", targetDomain: "example.com" });
    assert.equal(res.status, 401);
  });

  it("GET /api/rank-tracker/someid returns 401 without a token", async () => {
    const res = await request(app).get("/api/rank-tracker/someid");
    assert.equal(res.status, 401);
  });

  it("DELETE /api/rank-tracker/someid returns 401 without a token", async () => {
    const res = await request(app).delete("/api/rank-tracker/someid");
    assert.equal(res.status, 401);
  });
});
