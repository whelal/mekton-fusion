import { test } from "node:test";
import assert from "node:assert/strict";
import { isClipFed, clipFits, clipCapacity, newClipData, loadedClip, spareClips, ammoStatus, roundsPerAttack, spendRounds, reloadPlan, needsStarterClip } from "../module/data/ammo.js";
import { catalogWeaponUpdate } from "../module/migrate-actors.js";
import { WEAPON_CATALOG } from "../module/data/weapon-catalog.js";

const rifle = (extra = {}) => ({ id: "w1", type: "weapon", name: "Assault Rifle", flags: {}, system: { name: "Assault Rifle", shots: "50", clipFed: true, loadedClipId: "", ammoCost: 58, options: [], ...extra } });
const clip = (id, rounds, capacity = 50, weapon = "Assault Rifle") => ({ id, type: "clip", name: `${weapon} Clip (HE)`, system: { weapon, capacity, rounds } });

test("catalog clip-fed weapons: the cartridge firearms, no energy, bows, melee or grenades", () => {
  const fed = WEAPON_CATALOG.filter(w => w.system.clipFed).map(w => w.name).sort();
  assert.deepEqual(fed, ["2-Barrel Shotgun", "Assault Rifle", "Auto Shotgun", "AutoMag", "Combat Pistol", "Gatling Gun", "Hideout Pistol",
    "Machinegun", "Machinepistol", "Magnum Revolver", "Needle Pistol", "Needle Rifle", "Needle SMG", "SMG", "Shotgun", "Sniper Rifle"]);
  assert.ok(WEAPON_CATALOG.filter(w => w.system.clipFed).every(w => /^\d+$/.test(w.system.shots)));   // every one has a numeric capacity
});

test("clip-fed needs the flag and personal scale", () => {
  assert.equal(isClipFed(rifle()), true);
  assert.equal(isClipFed(rifle({ clipFed: false })), false);
  assert.equal(isClipFed(rifle({ isMecha: true })), false);
});

test("capacity is the weapon's Shots, doubled by Magazine Extensions; non-numeric Shots = 0", () => {
  assert.equal(clipCapacity(rifle()), 50);
  assert.equal(clipCapacity(rifle({ options: ["magazineExtensions"] })), 100);
  assert.equal(clipCapacity(rifle({ shots: "40D6" })), 0);
  assert.equal(newClipData(rifle({ shots: "na" })), null);
  assert.deepEqual(newClipData(rifle()), { name: "Assault Rifle Clip (HE)", type: "clip", img: "icons/svg/item-bag.svg",
    system: { weapon: "Assault Rifle", capacity: 50, rounds: 50, cost: 58 } });
});

test("a clip fits by weapon name, sheet or Item name, any case", () => {
  assert.equal(clipFits(clip("c1", 5, 50, "assault rifle"), rifle()), true);
  assert.equal(clipFits(clip("c1", 5, 50, "Assault Rifle"), { ...rifle(), system: { ...rifle().system, name: "Kai's Rifle" } }), true);
  assert.equal(clipFits(clip("c1", 5, 50, "SMG"), rifle()), false);
});

test("one attack spends 1 round, single shot or burst", () => {
  assert.equal(roundsPerAttack(), 1);
  const items = [rifle({ loadedClipId: "c1" }), clip("c1", 23)];
  assert.deepEqual(spendRounds(items[0], items), { ok: true, clipId: "c1", rounds: 22, capacity: 50 });
});

test("an empty or missing clip can't fire", () => {
  const empty = [rifle({ loadedClipId: "c1" }), clip("c1", 0)];
  assert.deepEqual(spendRounds(empty[0], empty), { ok: false, reason: "empty" });
  const none = [rifle({ loadedClipId: "gone" })];
  assert.equal(loadedClip(none[0], none), null);
  assert.deepEqual(spendRounds(none[0], none), { ok: false, reason: "no clip loaded" });
});

test("spares: fitting, unloaded, non-empty, fullest first", () => {
  const other = { ...rifle({ loadedClipId: "c2" }), id: "w2" };
  const items = [rifle({ loadedClipId: "c1" }), other, clip("c1", 3), clip("c2", 40), clip("c3", 0), clip("c4", 20), clip("c5", 50), clip("c6", 30, 50, "SMG")];
  assert.deepEqual(spareClips(items[0], items).map(c => c.id), ["c5", "c4"]);
  assert.deepEqual(ammoStatus(items[0], items), { clipId: "c1", rounds: 3, capacity: 50, spares: 2, canReload: true, label: "3/50" });
});

test("reload loads the fullest spare and keeps the pulled clip", () => {
  const items = [rifle({ loadedClipId: "c1" }), clip("c1", 3), clip("c4", 20), clip("c5", 50)];
  assert.deepEqual(reloadPlan(items[0], items), { ok: true, clipId: "c5", rounds: 50, capacity: 50, pulled: { id: "c1", rounds: 3 } });
  assert.equal(reloadPlan(items[0], items, "c4").clipId, "c4");
  const dry = [rifle({ loadedClipId: "c1" }), clip("c1", 3)];
  assert.deepEqual(reloadPlan(dry[0], dry), { ok: false, reason: "no spare clips" });
  assert.equal(ammoStatus(dry[0], dry).canReload, false);
});

test("no clip loaded: status shows it, a spare can be loaded", () => {
  const items = [rifle(), clip("c5", 50)];
  assert.equal(ammoStatus(items[0], items).label, "no clip");
  assert.deepEqual(reloadPlan(items[0], items), { ok: true, clipId: "c5", rounds: 50, capacity: 50, pulled: null });
});

test("starter clip: once per clip-fed weapon with no loaded clip", () => {
  assert.equal(needsStarterClip(rifle(), [rifle()]), true);
  assert.equal(needsStarterClip(rifle({ loadedClipId: "c1" }), [rifle({ loadedClipId: "c1" }), clip("c1", 0)]), false);
  assert.equal(needsStarterClip({ ...rifle(), flags: { "mekton-fusion": { starterClip: true } } }, []), false);
  assert.equal(needsStarterClip(rifle({ clipFed: false }), []), false);
  assert.equal(needsStarterClip(rifle({ shots: "40D6" }), []), false);
});

test("migration sets Clip-fed once; a GM's change survives re-running", () => {
  const entry = WEAPON_CATALOG.find(w => w.name === "Assault Rifle");
  const flags = { damageTypeSet: true, quickSet: true, apSet: true };
  const owned = { system: { skill: "rifle", damageType: "wound", clipFed: false }, flags: { "mekton-fusion": flags } };
  assert.deepEqual(catalogWeaponUpdate(owned, entry), { "system.clipFed": true, "flags.mekton-fusion.clipFedSet": true });
  const unticked = { ...owned, flags: { "mekton-fusion": { ...flags, clipFedSet: true } } };
  assert.equal(catalogWeaponUpdate(unticked, entry), null);
});
