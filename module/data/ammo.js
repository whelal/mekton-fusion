/**
 * mekton-fusion: personal-weapon ammunition, step 1 (clips and counting, HE only)
 * --------------------------------------------------------------------------------
 * MZ+ ATM Ammunition. A clip-fed weapon (system.clipFed: catalog-set firearms,
 * GM-overridable) fires from the clip Item its system.loadedClipId names. Clips
 * are Items of type "clip" on the actor: the weapon name they fit, a capacity
 * (the weapon's Shots, times Magazine Extensions) and the rounds left. A clip
 * fits every weapon with that name, so two Assault Rifles share their spares.
 *
 *   - One attack spends 1 round, single shot or burst (ATM: one burst is
 *     bought as one Shot; ROADMAP "RAW notes"). Clubbing with the gun spends none.
 *   - Reloading (a clip swap) takes 1 Action (ATM). The pulled clip stays in
 *     the inventory as a spare, partial or empty.
 *   - A new clip-fed weapon on an actor comes with one full clip loaded.
 *
 * Pure functions only; the sheet does the Foundry calls.
 */

import { computeWeaponOptionsEffect } from "./weapon-options.js";
import { isPersonalWeapon } from "./weapon-type.js";

/** Step 1 loads HE only; mixed loads come in step 2. */
export const DEFAULT_AMMO_TYPE = "HE";

/** A personal weapon that fires from clips. */
export function isClipFed(item) {
  return item?.type === "weapon" && isPersonalWeapon(item) && !!item?.system?.clipFed;
}

/** The name a weapon's clips are matched on: its sheet name, else its Item name. */
export function weaponAmmoName(weapon) {
  return String(weapon?.system?.name || weapon?.name || "").trim();
}

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Does this clip fit this weapon (same weapon name, sheet name or Item name)? */
export function clipFits(clip, weapon) {
  const want = String(clip?.system?.weapon ?? "");
  if (!want.trim()) return false;
  return [weapon?.system?.name, weapon?.name].some(n => n && sameName(String(n), want));
}

/**
 * A full clip's rounds for this weapon: Shots as a bare whole number (e.g. "50"),
 * times the Magazine Extensions multiplier. 0 when Shots isn't a number.
 */
export function clipCapacity(weapon) {
  const raw = String(weapon?.system?.shots ?? "").trim();
  if (!/^\d+$/.test(raw)) return 0;
  const { shotsMultiplier } = computeWeaponOptionsEffect(weapon?.system?.options ?? []);
  return Number(raw) * (shotsMultiplier || 1);
}

/** Creation data for a full clip for this weapon (null when its Shots isn't a number). */
export function newClipData(weapon) {
  const capacity = clipCapacity(weapon);
  if (!capacity) return null;
  const name = weaponAmmoName(weapon);
  return {
    name: `${name} Clip (${DEFAULT_AMMO_TYPE})`,
    type: "clip",
    img: "icons/svg/item-bag.svg",
    system: { weapon: name, capacity, rounds: capacity, cost: Number(weapon?.system?.ammoCost) || 0 }
  };
}

const roundsOf = clip => Math.max(0, Math.floor(Number(clip?.system?.rounds) || 0));
const capacityOf = clip => Math.max(0, Math.floor(Number(clip?.system?.capacity) || 0));

/** The clip loaded in this weapon, or null (none, or its id points at a missing or wrong item). */
export function loadedClip(weapon, items) {
  const id = weapon?.system?.loadedClipId;
  if (!id) return null;
  return [...items].find(i => i.type === "clip" && i.id === id) ?? null;
}

/** Ids of every clip loaded in some weapon. */
function loadedIds(items) {
  return new Set([...items].filter(i => i.type === "weapon" && i.system?.loadedClipId).map(i => i.system.loadedClipId));
}

/** Spare clips that fit this weapon and hold rounds, fullest first (not loaded in any weapon). */
export function spareClips(weapon, items) {
  const loaded = loadedIds(items);
  return [...items]
    .filter(i => i.type === "clip" && !loaded.has(i.id) && roundsOf(i) > 0 && clipFits(i, weapon))
    .sort((a, b) => roundsOf(b) - roundsOf(a));
}

/**
 * Ammo state of a clip-fed weapon, for the sheet and the attack card.
 * @returns {{clipId:string|null, rounds:number, capacity:number, spares:number, canReload:boolean, label:string}}
 */
export function ammoStatus(weapon, items) {
  const clip = loadedClip(weapon, items);
  const spares = spareClips(weapon, items);
  const rounds = clip ? roundsOf(clip) : 0;
  const capacity = clip ? capacityOf(clip) : clipCapacity(weapon);
  // A reload is worth it only if a spare holds more than the loaded clip.
  const canReload = spares.length > 0 && roundsOf(spares[0]) > rounds;
  const label = clip ? `${rounds}/${capacity}` : "no clip";
  return { clipId: clip?.id ?? null, rounds, capacity, spares: spares.length, canReload, label };
}

/** Rounds one attack spends: 1, single shot or burst (MZ+ ATM Ammunition). */
export function roundsPerAttack() {
  return 1;
}

/**
 * Spend `n` rounds from the loaded clip.
 * @returns {{ok:true, clipId:string, rounds:number, capacity:number} | {ok:false, reason:string}}
 */
export function spendRounds(weapon, items, n = roundsPerAttack()) {
  const clip = loadedClip(weapon, items);
  if (!clip) return { ok: false, reason: "no clip loaded" };
  const left = roundsOf(clip);
  if (left < n) return { ok: false, reason: left > 0 ? `only ${left} left` : "empty" };
  return { ok: true, clipId: clip.id, rounds: left - n, capacity: capacityOf(clip) };
}

/**
 * Reload: load the fullest spare that fits. The pulled clip stays as a spare.
 * @param {string|null} [pickId] - a specific spare to load (default: the fullest)
 * @returns {{ok:true, clipId:string, rounds:number, capacity:number, pulled:{id:string, rounds:number}|null} | {ok:false, reason:string}}
 */
export function reloadPlan(weapon, items, pickId = null) {
  const spares = spareClips(weapon, items);
  const pick = pickId ? spares.find(c => c.id === pickId) : spares[0];
  if (!pick) return { ok: false, reason: "no spare clips" };
  const current = loadedClip(weapon, items);
  return {
    ok: true, clipId: pick.id, rounds: roundsOf(pick), capacity: capacityOf(pick),
    pulled: current ? { id: current.id, rounds: roundsOf(current) } : null
  };
}

/**
 * Does this weapon need its starter clip? A clip-fed weapon with a numeric
 * Shots and no valid loaded clip. With `once` (Update Characters), not if it
 * already had one (flag mekton-fusion.starterClip), so a clip the player
 * deleted isn't replaced. A weapon just added to an actor checks without it:
 * a copy from another actor carries the flag but not its clip.
 */
export function needsStarterClip(weapon, items, { once = true } = {}) {
  return isClipFed(weapon)
    && !(once && weapon.flags?.["mekton-fusion"]?.starterClip)
    && !loadedClip(weapon, items)
    && clipCapacity(weapon) > 0;
}
