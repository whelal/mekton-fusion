/**
 * mekton-fusion: damage relay
 * ---------------------------------------------------------------
 * A player can't update an actor they don't own, so human-scale damage to
 * someone else's token goes to the active GM's client as a Foundry User query
 * (CONFIG.queries / User#query, Foundry v13) and is applied there.
 *
 * Security: any client can send this query with any data, and the GM side
 * doesn't learn who sent it. The handler therefore accepts only one
 * location-damage write on one actor, with every field checked here; it can't
 * be used for any other update. ignoreSp (burning, already past armor) is
 * never accepted from the relay: only the GM's own burning tick uses it, and
 * that runs locally.
 */

export const DAMAGE_RELAY_QUERY = "mekton-fusion.applyLocationDamage";

/** Highest damage the relay accepts for one hit; anything above is refused. */
export const DAMAGE_RELAY_MAX = 999;

/** Highest |stunMod| the relay accepts (a fumble's is -1). */
export const DAMAGE_RELAY_MAX_STUN_MOD = 10;

/**
 * Validate a relayed damage request. Throws on anything malformed.
 * @param {object} data - { actorUuid, key, dmgTotal, opts }
 * @param {{locationKeys:string[], zoneKeys:string[]}} allowed - the target's
 *   body location keys and the armor zone keys
 * @returns {{actorUuid:string, key:string, dmgTotal:number, opts:object}}
 */
export function sanitizeDamageRequest(data, { locationKeys, zoneKeys }) {
  if (!data || typeof data !== "object") throw new Error("damage relay: malformed request");
  const { actorUuid, key, dmgTotal } = data;
  const o = data.opts ?? {};
  if (typeof o !== "object") throw new Error("damage relay: malformed options");
  if (typeof actorUuid !== "string" || !actorUuid) throw new Error("damage relay: no actor");
  if (typeof key !== "string" || !locationKeys.includes(key)) throw new Error(`damage relay: unknown location "${key}"`);
  const dmg = Number(dmgTotal);
  if (typeof dmgTotal !== "number" || !Number.isFinite(dmg) || dmg < 0 || dmg > DAMAGE_RELAY_MAX) {
    throw new Error(`damage relay: damage out of range (${dmgTotal})`);
  }
  const zone = o.zone === undefined || o.zone === null || o.zone === "" ? undefined : o.zone;
  if (zone !== undefined && !zoneKeys.includes(zone)) throw new Error(`damage relay: unknown armor zone "${zone}"`);
  if (o.damageType !== undefined && o.damageType !== "wound" && o.damageType !== "bruise") {
    throw new Error(`damage relay: unknown damage type "${o.damageType}"`);
  }
  const stunMod = o.stunMod === undefined ? 0 : o.stunMod;
  if (!Number.isInteger(stunMod) || Math.abs(stunMod) > DAMAGE_RELAY_MAX_STUN_MOD) {
    throw new Error(`damage relay: Stun modifier out of range (${o.stunMod})`);
  }
  return {
    actorUuid, key, dmgTotal: Math.trunc(dmg),
    opts: {
      ignoreSp: false, zone, damageType: o.damageType ?? "wound",
      forceStun: o.forceStun === true, armorPiercing: o.armorPiercing === true, stunMod
    }
  };
}

/** An _applyLocationDamage() result made JSON-safe for the reply (the Stun roll's Roll object dropped). */
export function relayResult(applied) {
  const { stun, ...rest } = applied;
  return { ...rest, stun: stun ? { total: stun.total, stunVal: stun.stunVal, conscious: stun.conscious } : null };
}

/**
 * The stand-in result when damage couldn't be applied (no GM online, the
 * request failed): `notApplied` holds the reason, and nothing reads as a hit
 * (0 through, state "ok", no Stun roll), so callers never ignite, knock out or
 * report damage that didn't land.
 */
export function notAppliedResult(reason, damageType = "wound") {
  return {
    notApplied: String(reason || "unknown error"),
    sp: 0, counted: 0, ap: false, spNow: 0, belowThreshold: false, armorName: "", damageType, softIgnored: false,
    before: 0, after: 0, hitsNow: 0, wounds: 0, bruises: 0, bruisesBefore: 0, state: "ok", stun: null
  };
}
