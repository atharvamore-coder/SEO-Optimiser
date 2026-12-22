import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";

const { default: Analysis } = await import("../models/Analysis.js");
const { default: app } = await import("../server.js");

describe("analysis routes auth guard (no database)", () => {
  beforeEach(() => {
    Analysis.find = async () => [];
    Analysis.findById = async () => null;
    Analysis.create = async (data) => ({ _id: "test-id", ...data });
    Analysis.countDocuments = async () => 0;
    Analysis.findByIdAndDelete = async () => null;
  });

  it("GET /api/analysis/list returns 401 without a token", async () => {
    const res = await request(app).get("/api/analysis/list");
    assert.equal(res.status, 401);
  });

  it("POST /api/analysis/analyze returns 401 without a token", async () => {
    const res = await request(app)
      .post("/api/analysis/analyze")
      .send({ url: "https://example.com" });
    assert.equal(res.status, 401);
  });

  it("GET /api/analysis/anything returns 401 without a token", async () => {
    const res = await request(app).get("/api/analysis/anything");
    assert.equal(res.status, 401);
  });
});
