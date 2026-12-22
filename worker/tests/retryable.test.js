import assert from "node:assert/strict";
import dns from "node:dns";
import { EventEmitter } from "node:events";
import https from "node:https";
import { afterEach, describe, it, mock } from "node:test";
import { fetchHtml } from "../services/safeFetch.js";

const mockPublicDns = () => {
  mock.method(dns.promises, "lookup", async () => [
    { address: "93.184.216.34", family: 4 },
  ]);
  mock.method(dns, "lookup", (_host, _opts, cb) => {
    cb(null, [{ address: "93.184.216.34", family: 4 }]);
  });
};

const createFakeRequest = (handler) => {
  return (_url, _options, callback) => {
    const req = new EventEmitter();
    req.destroy = () => {};
    req.end = () => {
      setImmediate(() => handler(req, callback));
    };
    return req;
  };
};

describe("safeFetch retryable error tagging", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it("tags timeout (ETIMEDOUT) errors as retryable", async () => {
    mockPublicDns();
    mock.method(
      https,
      "request",
      createFakeRequest((req) => {
        const err = new Error("connect ETIMEDOUT");
        err.code = "ETIMEDOUT";
        req.emit("error", err);
      })
    );

    await assert.rejects(
      () => fetchHtml("https://example.com"),
      (err) => err.retryable === true
    );
  });

  it("tags ECONNRESET, ECONNREFUSED, and EAI_AGAIN errors as retryable", async () => {
    for (const code of ["ECONNRESET", "ECONNREFUSED", "EAI_AGAIN"]) {
      mock.restoreAll();
      mockPublicDns();
      mock.method(
        https,
        "request",
        createFakeRequest((req) => {
          const err = new Error(`network error ${code}`);
          err.code = code;
          req.emit("error", err);
        })
      );

      await assert.rejects(
        () => fetchHtml("https://example.com"),
        (err) => err.retryable === true
      );
    }
  });

  it("tags HTTP 5xx responses as retryable", async () => {
    mockPublicDns();
    mock.method(
      https,
      "request",
      createFakeRequest((_req, callback) => {
        const res = new EventEmitter();
        res.statusCode = 503;
        res.headers = { "content-type": "text/html" };
        res.resume = () => {};
        res.destroy = () => {};
        callback(res);
      })
    );

    await assert.rejects(
      () => fetchHtml("https://example.com"),
      (err) => err.retryable === true && /503/.test(err.message)
    );
  });

  it("marks HTTP 4xx responses as NOT retryable", async () => {
    mockPublicDns();
    mock.method(
      https,
      "request",
      createFakeRequest((_req, callback) => {
        const res = new EventEmitter();
        res.statusCode = 404;
        res.headers = { "content-type": "text/html" };
        res.resume = () => {};
        res.destroy = () => {};
        callback(res);
      })
    );

    await assert.rejects(
      () => fetchHtml("https://example.com"),
      (err) => err.retryable !== true && /404/.test(err.message)
    );
  });

  it("marks blocked private/loopback addresses as NOT retryable", async () => {
    for (const blockedUrl of ["http://127.0.0.1/", "http://10.0.0.5/", "http://localhost/"]) {
      await assert.rejects(
        () => fetchHtml(blockedUrl),
        (err) => err.retryable !== true
      );
    }
  });
});
