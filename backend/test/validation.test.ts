import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createNoteSchema, loginSchema, registerSchema } from "../src/validate.js";

describe("validation — server-side input rules", () => {
  it("rejects invalid registration", () => {
    assert.equal(registerSchema.safeParse({ email: "not-an-email", password: "short", name: "" }).success, false);
  });

  it("accepts valid registration", () => {
    assert.equal(
      registerSchema.safeParse({ email: "a@b.co", password: "Password123!", name: "Ada" }).success,
      true
    );
  });

  it("rejects empty login password", () => {
    assert.equal(loginSchema.safeParse({ email: "a@b.co", password: "" }).success, false);
  });

  it("rejects over-long note titles (authorization boundary still needs owner check)", () => {
    assert.equal(createNoteSchema.safeParse({ title: "x".repeat(121) }).success, false);
    assert.equal(createNoteSchema.safeParse({ title: "ok", content: "hello" }).success, true);
  });
});

describe("authorization rules (pure logic mirror of notes.ts)", () => {
  function canDelete(noteOwnerId: string, actorId: string, role: string): boolean {
    return noteOwnerId === actorId || role === "admin";
  }
  it("owner can delete, stranger cannot, admin can", () => {
    assert.equal(canDelete("u1", "u1", "user"), true);
    assert.equal(canDelete("u1", "u2", "user"), false);
    assert.equal(canDelete("u1", "u2", "admin"), true);
  });
});
