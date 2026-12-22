import assert from "node:assert/strict";
import { describe, it } from "node:test";
import jwt from "jsonwebtoken";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";

const { default: app } = await import("../server.js");

describe("auth routes (no database)", () => {
  it("POST /api/auth/register with empty body returns 400 and success:false", async () => {
    const res = await request(app).post("/api/auth/register").send({});
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  it("POST /api/auth/register with an invalid email returns 400", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Test User", email: "not-an-email" });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  it("POST /api/auth/login with empty body returns 400", async () => {
    const res = await request(app).post("/api/auth/login").send({});
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  it("GET /api/auth/user with no Authorization header returns 401", async () => {
    const res = await request(app).get("/api/auth/user");
    assert.equal(res.status, 401);
  });

  it("GET /api/auth/user with malformed Bearer token returns 401", async () => {
    const res = await request(app)
      .get("/api/auth/user")
      .set("Authorization", "Bearer not-a-real-token");
    assert.equal(res.status, 401);
  });

  it("GET /api/auth/user with token signed using a different secret returns 401", async () => {
    const badToken = jwt.sign({ userId: "12345" }, "wrong-secret", {
      expiresIn: "1h",
    });
    const res = await request(app)
      .get("/api/auth/user")
      .set("Authorization", `Bearer ${badToken}`);
    assert.equal(res.status, 401);
  });
});
