/**
 * mekton-fusion: damage relay
 * ---------------------------------------------------------------
 * A player can't update an actor they don't own, so human-scale damage to
 * someone else's token goes to the active GM's client as a Foundry User query
 * (CONFIG.queries / User#query, Foundry v13) and is applied there.
 *
 * Security: any client can send this query with any data. The handler
 * accepts only one location-damage write on one actor, with every field
 * checked here; it can't be used for any other update. ignoreSp (burning,
 * already past armor) is never accepted from the relay: only the GM's own
 * burning tick uses it, and that runs locally.
 *
 * Who sent it (0.3.46): Foundry's server stamps the real sender's user id on
 * every query, but v13 doesn't pass it to the CONFIG.queries handler. A second
 * "userQuery" socket listener (mekton-fusion.js) records it per request object
 * (recordQuerySender); socket.io calls every listener synchronously with the
 * same arguments, so the handler, after yielding once, reads it back
 * (takeQuerySender). No recorded sender = rejected. The request must also name
 * the attacker and the scene: authorizeRelay checks that the sender owns the
 * attacker (a GM sender always may) and that target and attacker both have a
 * token on that scene. Every accepted request is whispered to the GM (auditLine);
 * every rejected one goes to the GM's console.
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
  const { attackerUuid, sceneId } = sanitizeRelayOrigin(data, "damage relay");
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
    actorUuid, attackerUuid, sceneId, key, dmgTotal: Math.trunc(dmg),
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

/**
 * Close-combat effects on a token the attacker doesn't own (grapple.js): the
 * same User query route as damage, to the active GM. Security, as above: the
 * handler accepts only one of three writes on one actor, every field checked
 * here, and the GM side re-checks against the actor itself:
 *   - "prone": the core Prone status on (Trip/Sweep).
 *   - "pin": add pins on 1-4 limbs (rArm, lArm, rLeg, lLeg) for the grappler
 *     `by`, an Actor UUID the GM side must resolve to an Actor; the Pinned status on.
 *   - "drop": one weapon Item of that actor, which must be in hand, put out of hand (Grab).
 */
export const CLOSE_EFFECT_QUERY = "mekton-fusion.applyCloseEffect";

const CLOSE_EFFECTS = ["prone", "pin", "drop"];
const PIN_LIMBS = ["rArm", "lArm", "rLeg", "lLeg"];
const DOC_ID = /^[a-zA-Z0-9]{16}$/;

/**
 * Validate a relayed close-combat effect. Throws on anything malformed.
 * @param {object} data - { actorUuid, effect, limbs?, by?, itemId? }
 * @returns {{actorUuid:string, effect:string, limbs?:string[], by?:string, itemId?:string}}
 */
export function sanitizeCloseEffectRequest(data) {
  if (!data || typeof data !== "object") throw new Error("close effect relay: malformed request");
  const { actorUuid, effect } = data;
  if (typeof actorUuid !== "string" || !actorUuid || actorUuid.length > 200) throw new Error("close effect relay: no actor");
  const { attackerUuid, sceneId } = sanitizeRelayOrigin(data, "close effect relay");
  if (!CLOSE_EFFECTS.includes(effect)) throw new Error(`close effect relay: unknown effect "${effect}"`);
  if (effect === "prone") return { actorUuid, attackerUuid, sceneId, effect };
  if (effect === "pin") {
    const { limbs, by } = data;
    if (!Array.isArray(limbs) || !limbs.length || limbs.length > PIN_LIMBS.length
      || limbs.some(l => !PIN_LIMBS.includes(l)) || new Set(limbs).size !== limbs.length) {
      throw new Error("close effect relay: bad limbs");
    }
    if (typeof by !== "string" || !by || by.length > 200) throw new Error("close effect relay: no grappler");
    // The grappler is the attacker: a request can't pin on someone else's behalf.
    if (by !== attackerUuid) throw new Error("close effect relay: the grappler must be the attacker");
    return { actorUuid, attackerUuid, sceneId, effect, limbs: [...limbs], by };
  }
  const { itemId } = data;
  if (typeof itemId !== "string" || !DOC_ID.test(itemId)) throw new Error("close effect relay: bad item id");
  return { actorUuid, attackerUuid, sceneId, effect, itemId };
}

/** Both relays: the attacker (an actor UUID) and the scene (a document id) the request is about. */
function sanitizeRelayOrigin(data, what) {
  const { attackerUuid, sceneId } = data;
  if (typeof attackerUuid !== "string" || !attackerUuid || attackerUuid.length > 200) throw new Error(`${what}: no attacker`);
  if (typeof sceneId !== "string" || !DOC_ID.test(sceneId)) throw new Error(`${what}: no scene`);
  return { attackerUuid, sceneId };
}

/** The relayed query names, for the sender-recording socket listener. */
export const RELAY_QUERIES = new Set([DAMAGE_RELAY_QUERY, CLOSE_EFFECT_QUERY]);

const querySenders = new WeakMap();

/** Record the server-stamped sender of a relay query's data object (see the header). */
export function recordQuerySender(queryName, queryData, senderId) {
  if (RELAY_QUERIES.has(queryName) && queryData && typeof queryData === "object" && typeof senderId === "string") {
    querySenders.set(queryData, senderId);
  }
}

/** The recorded sender of this request object, or null; each record is read once. */
export function takeQuerySender(queryData) {
  if (!queryData || typeof queryData !== "object") return null;
  const id = querySenders.get(queryData) ?? null;
  querySenders.delete(queryData);
  return id;
}

/**
 * Has `actor` a token on `scene`? A token actor: its own token's scene. A world
 * actor: a token of it there (linkedOnly: a linked one, whose damage lands on
 * this actor). Shapes as Foundry's; plain objects in tests.
 */
export function hasTokenOn(actor, scene, { linkedOnly = false } = {}) {
  if (!actor || !scene) return false;
  if (actor.isToken) return actor.token?.parent?.id === scene.id;
  return [...(scene.tokens ?? [])].some(t => t.actorId === actor.id && (!linkedOnly || t.actorLink));
}

/**
 * May this relayed request go ahead? The sender must exist; the target must
 * have a linked or own token on the named scene. A GM sender is always allowed
 * past that. Anyone else must own the named attacker (OWNER), and the attacker
 * must have a token on the same scene.
 * @param {{sender:object|null, attacker:object|null, target:object|null, scene:object|null}} o -
 *   sender: a User; attacker/target: Actors; scene: a Scene
 * @returns {{ok:true}|{ok:false, reason:string}}
 */
export function authorizeRelay({ sender, attacker, target, scene }) {
  const no = reason => ({ ok: false, reason });
  if (!sender) return no("unknown sender");
  if (!scene) return no("no such scene");
  if (!target) return no("no such target");
  if (!hasTokenOn(target, scene, { linkedOnly: true })) return no(`${target.name} has no token on ${scene.name}`);
  if (sender.isGM) return { ok: true };
  if (!attacker) return no("no such attacker");
  if (!attacker.testUserPermission?.(sender, "OWNER")) return no(`${sender.name} doesn't own ${attacker.name}`);
  if (!hasTokenOn(attacker, scene)) return no(`${attacker.name} has no token on ${scene.name}`);
  return { ok: true };
}

/** The GM audit whisper for an accepted request: "<user> via <attacker>: <change> on <target>" (plain text; escape for HTML). */
export function auditLine(senderName, attackerName, change, targetName) {
  return `${senderName} via ${attackerName ?? "(no attacker)"}: ${change} on ${targetName}`;
}
