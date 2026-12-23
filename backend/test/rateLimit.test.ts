import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FailureLimiter } from "../src/rateLimit.js";

describe("failed-login limiter", () => {
  it("blocks after the limit and recovers when the window passes", () => {
    const limiter = new FailureLimiter(3, 1000);
    for (let i = 0; i < 3; i++) limiter.record("a", 100);
    assert.equal(limiter.isBlocked("a", 200), true);
    assert.equal(limiter.isBlocked("b", 200), false);
    assert.equal(limiter.isBlocked("a", 1200), false);
  });

  it("clears on success", () => {
    const limiter = new FailureLimiter(1, 1000);
    limiter.record("a", 100);
    limiter.clear("a");
    assert.equal(limiter.isBlocked("a", 200), false);
  });
});
