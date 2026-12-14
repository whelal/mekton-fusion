import { test } from "node:test";
import assert from "node:assert/strict";
import { authorizeRelay, hasTokenOn, recordQuerySender, takeQuerySender, auditLine, DAMAGE_RELAY_QUERY, CLOSE_EFFECT_QUERY } from "../module/data/damage-relay.js";

// Plain stand-ins with Foundry's shapes: Users, Actors (testUserPermission), Scenes with tokens.
const gm = { id: "gm", name: "GM", isGM: true };
const player = { id: "p1", name: "Pat", isGM: false };
const other = { id: "p2", name: "Sam", isGM: false };
const actor = (id, name, owners = []) => ({ id, name, isToken: false, testUserPermission: (u, level) => level === "OWNER" && owners.includes(u.id) });
const scene = (id, tokens) => ({ id, name: `Scene ${id}`, tokens });

const kai = actor("kai", "Kai", ["p1"]);
const thug = actor("thug", "Thug 1");
const here = scene("s1", [{ actorId: "kai", actorLink: true }, { actorId: "thug", actorLink: true }]);
const elsewhere = scene("s2", [{ actorId: "thug", actorLink: true }]);

test("relay auth: a player who owns the attacker, both on the named scene, is allowed", () => {
  assert.deepEqual(authorizeRelay({ sender: player, attacker: kai, target: thug, scene: here }), { ok: true });
});

test("relay auth: a request from a user who doesn't own the named attacker is rejected", () => {
  const r = authorizeRelay({ sender: other, attacker: kai, target: thug, scene: here });
  assert.equal(r.ok, false);
  assert.match(r.reason, /Sam doesn't own Kai/);
});

test("relay auth: a GM request is allowed, even with no attacker named", () => {
  assert.deepEqual(authorizeRelay({ sender: gm, attacker: null, target: thug, scene: here }), { ok: true });
  assert.deepEqual(authorizeRelay({ sender: gm, attacker: kai, target: thug, scene: elsewhere }), { ok: true });
});

test("relay auth: an attacker with no token on the scene is rejected", () => {
  const r = authorizeRelay({ sender: player, attacker: kai, target: thug, scene: elsewhere });
  assert.equal(r.ok, false);
  assert.match(r.reason, /Kai has no token on Scene s2/);
});

test("relay auth: unknown sender, no scene, no attacker, or a target off the scene is rejected", () => {
  assert.equal(authorizeRelay({ sender: null, attacker: kai, target: thug, scene: here }).ok, false);
  assert.equal(authorizeRelay({ sender: player, attacker: kai, target: thug, scene: null }).ok, false);
  assert.equal(authorizeRelay({ sender: player, attacker: null, target: thug, scene: here }).ok, false);
  assert.equal(authorizeRelay({ sender: player, attacker: kai, target: actor("ghost", "Ghost"), scene: here }).ok, false);
  // The target's token must be linked (an unlinked token's damage doesn't land on the world actor).
  const unlinked = scene("s3", [{ actorId: "kai", actorLink: true }, { actorId: "thug", actorLink: false }]);
  assert.equal(authorizeRelay({ sender: player, attacker: kai, target: thug, scene: unlinked }).ok, false);
});

test("hasTokenOn: a token actor counts only on its own token's scene", () => {
  const mook = { id: "m", name: "Mook", isToken: true, token: { parent: { id: "s1" } } };
  assert.equal(hasTokenOn(mook, here), true);
  assert.equal(hasTokenOn(mook, elsewhere), false);
});

test("query sender: recorded only for relay queries, read once", () => {
  const data = { actorUuid: "Actor.thug" };
  recordQuerySender("dialog", data, "p1");
  assert.equal(takeQuerySender(data), null);
  recordQuerySender(DAMAGE_RELAY_QUERY, data, "p1");
  assert.equal(takeQuerySender(data), "p1");
  assert.equal(takeQuerySender(data), null);
  const fx = {};
  recordQuerySender(CLOSE_EFFECT_QUERY, fx, "p2");
  assert.equal(takeQuerySender(fx), "p2");
  assert.equal(takeQuerySender(null), null);
});

test("audit line", () => {
  assert.equal(auditLine("Pat", "Kai", "Pinned lArm", "Thug 1"), "Pat via Kai: Pinned lArm on Thug 1");
  assert.equal(auditLine("GM", null, "4 wound to torso", "Thug 1"), "GM via (no attacker): 4 wound to torso on Thug 1");
});
