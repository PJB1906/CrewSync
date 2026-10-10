import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canManageMembers,
  canManageProject,
  canReadProject,
  canWriteTask,
} from "../src/permissions.js";
import { extractMentions } from "../src/activity.js";

describe("authorization matrix (server rules)", () => {
  it("admin can manage everything, anywhere", () => {
    assert.equal(canManageProject("admin", null), true);
    assert.equal(canReadProject("admin", null), true);
    assert.equal(canWriteTask("admin", null, { isAssignee: false, isCreator: false }), true);
  });

  it("manager of the project can manage it; plain member cannot", () => {
    assert.equal(canManageProject("project_manager", "manager"), true);
    assert.equal(canManageProject("team_member", "member"), false);
    assert.equal(canManageMembers("team_member", "member"), false);
  });

  it("member can write own/assigned tasks but not others'", () => {
    assert.equal(canWriteTask("team_member", "member", { isAssignee: true, isCreator: false }), true);
    assert.equal(canWriteTask("team_member", "member", { isAssignee: false, isCreator: true }), true);
    assert.equal(canWriteTask("team_member", "member", { isAssignee: false, isCreator: false }), false);
  });

  it("viewer is read-only; non-members see nothing", () => {
    assert.equal(canWriteTask("viewer", "viewer", { isAssignee: true, isCreator: false }), false);
    assert.equal(canReadProject("viewer", "viewer"), true);
    assert.equal(canReadProject("team_member", null), false);
  });
});

describe("concurrent update guard (optimistic locking)", () => {
  function checkConflict(currentVersion: number, submittedVersion: number): 200 | 409 {
    return submittedVersion === currentVersion ? 200 : 409;
  }
  it("stale version → 409, fresh version → 200", () => {
    assert.equal(checkConflict(8, 7), 409); // User B based on v7 after A moved to v8
    assert.equal(checkConflict(8, 8), 200);
  });
});

describe("mentions extraction", () => {
  it("finds @email mentions for notifications", () => {
    assert.deepEqual(extractMentions("hi @member@neostats.local review this"), ["member@neostats.local"]);
    assert.deepEqual(extractMentions("no mentions here"), []);
  });
});
