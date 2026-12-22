import assert from "node:assert/strict";
import { describe, it } from "node:test";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.AUTH_RATE_LIMIT_MAX = "3";

const { default: app } = await import("../server.js");

describe("security hardening", () => {
  it("sets x-content-type-options nosniff and omits x-powered-by on /health", async () => {
    const res = await request(app).get("/health");
    assert.equal(res.status, 200);
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.equal(res.headers["x-powered-by"], undefined);
  });

  it("restricts CORS to allowed origins", async () => {
    const blockedRes = await request(app)
      .get("/health")
      .set("Origin", "https://evil.example");
    assert.equal(blockedRes.headers["access-control-allow-origin"], undefined);

    const allowedRes = await request(app)
      .get("/health")
      .set("Origin", "http://localhost:3000");
    assert.equal(
      allowedRes.headers["access-control-allow-origin"],
      "http://localhost:3000"
    );
  });

  it("rate limits POST /api/auth/login after AUTH_RATE_LIMIT_MAX requests", async () => {
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app).post("/api/auth/login").send({});
      assert.equal(res.status, 400);
    }

    const blocked = await request(app).post("/api/auth/login").send({});
    assert.equal(blocked.status, 429);
    assert.deepEqual(blocked.body, {
      success: false,
      message: "Too many requests, try again later",
    });
  });

  it("never rate limits GET /health", async () => {
    for (let i = 0; i < 30; i += 1) {
      const res = await request(app).get("/health");
      assert.equal(res.status, 200);
    }
  });
});
