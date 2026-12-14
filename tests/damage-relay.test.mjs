import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeDamageRequest, relayResult, notAppliedResult, DAMAGE_RELAY_MAX } from "../module/data/damage-relay.js";

const allowed = { locationKeys: ["head", "torso", "rArm", "lArm", "rLeg", "lLeg"], zoneKeys: ["head", "torso", "rThigh"] };
const ok = (over = {}, opts = {}) => ({ actorUuid: "Actor.abc", attackerUuid: "Actor.att", sceneId: "sceneAAAAAAAAAAA", key: "torso", dmgTotal: 5, opts, ...over });

test("sanitizeDamageRequest: a normal attack hit passes, with defaults filled in", () => {
  assert.deepEqual(sanitizeDamageRequest(ok(), allowed), {
    actorUuid: "Actor.abc", attackerUuid: "Actor.att", sceneId: "sceneAAAAAAAAAAA", key: "torso", dmgTotal: 5,
    opts: { ignoreSp: false, zone: undefined, damageType: "wound", forceStun: false, armorPiercing: false, stunMod: 0 }
  });
  const r = sanitizeDamageRequest(ok({ key: "rLeg" }, { zone: "rThigh", damageType: "bruise", forceStun: true, armorPiercing: true, stunMod: -1 }), allowed);
  assert.deepEqual(r.opts, { ignoreSp: false, zone: "rThigh", damageType: "bruise", forceStun: true, armorPiercing: true, stunMod: -1 });
});

test("sanitizeDamageRequest: ignoreSp is never accepted from the relay", () => {
  assert.equal(sanitizeDamageRequest(ok({}, { ignoreSp: true }), allowed).opts.ignoreSp, false);
});

test("sanitizeDamageRequest: only exact true turns flags on", () => {
  const r = sanitizeDamageRequest(ok({}, { forceStun: "yes", armorPiercing: 1 }), allowed);
  assert.equal(r.opts.forceStun, false);
  assert.equal(r.opts.armorPiercing, false);
});

test("sanitizeDamageRequest: refuses malformed requests", () => {
  assert.throws(() => sanitizeDamageRequest(null, allowed));
  assert.throws(() => sanitizeDamageRequest(ok({ actorUuid: "" }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({ actorUuid: 5 }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({ key: "tail" }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({ key: "__proto__" }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({ dmgTotal: "5" }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({ dmgTotal: -1 }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({ dmgTotal: NaN }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({ dmgTotal: DAMAGE_RELAY_MAX + 1 }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({}, { zone: "lLowerLeg" }), allowed));   // not in zoneKeys here
  assert.throws(() => sanitizeDamageRequest(ok({}, { damageType: "kill" }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({}, { stunMod: 0.5 }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({}, { stunMod: -50 }), allowed));
  assert.throws(() => sanitizeDamageRequest(ok({ opts: "x" }), allowed));
});

test("sanitizeDamageRequest: zero and max damage are fine; fractions truncate", () => {
  assert.equal(sanitizeDamageRequest(ok({ dmgTotal: 0 }), allowed).dmgTotal, 0);
  assert.equal(sanitizeDamageRequest(ok({ dmgTotal: DAMAGE_RELAY_MAX }), allowed).dmgTotal, DAMAGE_RELAY_MAX);
  assert.equal(sanitizeDamageRequest(ok({ dmgTotal: 4.7 }), allowed).dmgTotal, 4);
});

test("relayResult: drops the Stun Roll object, keeps its numbers", () => {
  const applied = { after: 3, state: "ok", stun: { total: 4, stunVal: 7, conscious: true, roll: { evaluate() {} } } };
  const r = relayResult(applied);
  assert.deepEqual(r.stun, { total: 4, stunVal: 7, conscious: true });
  assert.equal(r.after, 3);
  assert.doesNotThrow(() => JSON.stringify(r));
  assert.equal(relayResult({ after: 0, stun: null }).stun, null);
});

test("notAppliedResult: reads as no damage, carries the reason", () => {
  const r = notAppliedResult("no GM online", "bruise");
  assert.equal(r.notApplied, "no GM online");
  assert.equal(r.after, 0);
  assert.equal(r.state, "ok");
  assert.equal(r.stun, null);
  assert.equal(r.damageType, "bruise");
});
