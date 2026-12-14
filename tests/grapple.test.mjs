import { test } from "node:test";
import assert from "node:assert/strict";
import { CLOSE_MANEUVERS, maneuverCategory, isCalledShotManeuver, isQuickManeuver, closeAttackPlan, maneuverTargets } from "../module/data/close-combat.js";
import { MANEUVER_EFFECTS, PRONE_STATUS, PINNED_STATUS, limbsToPin, pinsOf, addPins, releasePins, grapplers, freeArms, hasFreeArm, maneuverNeedsArm, escapeSucceeds } from "../module/data/grapple.js";
import { pickBlockingArm, bestParryWeapon } from "../module/data/defense.js";
import { sanitizeCloseEffectRequest } from "../module/data/damage-relay.js";

const NEW = { throw: 0, slam: 0, trip: 1, grab: -1, pin: 0, bearhug: -1, tackle: 1 };

test("new maneuvers: WA per MZ core (Throw/Slam 0 for humans), categories, none Quick", () => {
  for (const [k, wa] of Object.entries(NEW)) {
    assert.equal(CLOSE_MANEUVERS[k].wa, wa, k);
    assert.equal(isQuickManeuver(k), false, k);
    assert.equal(CLOSE_MANEUVERS[k].effect, k, k);
  }
  assert.deepEqual(["throw", "slam", "trip"].map(k => maneuverCategory(CLOSE_MANEUVERS[k])), ["Knockdown", "Knockdown", "Knockdown"]);
  assert.deepEqual(["grab", "pin", "bearhug"].map(k => maneuverCategory(CLOSE_MANEUVERS[k])), ["Grapple", "Grapple", "Grapple"]);
  assert.equal(maneuverCategory(CLOSE_MANEUVERS.tackle), "Full Body");
  assert.equal(maneuverCategory(CLOSE_MANEUVERS.punch), "Strike");
});

test("effects: Throw/Slam hurl and cost an Action, Trip sets Prone, Grab takes an item, Tackle moves a hex", () => {
  assert.match(MANEUVER_EFFECTS.throw.note, /adjacent hex.*loses 1 Action/);
  assert.match(MANEUVER_EFFECTS.slam.note, /adjacent hex.*loses 1 Action/);
  assert.match(MANEUVER_EFFECTS.tackle.note, /next hex.*loses 1 Action/);
  assert.equal(MANEUVER_EFFECTS.trip.status, PRONE_STATUS);
  assert.equal(PRONE_STATUS, "prone");
  assert.equal(PINNED_STATUS, "restrain");
  assert.equal(MANEUVER_EFFECTS.grab.takeItem, true);
  for (const k of ["throw", "trip", "grab", "pin", "bearhug", "tackle"]) assert.equal(CLOSE_MANEUVERS[k].damage, null, k);
});

test("Slam is 1D3+ Bruise damage at a random location; no location chosen, no called-shot penalty", () => {
  const slam = CLOSE_MANEUVERS.slam;
  assert.equal(slam.damage, "1D3+");
  assert.equal(slam.damageType, "bruise");
  assert.equal(slam.randomLocation, true);
  assert.deepEqual(slam.targets, []);
  assert.equal(isCalledShotManeuver(slam), false);
});

test("Pin picks an arm or leg at no penalty; strikes still pay for called shots", () => {
  const pin = CLOSE_MANEUVERS.pin;
  assert.deepEqual(maneuverTargets(pin), ["arm", "leg"]);
  assert.equal(isCalledShotManeuver(pin), false);
  assert.equal(isCalledShotManeuver(CLOSE_MANEUVERS.punch), true);
  // closeAttackPlan alone would price the arm at -2; the sheet zeroes it for a non-called maneuver.
  assert.equal(closeAttackPlan(false, ["lArm"], maneuverTargets(pin))[0].locPenalty, -2);
});

test("Pin pins the chosen limb; Bearhug pins both arms", () => {
  assert.deepEqual(limbsToPin("pin", "lLeg"), ["lLeg"]);
  assert.deepEqual(limbsToPin("pin", "head"), []);
  assert.deepEqual(limbsToPin("bearhug", null), ["rArm", "lArm"]);
  assert.deepEqual(limbsToPin("trip", "lArm"), []);
});

test("pins: add, re-pin by someone else, release by grappler, group by grappler", () => {
  let pins = addPins([], ["rArm"], "Actor.a");
  pins = addPins(pins, ["lArm", "rArm"], "Actor.b");
  assert.deepEqual(pins, [{ limb: "lArm", by: "Actor.b" }, { limb: "rArm", by: "Actor.b" }]);
  pins = addPins(pins, ["rLeg"], "Actor.a");
  assert.deepEqual(grapplers(pins), [{ by: "Actor.b", limbs: ["lArm", "rArm"] }, { by: "Actor.a", limbs: ["rLeg"] }]);
  assert.deepEqual(releasePins(pins, "Actor.b"), [{ limb: "rLeg", by: "Actor.a" }]);
});

test("pinsOf drops malformed flag entries", () => {
  const actor = { flags: { "mekton-fusion": { pins: [{ limb: "rArm", by: "Actor.a" }, { limb: "head", by: "Actor.a" }, { limb: "lArm" }, null] } } };
  assert.deepEqual(pinsOf(actor), [{ limb: "rArm", by: "Actor.a" }]);
  assert.deepEqual(pinsOf({}), []);
});

test("a Pinned arm can't block; with both arms Pinned nothing attacks or parries with an arm", () => {
  const locs = { rArm: { hits: 5, hitsMax: 5 }, lArm: { hits: 5, hitsMax: 5 } };
  assert.equal(pickBlockingArm(locs, {}).key, "rArm");
  assert.equal(pickBlockingArm(locs, {}, { pinned: ["rArm"] }).key, "lArm");
  assert.equal(pickBlockingArm(locs, {}, { pinned: ["rArm", "lArm"] }), null);

  const one = addPins([], ["rArm"], "Actor.a");
  assert.deepEqual(freeArms(one), ["lArm"]);
  assert.equal(hasFreeArm(one), true);
  const hug = addPins([], limbsToPin("bearhug"), "Actor.a");
  assert.equal(hasFreeArm(hug), false);
  assert.equal(hasFreeArm(addPins([], ["rLeg", "lLeg"], "Actor.a")), true);   // legs don't stop arms

  for (const k of ["punch", "claw", "elbow", "backhand", "chop", "jab", "throw", "grab", "pin", "bearhug", "tackle"]) {
    assert.equal(maneuverNeedsArm(CLOSE_MANEUVERS[k]), true, k);
  }
  for (const k of ["kick", "wheel", "thrust", "spin", "crescent", "bite", "slam", "trip"]) {
    assert.equal(maneuverNeedsArm(CLOSE_MANEUVERS[k]), false, k);
  }
  // A parry needs a free arm: the sheet only looks for a parry weapon when hasFreeArm.
  const sword = { name: "Sword", system: { inHand: true, skill: "blade", wa: 1 } };
  assert.ok(bestParryWeapon([sword], { blade: 3 }));
});

test("Escape: ties go to the escaper; a fumbled roll loses", () => {
  assert.equal(escapeSucceeds(14, 14), true);
  assert.equal(escapeSucceeds(13, 14), false);
  assert.equal(escapeSucceeds(20, 5, { escaperFumbled: true }), false);
  assert.equal(escapeSucceeds(5, 20, { grapplerFumbled: true }), true);
});

test("close-effect relay accepts only prone, pin and drop, every field checked", () => {
  const origin = { actorUuid: "Scene.s.Token.t.Actor.a", attackerUuid: "Actor.b", sceneId: "sceneAAAAAAAAAAA" };
  assert.deepEqual(sanitizeCloseEffectRequest({ ...origin, effect: "prone", extra: 1 }), { ...origin, effect: "prone" });
  assert.deepEqual(sanitizeCloseEffectRequest({ ...origin, effect: "pin", limbs: ["rArm", "lArm"], by: "Actor.b" }),
    { ...origin, effect: "pin", limbs: ["rArm", "lArm"], by: "Actor.b" });
  assert.deepEqual(sanitizeCloseEffectRequest({ ...origin, effect: "drop", itemId: "abcdefABCDEF1234" }), { ...origin, effect: "drop", itemId: "abcdefABCDEF1234" });
  for (const bad of [
    null, { effect: "prone" }, { ...origin, effect: "update" },
    { ...origin, attackerUuid: "", effect: "prone" }, { ...origin, sceneId: "x", effect: "prone" },
    { ...origin, effect: "pin", limbs: ["head"], by: "Actor.b" }, { ...origin, effect: "pin", limbs: ["rArm", "rArm"], by: "Actor.b" },
    { ...origin, effect: "pin", limbs: [], by: "Actor.b" }, { ...origin, effect: "pin", limbs: ["rArm"] },
    { ...origin, effect: "pin", limbs: ["rArm"], by: "Actor.someoneElse" },   // can't pin on another actor's behalf
    { ...origin, effect: "drop", itemId: "../x" }, { ...origin, effect: "drop" }
  ]) assert.throws(() => sanitizeCloseEffectRequest(bad), undefined, JSON.stringify(bad));
});

test("Chop's Stun stays a card note, not a maneuver effect", () => {
  assert.equal(CLOSE_MANEUVERS.chop.effect, "Stun");
  assert.equal(MANEUVER_EFFECTS[CLOSE_MANEUVERS.chop.effect], undefined);
});
