import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPrivateIp, validateUrl } from "../services/urlValidator.js";

describe("urlValidator", () => {
  it("isPrivateIp identifies private, loopback, and public IPs accurately", () => {
    assert.equal(isPrivateIp("10.1.1.1"), true);
    assert.equal(isPrivateIp("8.8.8.8"), false);
    assert.equal(isPrivateIp("::1"), true);
    assert.equal(isPrivateIp("::ffff:127.0.0.1"), true);
    assert.equal(isPrivateIp("172.16.0.1"), true);
    assert.equal(isPrivateIp("192.168.1.1"), true);
    assert.equal(isPrivateIp("169.254.169.254"), true);
    assert.equal(isPrivateIp("100.64.0.1"), true);
    assert.equal(isPrivateIp("0.0.0.0"), true);
  });

  const rejectedUrls = [
    "localhost",
    "127.0.0.1",
    "10.0.0.5",
    "192.168.1.1",
    "169.254.169.254",
    "http://[::1]/",
    "file:///etc/passwd",
    "ftp://example.com",
    "http://user:pw@example.com",
    "http://example.com:8080",
  ];

  for (const url of rejectedUrls) {
    it(`rejects unsafe URL: ${url}`, async () => {
      await assert.rejects(() => validateUrl(url));
    });
  }
});
