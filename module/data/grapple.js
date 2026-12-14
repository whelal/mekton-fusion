/**
 * mekton-fusion: knockdown, grapple and full-body maneuvers, human scale
 * ------------------------------------------------------------------------
 * MZ core, Hand-to-Hand Attack Table and Knockdown / Grapple / Full Body
 * Attacks; Escape p.100. The maneuvers themselves are CLOSE_MANEUVERS entries
 * (close-combat.js) with an `effect`; this module holds what those effects do
 * to the target and the Pinned bookkeeping. Pure; the sheet does the Foundry calls.
 *
 * Pins live in the target's actor flag mekton-fusion.pins, one entry per
 * pinned limb: { limb, by } where `by` is the grappler's actor UUID. The core
 * "restrain" status is the token marker while any pin is on.
 *
 * A pinned arm can't attack, parry or block. Which hand holds which weapon
 * isn't tracked, so an attack, parry or block needs at least one free arm; an
 * Arm Block uses a free arm only. A pinned leg means no movement (a chat note).
 * "Loses 1 Action" and "hurled into an adjacent hex" are chat notes: the sheet
 * doesn't track Actions and the GM moves the token. That is not knockback.
 */

export const ARM_KEYS = ["rArm", "lArm"];
export const LEG_KEYS = ["rLeg", "lLeg"];
export const LIMB_KEYS = [...ARM_KEYS, ...LEG_KEYS];

/** Core status ids (verified in the Foundry v13.351 CONFIG.statusEffects). */
export const PRONE_STATUS = "prone";
export const PINNED_STATUS = "restrain";

/**
 * What each maneuver effect does on a hit. `status`: a core status put on the
 * target. `pin`: "chosen" (the limb picked in the dialog) or "arms" (both).
 * `takeItem`: one of the target's in-hand items stops being in hand.
 * `note`: chat text after the hit.
 */
export const MANEUVER_EFFECTS = {
  throw:   { note: "hurled into an adjacent hex (attacker's choice) and loses 1 Action" },
  slam:    { note: "hurled into an adjacent hex (attacker's choice) and loses 1 Action" },
  trip:    { status: PRONE_STATUS, note: "knocked down (Prone)" },
  grab:    { takeItem: true },
  pin:     { pin: "chosen" },
  bearhug: { pin: "arms" },
  tackle:  { note: "goes into the next hex and loses 1 Action" }
};

/** The limbs a pin effect pins: the chosen limb, or both arms. */
export function limbsToPin(effectKey, chosenLimb) {
  const pin = MANEUVER_EFFECTS[effectKey]?.pin;
  if (pin === "arms") return [...ARM_KEYS];
  if (pin === "chosen" && LIMB_KEYS.includes(chosenLimb)) return [chosenLimb];
  return [];
}

/** The pins in an actor's flags, cleaned (unknown limbs and malformed entries dropped). */
export function pinsOf(actor) {
  const raw = actor?.flags?.["mekton-fusion"]?.pins;
  if (!Array.isArray(raw)) return [];
  return raw.filter(p => p && LIMB_KEYS.includes(p.limb) && typeof p.by === "string" && p.by)
    .map(p => ({ limb: p.limb, by: p.by }));
}

/** Pins after `by` pins `limbs` (a limb already pinned by someone else changes hands). */
export function addPins(pins, limbs, by) {
  const out = pins.filter(p => !limbs.includes(p.limb));
  for (const limb of limbs) out.push({ limb, by });
  return out;
}

/** Pins left after `by` lets go (or the target escapes `by`). */
export function releasePins(pins, by) {
  return pins.filter(p => p.by !== by);
}

/** The grapplers holding this actor, each with the limbs they hold. */
export function grapplers(pins) {
  const by = new Map();
  for (const p of pins) by.set(p.by, [...(by.get(p.by) ?? []), p.limb]);
  return [...by.entries()].map(([uuid, limbs]) => ({ by: uuid, limbs }));
}

/** Arms not pinned. */
export function freeArms(pins) {
  const pinned = new Set(pins.map(p => p.limb));
  return ARM_KEYS.filter(k => !pinned.has(k));
}

/** Can this actor attack, parry or block with an arm (at least one arm free)? */
export function hasFreeArm(pins) {
  return freeArms(pins).length > 0;
}

/** Does this maneuver need an arm (punches, grapples, Throw, Tackle)? */
export function maneuverNeedsArm(m) {
  return m?.uses === "arm";
}

/**
 * Escape (MZ core p.100): escaper REF + Hand to Hand + 1D10 vs the grappler's
 * REF + Hand to Hand + 1D10. The escaper wins ties (RAW). A fumbled roll loses.
 */
export function escapeSucceeds(escaperTotal, grapplerTotal, { escaperFumbled = false, grapplerFumbled = false } = {}) {
  if (escaperFumbled) return false;
  if (grapplerFumbled) return true;
  return Number(escaperTotal) >= Number(grapplerTotal);
}
