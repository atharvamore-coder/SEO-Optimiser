import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simulateRank } from "../services/rankScraper.js";

describe("rankScraper (deterministic simulation)", () => {
  it("returns deep-equal output for identical inputs across calls", async () => {
    const first = await simulateRank("SEO Audit Tool", "example.com");
    const second = await simulateRank("SEO Audit Tool", "example.com");
    assert.deepEqual(first, second);
  });

  it("produces 10 unique competitors with valid positions and safe domains", async () => {
    const samples = [
      ["technical seo", "example.com"],
      ["keyword tracking", "competitor-alpha.example"],
      ["meta tags guide", "mysite.org"],
    ];

    for (const [keyword, targetDomain] of samples) {
      const result = await simulateRank(keyword, targetDomain);

      assert.equal(result.dataSource, "simulated");
      assert.ok(
        result.targetPosition >= 1 && result.targetPosition <= 20,
        `targetPosition out of range: ${result.targetPosition}`
      );
      assert.equal(result.competitors.length, 10);

      const seenPositions = new Set();
      for (const comp of result.competitors) {
        assert.ok(
          comp.position >= 1 && comp.position <= 11,
          `competitor position out of range: ${comp.position}`
        );
        assert.notEqual(comp.position, result.targetPosition);
        assert.ok(
          !seenPositions.has(comp.position),
          `duplicate position: ${comp.position}`
        );
        seenPositions.add(comp.position);

        assert.notEqual(comp.domain, targetDomain.toLowerCase());
        assert.ok(comp.domain.endsWith(".example"));
        assert.ok(
          comp.snippet.length <= 300,
          `snippet exceeded 300 chars: ${comp.snippet.length}`
        );
      }
    }
  });
});
