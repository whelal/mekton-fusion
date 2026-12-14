// module/script/sheets/mekton-fusion.js
import { MektonActorSheet } from "./actor-sheet.js";
import { MektonFusionItemSheet } from "../../module/sheets/item-sheet.js";
import { ActorDataModel } from "../../module/data/actor-data-model.js";
import { WeaponDataModel, SkillDataModel, ArmorDataModel, MechaLoadoutDataModel, ClipDataModel } from "../../module/data/item-data-model.js";
import { syncActorCoreItems } from "../../module/seed.js";
import { recomputeActorArmorSp, armorPieces, armorLayerViolations } from "../../module/data/armor.js";
import { ARMOR_ZONES, effectiveCoverage } from "../../module/data/armor-coverage.js";
import { TABLE_RULINGS } from "../../module/rules/table-rulings.js";
import { supportsWeaponOptions } from "../../module/data/weapon-type.js";
import { SERVO_CLASS_META, ARM_EXTREMITIES, LEG_EXTREMITIES, ARMOR, SENSORS, COCKPIT, SERVO_ROW_LOCATIONS, KIND_LABELS } from "../../module/data/mecha-construction.js";
import { WEAPON_CATEGORIES, SHIELDS } from "../../module/data/mecha-weapons.js";
import { BODY_PLANS } from "../../module/data/body-values.js";
import { OPTIONS } from "../../module/data/mecha-options.js";
import { CHARGE_LEVELS, POWER_SOURCES } from "../../module/data/mecha-powerplant.js";
import { escapeHtml } from "../../module/util/escape.js";
import { damageTo } from "../../module/data/attack-card.js";
import { DAMAGE_RELAY_QUERY, CLOSE_EFFECT_QUERY, recordQuerySender } from "../../module/data/damage-relay.js";
import { critTier, salvoCritCounts } from "../../module/data/mecha-damage.js";
import { addStarterClips } from "../../module/migrate-actors.js";
import { registerMookSettings, addMookDirectoryButton, MOOK_CREATE_OPTION } from "../../module/mook-generator.js";

// Build a <option> list, HTML-escaping labels (data-driven, but keep this safe regardless).
function buildOptions(entries, current) {
  let html = '<option value="">—</option>';
  for (const { value, label } of entries) {
    const sel = value === current ? ' selected' : '';
    html += `<option value="${value}"${sel}>${escapeHtml(label)}</option>`;
  }
  return html;
}

Hooks.once("init", () => {
  console.log("mekton-fusion | init");

  // Damage relay: a player's hit on a token they don't own is applied on the
  // active GM's client (damage-relay.js; Foundry v13 User queries).
  CONFIG.queries[DAMAGE_RELAY_QUERY] = data => MektonActorSheet.handleDamageRelay(data);
  CONFIG.queries[CLOSE_EFFECT_QUERY] = data => MektonActorSheet.handleCloseEffectRelay(data);

  // Handlebars helpers used by templates
  try {
    Handlebars.registerHelper('percent', (cur, max) => {
      const c = Number(cur) || 0;
      const m = Number(max) || 0;
      return m > 0 ? Math.round((c / m) * 100) : 0;
    });
    console.log('mekton-fusion | Handlebars helper "percent" registered');
    
    Handlebars.registerHelper('eq', (a, b) => {
      return a === b;
    });
    console.log('mekton-fusion | Handlebars helper "eq" registered');

    // Weapon Options only apply to personal-scale ranged weapons (see supportsWeaponOptions).
    Handlebars.registerHelper('supportsWeaponOptions', (item) => supportsWeaponOptions(item));

    // Hexes -> meters (1 hex = 3 m in Mekton), 1 decimal, trailing .0 dropped.
    Handlebars.registerHelper('hexToM', (hexes) => {
      const m = Math.round((Number(hexes) || 0) * 3 * 10) / 10;
      return String(m);
    });

    Handlebars.registerHelper('concat', (...args) => {
      args.pop(); // drop the Handlebars options object
      return args.join('');
    });
    console.log('mekton-fusion | Handlebars helper "concat" registered');

    Handlebars.registerHelper('formatDmg', (dmg) => {
      if (!dmg) return '';
      if (dmg.type === 'dice') return `+${dmg.value}`;
      const v = Number(dmg.value) || 0;
      return v > 0 ? `+${v}` : `${v}`;
    });
    console.log('mekton-fusion | Handlebars helper "formatDmg" registered');

    // Mecha-tab picker <select>s: build the full element so the option lists
    // (servo classes, extremities, weapon categories, shields) live in one place.
    // Class/extremity/armor columns are narrow, so these use the short `abbr` label
    // (e.g. "LH" for Light Heavy) instead of the full name.
    Handlebars.registerHelper('servoClassSelect', (name, current) => {
      const entries = SERVO_CLASS_META.map(c => ({ value: c.key, label: c.abbr }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker" title="Servo class">${buildOptions(entries, current)}</select>`);
    });

    Handlebars.registerHelper('servoExtremitySelect', (name, current, kind) => {
      const table = kind === 'leg' ? LEG_EXTREMITIES : ARM_EXTREMITIES;
      const entries = Object.entries(table).map(([key, v]) => ({ value: key, label: v.abbr }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker" title="Extremity">${buildOptions(entries, current)}</select>`);
    });

    Handlebars.registerHelper('armorClassSelect', (name, current) => {
      const entries = Object.values(ARMOR).map(a => ({ value: a.key, label: a.abbr }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker" title="Armor class">${buildOptions(entries, current)}</select>`);
    });

    Handlebars.registerHelper('sensorTypeSelect', (name, current) => {
      const entries = Object.entries(SENSORS).map(([key, v]) => ({ value: key, label: v.label }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    Handlebars.registerHelper('cockpitTypeSelect', (name, current) => {
      const entries = Object.entries(COCKPIT).map(([key, v]) => ({ value: key, label: v.label }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    // Weapons are a two-level pick: Category first, then Weapon-within-category.
    // The second select only lists that category's items; picking a new category
    // resubmits the form (submitOnChange) and the sheet re-renders with the second
    // select rebuilt for the new category -- no cascading JS needed.
    // Abbreviated for the narrow Category column; the Weapon column needs the room more.
    const WEAPON_CATEGORY_ABBR = { beam: "Beam", projectile: "Proj", missile: "Msl", melee: "Melee", energyMelee: "E.Melee" };
    Handlebars.registerHelper('weaponCategorySelect', (name, current) => {
      const entries = Object.entries(WEAPON_CATEGORIES).map(([key, cat]) => ({ value: key, label: WEAPON_CATEGORY_ABBR[key] ?? cat.label }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker" title="Weapon category">${buildOptions(entries, current)}</select>`);
    });

    Handlebars.registerHelper('weaponKeySelect', (name, current, categoryKey) => {
      const cat = WEAPON_CATEGORIES[categoryKey];
      const entries = cat ? Object.entries(cat.items).map(([key, w]) => ({ value: key, label: w.label })) : [];
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    Handlebars.registerHelper('shieldSelect', (name, current) => {
      const entries = Object.entries(SHIELDS).map(([key, v]) => ({ value: key, label: v.label }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    // Mecha-tab location <select>, for weapon/shield/sensor/movement Loc. Options come from
    // the mech's actual servo list (id + derived label) so added/removed servos show up
    // immediately; falls back to the default 6 locations when no servo list is passed.
    Handlebars.registerHelper('mechaLocationSelect', (name, current, servos) => {
      const list = Array.isArray(servos) && servos.length ? servos : SERVO_ROW_LOCATIONS.map(l => ({ id: l.key, servo: l.label }));
      const entries = list.filter(s => s?.id).map(s => ({ value: s.id, label: s.servo || s.id }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    // Servo kind picker for added rows. No torso option -- there's exactly one torso and
    // it's the fixed, undeletable row.
    Handlebars.registerHelper('servoKindSelect', (name, current) => {
      const entries = Object.entries(KIND_LABELS).filter(([key]) => key !== 'torso').map(([key, label]) => ({ value: key, label }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    // Servo mounting side -- drives the label prefix and the shield parry arc.
    Handlebars.registerHelper('servoSideSelect', (name, current) => {
      const entries = [{ value: 'r', label: 'R' }, { value: 'l', label: 'L' }, { value: 'c', label: 'C' }];
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    // Propulsion type picker for Movement Systems rows (thruster/GES); drives spc/cp.
    Handlebars.registerHelper('movementTypeSelect', (name, current) => {
      const entries = [{ value: 'thruster', label: 'Thruster' }, { value: 'ges', label: 'GES' }];
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    // Body-plan picker for the Body tab's Creature section; flavor/reference only.
    Handlebars.registerHelper('bodyPlanSelect', (name, current) => {
      const entries = Object.entries(BODY_PLANS).map(([key, v]) => ({ value: key, label: v.label }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    // Subassembly (optional extras) picker for the Mecha tab; drives cost/space.
    Handlebars.registerHelper('subassemblyOptionSelect', (name, current) => {
      const entries = Object.entries(OPTIONS).map(([key, v]) => ({ value: key, label: v.label }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });

    // Powerplant Charge/Source pickers; drive Explosion Save + the cost engine's Charge multiplier.
    Handlebars.registerHelper('powerplantChargeSelect', (name, current) => {
      const entries = Object.entries(CHARGE_LEVELS).map(([key, v]) => ({ value: key, label: v.label }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });
    Handlebars.registerHelper('powerplantSourceSelect', (name, current) => {
      const entries = Object.entries(POWER_SOURCES).map(([key, v]) => ({ value: key, label: v.label }));
      return new Handlebars.SafeString(`<select name="${name}" class="derived-picker">${buildOptions(entries, current)}</select>`);
    });
    console.log('mekton-fusion | Mecha picker Handlebars helpers registered');
  } catch (e) {
    console.warn('mekton-fusion | Failed to register Handlebars helpers', e);
  }

  // Preload actor tab partials for modular templates
  loadTemplates([
    "systems/mekton-fusion/templates/actor/tabs/stats.hbs",
    "systems/mekton-fusion/templates/actor/tabs/skills.hbs",
    "systems/mekton-fusion/templates/actor/tabs/psi.hbs",
    "systems/mekton-fusion/templates/actor/tabs/mecha.hbs",
    "systems/mekton-fusion/templates/actor/tabs/equipment.hbs",
    "systems/mekton-fusion/templates/actor/tabs/notes.hbs"
  ]).then(() => console.log('mekton-fusion | Actor tab partials preloaded'));

  // Homebrew settings (display-only flags to indicate free, not-for-sale status)
  game.settings.register("mekton-fusion", "homebrew.free", {
    name: "Homebrew: Free",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    hint: "This system is provided free of charge and is not sold on marketplaces."
  });

  game.settings.register("mekton-fusion", "homebrew.notice", {
    name: "Homebrew Notice",
    scope: "world",
    config: true,
    type: String,
    default: "This is unofficial, free content referencing third-party game rules. See HOMEBREW_NOTICE.md in the system folder.",
    hint: "Short notice about homebrew policy and references."
  });

  // Mook generator: the template folder name (module/mook-generator.js).
  registerMookSettings();

  // Register DataModel for all actor types we use
  CONFIG.Actor.dataModels ||= {};
  for (const t of ["character", "npc", "vehicle"]) {
    CONFIG.Actor.dataModels[t] = ActorDataModel;
  }

  // Register DataModel for all item types
  CONFIG.Item.dataModels ||= {};
  CONFIG.Item.dataModels.skill = SkillDataModel;
  CONFIG.Item.dataModels.weapon = WeaponDataModel;
  CONFIG.Item.dataModels["mecha-weapon"] = WeaponDataModel;
  CONFIG.Item.dataModels.armor = ArmorDataModel;
  CONFIG.Item.dataModels["mecha-loadout"] = MechaLoadoutDataModel;
  CONFIG.Item.dataModels.clip = ClipDataModel;

  // Use namespaced DocumentSheetConfig (no deprecation warning)
  const DSC = foundry.applications.apps.DocumentSheetConfig;

  // Unregister the core Actor sheet (V1) by specifying the class explicitly
  DSC.unregisterSheet(Actor, "core", foundry.appv1.sheets.ActorSheet);

  // Register our actor sheet
  DSC.registerSheet(Actor, "mekton-fusion", MektonActorSheet, {
    types: ["character", "npc", "vehicle"], // must match system.json actor types
    makeDefault: true,
    label: "Mekton Actor Sheet"
  });

  // Register our item sheet
  DSC.registerSheet(Item, "mekton-fusion", MektonFusionItemSheet, {
    types: ["skill", "weapon", "armor", "mecha-loadout", "clip"], // handle skills, weapons, armor, mecha loadouts and clips
    makeDefault: true,
    label: "Mekton Item Sheet"
  });

  // Initiative - Keep the fallback formula
  CONFIG.Combat.initiative = {
    formula: "1d10 + @system.stats.REF.value + @system.substats.initiative",
    decimals: 0
  };
});

// Body-location armor SP is derived from the actor's armor Items (highest SP
// covering a location wins) -- recompute on ANY armor change (drop, delete,
// sheet edit, macro) rather than stamping SP from the equip code path. Only
// the client that made the change runs it, or every connected client would
// write the same update. `changes` for updateItem is the diff, so only an
// baseSP/coverage/kind edit triggers a recompute.
for (const hook of ["createItem", "deleteItem", "updateItem"]) {
  Hooks.on(hook, (item, ...args) => {
    const actor = item.parent;
    if (!actor || item.type !== "armor") return;
    const userId = hook === "updateItem" ? args[2] : args[1];
    if (userId !== game.user.id) return;
    if (hook === "updateItem") {
      const sys = args[0]?.system ?? {};
      if (!("baseSP" in sys) && !("coverage" in sys) && !("kind" in sys)) return;
    }
    return recomputeActorArmorSp(actor, { excludeId: hook === "deleteItem" ? item.id : undefined });
  });
}

// A clip-fed weapon added to an actor comes with one full clip, loaded
// (module/data/ammo.js). Only the client that added it creates the clip.
Hooks.on("createItem", (item, options, userId) => {
  if (userId !== game.user.id || item.type !== "weapon" || !item.parent) return;
  return addStarterClips(item.parent, { only: [item], once: false });
});

// Two-layer limit (TABLE_RULINGS.maxArmorLayers): refuse a worn armor piece, or a
// coverage/kind change, that would put one more piece than the limit on any zone.
// Pieces already worn are never removed. Pre-hooks run only on the client making
// the change, so the warning goes to that user.
function armorLayerGuard(item, sys, excludeId) {
  const actor = item.parent;
  if (!actor || item.type !== "armor") return true;
  const over = armorLayerViolations(armorPieces(actor), effectiveCoverage(sys), excludeId);
  if (!over.length) return true;
  ui.notifications.warn(`${actor.name}: ${item.name} would be one layer too many on ${over.map(z => ARMOR_ZONES[z].label).join(", ")} `
    + `(at most ${TABLE_RULINGS.maxArmorLayers} armor pieces per zone). Remove a piece there first.`);
  return false;
}
Hooks.on("preCreateItem", (item) => armorLayerGuard(item, item.system));
Hooks.on("preUpdateItem", (item, changes) => {
  const sys = changes?.system ?? {};
  if (!("coverage" in sys) && !("kind" in sys)) return true;
  return armorLayerGuard(item, foundry.utils.mergeObject(item.toObject().system, sys, { inplace: false }), item.id);
});

// Incendiary burning: at each new combat round, every burning actor on the scene
// takes half its previous round's damage (see MektonActorSheet.tickBurning). Only
// the active GM's client runs it, and not when the tracker steps backwards.
Hooks.on("updateCombat", (combat, changes, options) => {
  if (!("round" in changes) || (options?.direction ?? 1) < 0) return;
  if (!game.users.activeGM?.isSelf) return;
  MektonActorSheet.tickBurning(combat);
});

// Start of a character's turn: its jammed weapons (fumble, Combat 7) clear
// (see MektonActorSheet.clearJams), then a blown-off limb or a torso at 0
// forces a Stun/Shock roll (see MektonActorSheet.turnStunCheck). Same guards as
// burning: active GM only, not when the tracker steps backwards.
Hooks.on("updateCombat", async (combat, changes, options) => {
  if (!("turn" in changes) && !("round" in changes)) return;
  if ((options?.direction ?? 1) < 0) return;
  if (!game.users.activeGM?.isSelf) return;
  await MektonActorSheet.clearJams(combat);
  MektonActorSheet.turnStunCheck(combat);
});

// Auto-seed skills when actors are created
// Fresh-actor init: start each body location's current hits at full (BOD-derived
// hitsMax). Schema `initial` can't reference BOD, so this happens once here, after
// the DataModel's prepareDerivedData() has already computed hitsMax for this actor.
Hooks.on("preCreateActor", (actor) => {
  if (!["character", "npc"].includes(actor.type)) return;
  const locations = actor.system?.body?.locations;
  if (!locations) return;
  const update = {};
  for (const [key, loc] of Object.entries(locations)) {
    update[`system.body.locations.${key}.hits`] = loc.hitsMax;
  }
  actor.updateSource(update);
});

Hooks.on("createActor", async (actor, options) => {
  // A generated mook is a full copy of its template: seeding would re-add skills the GM removed from it.
  if (options?.[MOOK_CREATE_OPTION]) return;
  if (["character", "npc"].includes(actor.type)) {
    console.log("mekton-fusion | Auto-seeding new actor:", actor.name);
    try {
      const result = await syncActorCoreItems(actor);
      if (result.created > 0) {
        ui.notifications.info(`Added ${result.created} default skills to ${actor.name}`);
      }
    } catch (err) {
      console.error("mekton-fusion | Auto-seeding failed for", actor.name, err);
    }
  }
});

// Actors sidebar: GM-only "Generate Mooks" button (v13 ApplicationV2 render hook).
Hooks.on("renderActorDirectory", addMookDirectoryButton);

// Ensure actor sheet synchronization
Hooks.on("updateActor", (actor, changes, options, userId) => {
  console.log("mekton-fusion | Actor updated:", actor.name, changes);
  console.log("mekton-fusion | Actor ID:", actor.id);
  console.log("mekton-fusion | Update options:", options);
  
  // Find all related actor sheets (including token actors and base actors)
  const sheetsToUpdate = [];
  function likelySameActorInstance(a, b) {
    if (!a || !b) return false;
    if (a.id === b.id) return true;
    try {
      const aToken = a.token ?? {};
      const bToken = b.token ?? {};
      if (aToken.actorId && aToken.actorId === b.id) return true;
      if (bToken.actorId && bToken.actorId === a.id) return true;
      const aProto = a.prototypeToken ?? a.system?.prototypeToken ?? aToken.prototypeToken ?? null;
      const bProto = b.prototypeToken ?? b.system?.prototypeToken ?? bToken.prototypeToken ?? null;
      if (aProto && bProto) {
        try { if (JSON.stringify(aProto) === JSON.stringify(bProto)) return true; } catch (e) {}
      }
    } catch (e) { console.warn('mekton-fusion | Error comparing actor prototypes', e); }
    return a.name === b.name;
  }

  Object.values(ui.windows).forEach(app => {
    if (app.constructor.name === "MektonActorSheet" && app.rendered && app.actor) {
      if (likelySameActorInstance(app.actor, actor)) {
        sheetsToUpdate.push({ app, reason: 'likely match' });
      }
    }
  });
  
  console.log("mekton-fusion | Found", sheetsToUpdate.length, "sheets to update");
  
  // Update all related sheets
  sheetsToUpdate.forEach(({ app, reason }) => {
    console.log("mekton-fusion | Re-rendering actor sheet for:", app.actor.name, "- reason:", reason);
    app.render(false);
  });
  
  // Also refresh any tokens on the canvas
  if (game.canvas?.tokens?.objects?.children) {
    game.canvas.tokens.objects.children.forEach(token => {
      if (token.document?.actorId === actor.id || 
          (!token.document?.actorLink && token.document?.name === actor.name)) {
        console.log("mekton-fusion | Refreshing token for:", actor.name, "- Link status:", token.document.actorLink);
        token.refresh();
      }
    });
  }
  
  // Use a small delay to ensure the update has propagated
  setTimeout(() => {
    sheetsToUpdate.forEach(({ app, reason }) => {
      if (app.rendered) {
        console.log("mekton-fusion | Delayed re-render for:", app.actor.name, "- reason:", reason);
        app.render(false);
      }
    });
  }, 100);
});

// Handle token updates that should propagate to linked actors
Hooks.on("updateToken", (tokenDocument, changes, options, userId) => {
  console.log("mekton-fusion | Token updated:", tokenDocument.name, changes);
  console.log("mekton-fusion | Token actorLink:", tokenDocument.actorLink);
  console.log("mekton-fusion | Has actor data override:", !!tokenDocument.delta);
  
  // If this token has actor data changes, we need to handle synchronization
  if (changes.actorData || (changes.delta && Object.keys(changes.delta).length > 0)) {
    console.log("mekton-fusion | Token has actor data changes");
    
    const baseActor = tokenDocument.actor;
    if (baseActor) {
      // Force re-render of all actor sheets for the base actor
      Object.values(ui.windows).forEach(app => {
        if (app.constructor.name === "MektonActorSheet" && app.rendered) {
          if (app.actor?.id === baseActor.id || (app.actor?.isToken && app.actor.token?.baseActor?.id === baseActor.id)) {
            console.log("mekton-fusion | Re-rendering actor sheet from token update for:", app.actor.name);
            app.render(false);
          }
        }
      });
    }
  }
  
  // Also handle regular token updates for linked actors
  if (tokenDocument.actorLink && tokenDocument.actor) {
    const actor = tokenDocument.actor;
    console.log("mekton-fusion | Token has linked actor:", actor.name);
    
    // Force re-render of all open actor sheets for this actor
    Object.values(ui.windows).forEach(app => {
      if (app.constructor.name === "MektonActorSheet" && app.actor?.id === actor.id && app.rendered) {
        console.log("mekton-fusion | Re-rendering linked actor sheet from token update for:", actor.name);
        app.render(false);
      }
    });
  }
});

// Handle item creation on actors
Hooks.on("createItem", (item, options, userId) => {
  console.log("mekton-fusion | Item created hook fired:", item.name, "type:", item.type, "on actor:", item.parent?.name);
  
  if (item.parent && item.type === "skill") {
    const sourceActor = item.parent;
    console.log("mekton-fusion | Processing item sync for:", item.name, "from actor:", sourceActor.name, "ID:", sourceActor.id);
    
    // Find other actor sheets for the same actor (different sheet instances)
    const allWindows = Object.values(ui.windows);
    console.log("mekton-fusion | Checking", allWindows.length, "windows for related actors");
    
    allWindows.forEach(app => {
      if (app.constructor.name === "MektonActorSheet" && app.rendered && app.actor) {
        console.log("mekton-fusion | Checking app actor:", app.actor.name, "ID:", app.actor.id, "isToken:", app.actor.isToken);
        
        // For linked tokens, both will have the same ID but different isToken status
        if (app.actor.id === sourceActor.id && app.actor.isToken !== sourceActor.isToken) {
          console.log("mekton-fusion | Found linked actor sheet to refresh:", app.actor.name, "isToken:", app.actor.isToken);
          // Just refresh the other sheet since they share the same data
          app.render(false);
        }
      }
    });
  }
});

// Handle item updates on actors
Hooks.on("updateItem", (item, changes, options, userId) => {
  console.log("mekton-fusion | Item updated hook fired:", item.name, "type:", item.type, "changes:", changes, "on actor:", item.parent?.name);
  
  if (item.parent && item.type === "skill") {
    const sourceActor = item.parent;
    console.log("mekton-fusion | Processing item update sync for:", item.name, "from actor:", sourceActor.name);
    
    // Find other actor sheets for the same actor (different sheet instances)
    Object.values(ui.windows).forEach(app => {
      if (app.constructor.name === "MektonActorSheet" && 
          app.rendered && 
          app.actor && 
          app.actor.id === sourceActor.id && 
          app.actor.isToken !== sourceActor.isToken) {
        
        console.log("mekton-fusion | Found linked actor sheet to refresh:", app.actor.name, "isToken:", app.actor.isToken);
        // Just refresh the other sheet since they share the same data
        app.render(false);
      }
    });
  }
});

// Handle item deletion on actors
Hooks.on("deleteItem", (item, options, userId) => {
  console.log("mekton-fusion | Item deleted hook fired:", item.name, "type:", item.type, "from actor:", item.parent?.name);
  
  if (item.parent && item.type === "skill") {
    const sourceActor = item.parent;
    console.log("mekton-fusion | Processing item deletion sync for:", item.name, "from actor:", sourceActor.name);
    
    // Find other actor sheets for the same actor (different sheet instances)
    Object.values(ui.windows).forEach(app => {
      if (app.constructor.name === "MektonActorSheet" && 
          app.rendered && 
          app.actor && 
          app.actor.id === sourceActor.id && 
          app.actor.isToken !== sourceActor.isToken) {
        
        console.log("mekton-fusion | Found linked actor sheet to refresh:", app.actor.name, "isToken:", app.actor.isToken);
        // Just refresh the other sheet since they share the same data
        app.render(false);
      }
    });
  }
});

// Force synchronization on any actor sheet render
Hooks.on("renderActorSheet", (app, html, data) => {
  if (app.constructor.name === "MektonActorSheet") {
    console.log("mekton-fusion | Actor sheet rendered for:", app.actor.name);
    console.log("mekton-fusion | Is token actor:", app.actor.isToken);
    console.log("mekton-fusion | Actor ID:", app.actor.id);
  }
});

// Handle token actor updates specifically
Hooks.on("updateTokenActor", (tokenActor, changes, options, userId) => {
  console.log("mekton-fusion | Token actor updated:", tokenActor.name, changes);
  
  // This is for unlinked token actors - force refresh of related sheets
  Object.values(ui.windows).forEach(app => {
    if (app.constructor.name === "MektonActorSheet" && app.actor?.id === tokenActor.id && app.rendered) {
      console.log("mekton-fusion | Re-rendering token actor sheet for:", tokenActor.name);
      app.render(false);
    }
  });
});

Hooks.once("ready", () => {
  console.log("mekton-fusion | ready");

  // Relay sender (damage-relay.js header): Foundry's server stamps the real
  // sender on each user query, but v13's CONFIG.queries handlers don't get it.
  // This second listener sees the same arguments and records it for the handler.
  game.socket.on("userQuery", (senderId, queryId, queryName, queryData) => recordQuerySender(queryName, queryData, senderId));

  // Deferred damage application: the attack resolver posts an "Apply to
  // targeted token" button when it couldn't resolve a unique target at roll
  // time (0 or >1 tokens targeted). Delegated on document so it keeps working
  // across chat log re-renders/scrollback without a renderChatMessage hook.
  $(document).on('click', '.mf-apply-damage', async ev => {
    ev.preventDefault();
    const btn = ev.currentTarget;
    if (btn.disabled) return;
    const key = btn.dataset.locKey;
    const locLabel = btn.dataset.locLabel;
    const dmgTotal = Number(btn.dataset.dmg) || 0;

    const targets = Array.from(game.user.targets);
    if (targets.length !== 1 || !targets[0].actor) {
      ui.notifications.warn('Target exactly one token before applying damage.');
      return;
    }
    btn.disabled = true;

    const targetActor = targets[0].actor;
    // data-zone: the armor zone the attack rolled (absent on cards from before 0.3.28).
    // data-knockout: a Knockout strike always forces a Stun/Shock roll (armor applies as normal).
    // data-ap: an [AP] weapon's hit, the armor counts at half SP.
    const knockout = btn.dataset.knockout === '1';
    const applied = await MektonActorSheet._applyLocationDamage(targetActor, key, dmgTotal, {
      zone: btn.dataset.zone || undefined,
      damageType: btn.dataset.damageType === 'bruise' ? 'bruise' : 'wound',
      forceStun: knockout, armorPiercing: btn.dataset.ap === '1',
      // The card's attacker (cards from before 0.3.46 carry none: a player's relayed apply is then refused).
      attacker: btn.dataset.attackerUuid ? foundry.utils.fromUuidSync(btn.dataset.attackerUuid) : null
    });
    const speaker = ChatMessage.getSpeaker({ actor: targetActor });
    const from = btn.dataset.attacker ? ` from <strong>${escapeHtml(btn.dataset.attacker)}</strong>` : '';
    const content = `Applied <strong>${dmgTotal}</strong> damage${from} ${damageTo(targetActor.name, locLabel)}: ${MektonActorSheet._formatDamageAppliedHtml(applied)}`;
    await ChatMessage.create({ speaker, content });
  });

  // Mecha burst-fire chat card: each hit gets its own "Apply" button, targeting
  // the mech the same way .mf-apply-damage does (exactly one targeted token).
  $(document).on('click', '.mf-apply-mecha-hit', async ev => {
    ev.preventDefault();
    const btn = ev.currentTarget;
    if (btn.disabled) return;
    const targets = Array.from(game.user.targets);
    if (targets.length !== 1 || !targets[0].actor) {
      ui.notifications.warn('Target exactly one mech token before applying.');
      return;
    }
    const actor = targets[0].actor;
    if (!actor.isOwner) {
      ui.notifications.warn("Only the GM or the target's owner can apply damage.");
      return;
    }
    btn.disabled = true;
    // A burst flags each Mega-Crit hit itself (salvo-method allocation): no armor on this location.
    const megaCrit = btn.dataset.mega === '1';
    await MektonActorSheet._applyMechaHit(actor, btn.dataset.loc, Number(btn.dataset.dmg) || 0, { megaCrit });
  });

  // Mecha "Apply hit" button (posted on every damaging Armament roll): GM rolls
  // hit location(s) per the Hit Location Chart and applies staged-penetration
  // damage to the targeted mech in one go. GM-only -- this system has no socket
  // to relay a player's apply request, so a player applying to someone else's
  // mech can't be done safely here.
  $(document).on('click', '.mf-apply-mecha-salvo', async ev => {
    ev.preventDefault();
    const btn = ev.currentTarget;
    if (btn.disabled) return;
    if (!game.user.isGM) {
      ui.notifications.warn('Only the GM can apply mecha hits.');
      return;
    }
    const targets = Array.from(game.user.targets);
    const actor = targets.length === 1 ? targets[0].actor : null;
    const servos = (actor?.system?.mecha?.servos ?? []).filter(s => s?.id);
    if (!actor || !servos.length) {
      ui.notifications.warn('Target exactly one mech token (with servos) before applying.');
      return;
    }

    const isMissile = btn.dataset.missile === '1';
    const hitsDefault = Math.max(1, Number(btn.dataset.hits) || 1);
    const marginDefault = btn.dataset.margin ?? '';

    let form;
    try {
      form = await Dialog.prompt({
        title: 'Apply Mecha Hit',
        content: `<p>Hits (burst = margin capped at BV; missile salvo = margin × ⌈fired/10⌉):</p><input type="number" name="hits" value="${hitsDefault}" min="1" style="width:100%" autofocus/>`
          + `<p>Margin (attack − defense${isMissile ? '' : ', optional'}):</p><input type="number" name="margin" value="${escapeHtml(marginDefault)}" style="width:100%"/>`
          // Multi-hit crits are counted from the margin and land on the first hits (salvo method).
          + `<p class="mf-salvo-crits" style="font-size:0.9em;"></p>`
          + (isMissile ? ''
              : `<p><label><input type="checkbox" name="mega"/> Mega-Crit (single hit, margin ≥10: bypasses armor, no ablation)</label></p>`)
          + `<p>Chart for Critical hits (margin ≥5 — attacker's choice):</p><select name="chart" style="width:100%" disabled>`
          + `<option value="normal">Random (Hit Location Chart)</option><option value="special">Special</option><option value="cinematic">Cinematic</option></select>`
          + `<p>Location:</p><select name="loc" style="width:100%"><option value="">Random (${isMissile ? 'salvo walks down the chart from one roll' : 'Hit Location Chart'})</option>`
          + servos.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.servo || s.id)}</option>`).join('')
          + `</select>`,
        label: 'Apply',
        render: html => {
          // Margin drives the crits. Single hit: Mega-Crit auto-checks (still overridable by
          // hand), a plain Critical unlocks the chart pick. Missile salvo, or several hits with
          // a margin (mecha autofire): show the per-hit counts; the Mega-Crit box doesn't
          // apply, and the chart pick unlocks when any hit is a plain Critical.
          const syncTier = () => {
            const raw = html.find("[name='margin']").val();
            const hits = Number(html.find("[name='hits']").val()) || 1;
            const chart = html.find("[name='chart']");
            const mega = html.find("[name='mega']");
            const counted = isMissile || (raw !== '' && hits > 1);
            let critAvailable;
            if (counted) {
              const c = salvoCritCounts(raw === '' ? 0 : raw, hits);
              html.find('.mf-salvo-crits').text(`Crits on the first ${isMissile ? 'missiles' : 'hits'}: ${c.mega} Mega-Crit, ${c.crit} Critical, ${c.normal} normal.`);
              mega.prop('checked', false).prop('disabled', true);
              critAvailable = c.crit > 0;
            } else {
              html.find('.mf-salvo-crits').text('');
              mega.prop('disabled', false);
              const tier = raw === '' ? 'none' : critTier(raw);
              if (raw !== '') mega.prop('checked', tier === 'mega');
              critAvailable = tier === 'crit';
            }
            chart.prop('disabled', !critAvailable);
            if (!critAvailable) chart.val('normal');
          };
          html.find("[name='margin'], [name='hits']").on('input', syncTier);
          syncTier();
        },
        callback: html => {
          const raw = html.find("[name='margin']").val();
          return {
            hits: Math.max(1, Number(html.find("[name='hits']").val()) || 1),
            megaCrit: html.find("[name='mega']").is(':checked'),
            chart: html.find("[name='chart']").val() || 'normal',
            margin: raw === '' ? null : Number(raw),
            tier: raw === '' ? null : critTier(raw),
            servoId: html.find("[name='loc']").val() || null
          };
        }
      });
    } catch (_) { return; }

    btn.disabled = true;
    await MektonActorSheet._applyMechaSalvo(actor, {
      kills: Number(btn.dataset.kills) || 0, hits: form.hits, megaCrit: form.megaCrit, servoId: form.servoId,
      missile: isMissile, margin: form.margin, chart: form.chart, tier: form.tier
    });
  });

  // Override Combat.rollInitiative to use exploding dice
  if (CONFIG.Combat.documentClass) {
    const originalCombatRollInitiative = CONFIG.Combat.documentClass.prototype.rollInitiative;
    
    CONFIG.Combat.documentClass.prototype.rollInitiative = async function(ids, formula, updateTurn, messageOptions) {
      // Get combatants to roll for
      const combatants = this.combatants.filter(c => ids.includes(c.id));
      
      for (const combatant of combatants) {
        const actor = combatant.actor;
        if (!actor) continue;
        
        try {
          // Use our exploding d10 system
          const { roll, total: base, plusDice, minusDice, capped, maxExtra } = await MektonActorSheet._rollBidirectionalExplodingD10();
          
          // Get REF and initiative modifier
          const refVal = actor.system?.stats?.REF?.value ?? 0;
          const initMod = actor.system?.substats?.initiative ?? 0;
          const finalTotal = base + refVal + initMod;
          
          // Update the combatant
          await combatant.update({ initiative: finalTotal });
          
          // Create chat message
          const plusStr = plusDice.join(' + ');
          const minusStr = minusDice.length ? ' - (' + minusDice.join(' + ') + ')' : '';
          const flavorParts = [`(${plusStr}${minusStr})`, `REF ${refVal}`];
          if (initMod !== 0) flavorParts.push(`Init Mod ${initMod >= 0 ? '+' : ''}${initMod}`);
          
          const explodedUp = plusDice.some(d => d === 10);
          const explodedDown = minusDice.some(d => d === 1);
          let tag = '';
          if (explodedUp && explodedDown) tag = '<span class="exploding">[Exploding Up/Down]</span>';
          else if (explodedUp) tag = '<span class="exploding">[Exploding Up]</span>';
          else if (explodedDown) tag = '<span class="exploding">[Exploding Down]</span>';
          
          const capTag = capped ? ` <span class="exploding cap">[Cap ${maxExtra}]</span>` : '';
          
          const flavor = `<strong>${actor.name}</strong> rolls Initiative ${tag}${capTag} = ${flavorParts.join(' + ')} = <strong>${finalTotal}</strong>`;
          
          const speaker = ChatMessage.getSpeaker({ actor });
          await roll.toMessage({ speaker, flavor });
          
        } catch (error) {
          console.error("mekton-fusion | Error rolling custom initiative for", actor.name, ":", error);
          // Fall back to original for this combatant
          await originalCombatRollInitiative.call(this, [combatant.id], formula, false, messageOptions);
        }
      }
      
      // Sort combatants if requested
      if (updateTurn) {
        await this.update({ turn: 0 });
      }
      
      return this;
    };
  }
  
  // Override individual combatant rollInitiative as backup
  if (CONFIG.Combatant.documentClass) {
    const originalRollInitiative = CONFIG.Combatant.documentClass.prototype.rollInitiative;
    
    CONFIG.Combatant.documentClass.prototype.rollInitiative = async function(formula) {
      const actor = this.actor;
      if (!actor) return originalRollInitiative.call(this, formula);

      try {
        // Use our exploding d10 system
        const { roll, total: base, plusDice, minusDice, capped, maxExtra } = await MektonActorSheet._rollBidirectionalExplodingD10();
        
        // Get REF and initiative modifier
        const refVal = actor.system?.stats?.REF?.value ?? 0;
        const initMod = actor.system?.substats?.initiative ?? 0;
        const finalTotal = base + refVal + initMod;
        
        // Create flavor text showing the breakdown
        const plusStr = plusDice.join(' + ');
        const minusStr = minusDice.length ? ' - (' + minusDice.join(' + ') + ')' : '';
        const flavorParts = [`(${plusStr}${minusStr})`, `REF ${refVal}`];
        if (initMod !== 0) flavorParts.push(`Init Mod ${initMod >= 0 ? '+' : ''}${initMod}`);
        
        const explodedUp = plusDice.some(d => d === 10);
        const explodedDown = minusDice.some(d => d === 1);
        let tag = '';
        if (explodedUp && explodedDown) tag = '<span class="exploding">[Exploding Up/Down]</span>';
        else if (explodedUp) tag = '<span class="exploding">[Exploding Up]</span>';
        else if (explodedDown) tag = '<span class="exploding">[Exploding Down]</span>';
        
        const capTag = capped ? ` <span class="exploding cap">[Cap ${maxExtra}]</span>` : '';
        
        const flavor = `<strong>${actor.name}</strong> rolls Initiative ${tag}${capTag} = ${flavorParts.join(' + ')} = <strong>${finalTotal}</strong>`;
        
        // Create a roll result and send to chat
        const speaker = ChatMessage.getSpeaker({ actor });
        await roll.toMessage({ speaker, flavor });
        
        // Update the combatant's initiative
        await this.update({ initiative: finalTotal });
        return this;
        
      } catch (error) {
        console.error("mekton-fusion | Error in custom initiative roll:", error);
        // Fall back to original method on error
        return originalRollInitiative.call(this, formula);
      }
    };
  } else {
    console.warn("mekton-fusion | CONFIG.Combatant.documentClass not available for initiative override");
  }
  
  // Migration: ensure stats follow { value } shape for new DataModel
  for (const actor of game.actors.contents ?? []) {
    const stats = actor.system?.stats;
    if (!stats) continue;
    let changed = false;
    for (const [k, v] of Object.entries(stats)) {
      if (v !== null && typeof v === 'object' && Object.prototype.hasOwnProperty.call(v, 'value')) continue;
      // v is likely a number or malformed object; wrap
      const numeric = (typeof v === 'number') ? v : Number(v?.value ?? v) || 0;
      stats[k] = { value: numeric };
      changed = true;
    }
    if (changed) {
      actor.update({ 'system.stats': stats }).catch(err => console.warn('mekton-fusion | stat migration failed for actor', actor.id, err));
    }
  }
});
