# Mekton Fusion — Roadmap

## 1.0 goal

> I can run a full session of my campaign with no paper sheets: characters,
> human-scale combat, and GM-statted NPC mecha in combat.

1.0 is for my table, not public release. Anything that doesn't serve that
sentence goes in the Parking lot.

## Rules policy

- **Table rulings are the default.** RAW toggles come after 1.0.
- **Every ruling lives in `module/rules/table-rulings.js`.** Code never hardcodes
  a ruling inline; it calls the named ruling. That keeps the later move to
  `game.settings` checkboxes a one-file change.
- **Core is Interlock (Mekton Zeta / Zeta Plus).** CP2020-only mechanics (BTM,
  cyberware/Humanity, netrunning, CP2020 roles) are out of scope before 1.0.

### Current table rulings
- Rules are consistent across scales; scale only changes numbers (per MZ+ ATM Scaling), never mechanics.
- No knockback.
- Mecha ammo: missile salvos spend 1 ammo per missile fired. Spare clips are tracked per weapon, reloading takes an Action, and full rearm happens at a depot. Infinite-shot beams use no ammo.
- Mecha damage: excess damage past a servo's 0 Kills is lost. A hit-location roll of 9 (Other) rerolls if the mecha has no wing or tail. In a missile salvo walk, a 9 with no wing or tail is skipped (the walk moves on to 10), not rerolled.
- Players choose the hit location only on aimed shots. On a Crit, the attacker chooses the chart (RAW). Salvo walks are not chosen.
- Human-scale: no armor bypass for characters. Burst fire plays RAW. Armor ablation uses the 5-Hit threshold (see Interpretations). The GM Difficulty option stays, for sneak attacks with no evade or dodge.
- Hard armor: helmets, plate, Military Suit, Powered Armor. Everything else is soft.
- Personal armor: at most 2 pieces per zone (`maxArmorLayers`). Layers never add; one active piece protects a zone.
- Close combat: default location (torso, or legs for sweeps) is free; other locations cost head -4, arm/leg -2 on top of maneuver WA; single-location maneuvers take no extra penalty. Playtest values. Bite included (overrides core's no-penalty Bite).
- Quick applies to characters: fist strikes (Punch, Claw, Elbow, Backhand, Chop, Jab), Quarterstaff, Nunchaku/Tonfa.
- Parry skill: Blade; swords use the higher of Blade and Fencing (`fencingWeapons`: Broadsword, Sword, Rapier, Monosword, Energy Sword, or any weapon on the Fencing skill).
- Improvised parry DA -2; a weapon's shooting WA never applies to parrying.
- Improvised clubbing with firearms: WA -2, Bruise, 1D3+ handgun / 1D6+ long gun (playtest), Blade skill. Auto Weapons club as handguns at Pocket/Jacket concealability, else as long guns.
- No parry wear on personal weapons.
- Martial Art is unarmed-only (not a weapon attack skill).
- Arm Block (house, adapted from Interlock Unlimited): vs melee and unarmed attacks; uses the higher of HtH and Martial Art; margin 0-4 = damage to the blocking arm, 5+ = no damage (playtest).
- Bruises heal 1 per hour of rest (Fists From Hell); MZ's Bruises rows are unused. Wounds heal per MZ Natural Recovery / Medical Attention tables.
- Realistic Damage Table penalties automated on the core damage states (`realisticDamagePenalties`).
- Torso at 0 Hits: Stun/Shock roll each turn and -2 to all actions, not automatic unconsciousness (Realistic Damage Table) (`torsoZeroStunCheck`). A torso full of Bruises also rolls each turn, with no -2; the head is unchanged.
- Waking from unconsciousness is manual: an unconscious character stays down until the GM removes the Unconscious status (an intervention by another character, or a hospital). No wake-up rolls. Removing the status doesn't change Hits.
- Helpless targets (Unconscious, Asleep or Defeated/dead status, or a head/torso unconscious or dead by its track) get no defense (`helplessStatuses`). Melee and close combat hit on anything but a natural 1, at the chosen location with no called-shot penalty. Ranged goes against Difficulty 10 by default (`helplessRangedDifficulty`), with range, cover, WA and called-shot modifiers as normal.
- Fumbles from Interlock Unlimited (p.37) on all 1D10 rolls (playtest).

### Interpretations
Where the book is silent or ambiguous and the table decided. These are not settings toggles.
- Parried through-damage goes to the originally rolled location.
- Salvo crit chart (Random/Special/Cinematic) is chosen once per salvo. Random must remain an option.
- Ties go to the defender in all combat, including vs GM Difficulty.
- Pod destroyed at 0 armor or when all its weapons are destroyed; contents are dropped (offline), not destroyed. No-armor pod: destroyed by its first hit.
- Several weapons in a pod: a random weapon takes the hit; damage past its Kills is lost.
- Non-weapon pod contents (sensors, subassemblies): the GM adjudicates. Not codified.
- Mesh/plate weight and cost are per Single location; a thigh or lower leg is half a location (Jacket = 3, Overcoat = 4, Pants = 2, Shorts = 1, Boots = 1).
- Chop and Crescent have no free location (they can't reach the torso).
- Melee leg hits split thigh / lower leg 50/50, on the side the attacker chose.
- Eyes/sensors (Jab) damage the head.
- Throw and Slam are WA 0 for humans: the book's -1 per 10 tons heavier is a mecha rule.
- Slam's damage lands on a random hit location (the book gives none).
- Grab doesn't move items automatically: the taken item leaves the target's hand and the GM moves it.
- Sprained ("Fists From Hell" Bruise Damage addendum): a limb whose track is full and holds at least one Bruise; -3 per sprained limb on rolls that use it (`sprainedLimbPenalty`). Roll dialogs list sprained limbs and the player ticks the ones the roll uses.
- Weapon parries only work against melee-weapon/EMW attacks (RAW); the Arm Block covers unarmed attacks.
- One defense after a failed Evade: a weapon Parry or an Arm Block, not both. A GM Difficulty attack (unaware target) gets neither.
- In hand: draw only on your own turn (honor system).
- Blocking arm: the arm with the most Hits left, then the best armor; a broken arm can't block.
- Knockout strike (MZ core, Knockout Damage): its 1 Hit is a normal Bruise against armor (hard armor stops it, soft is ignored, the ablation threshold applies); the Stun/Shock roll always happens, even if armor stopped the Hit. Never armor piercing.
- AP at human scale = melee weapons marked [AP] in the core table; halved SP rounds down. It applies to natural armor, and to hits that still land after a parry or block. An AP weapon used for Bruise halves only hard armor. A firearm clubbing never pierces.
- Battleaxe is not AP (errata p.98 removes axes from AP, which overrides its [AP] marker in the personal weapons table).
- Personal armor ablates 1 SP only on hits of 5+ Hits (MZ ATM human-scale ablation rate, applied to the Personal Armor Table). Mecha unchanged.
- Natural recovery injury type, re-read each day from the location's Wound Hits (from MZ human damage thresholds): Hits > 0 Wounds; a limb at 0 to -1 Broken, -2 or below Mangled, -5 or below severed (doesn't heal by the tables: needs prosthetic/regeneration); head or torso at 0 or below Internal, -2 or below dead (doesn't heal). Only a location with Wounds recovers or worsens.
- Burns heal as Wounds (burn damage isn't tracked separately).
- Fumbles: a roll with no skill (stat-only, or rank 0) always confirms a fumble on a natural 1. The fumble table is picked by the roll's skill/stat (combat -> Combat; REF/BODY physical -> Athletics; TECH -> Tech; EMP/ATTR/COOL social -> Social; INT/EDU -> INT; else a plain fumble). A fumble on a defense roll (Evade, Parry, Arm Block) uses the Combat table.
- Wound penalties stack across locations; Wounds only (Bruises never trigger them; Sprained is separate). "At 1 Hit remaining" needs at least one Wound. Rolls with no dialog (Evade, Parry, Arm Block, mecha armament rows, shift-click rolls) always take the penalty.
- Seeded skills = MZ core Master Skill List + mechanically used profession skills (Oratory, EW, Forgery, Fencing, Martial Art, Demolitions, Whip, Archery) + MZ+ psionic skills. Profession flavor skills and online-supplement skills are custom skills.

### RAW notes
Easy to mistake for house rules. RAW, so no entry in `table-rulings.js`.
- A burst spends 1 shot regardless of BV, at every scale (MZ+ ATM Ammunition: one burst is bought as one Shot).

## Versioning

- **Minor** (0.x.0) = a milestone is complete.
- **Patch** (0.x.y) = work toward the next milestone; e.g. 0.3.y patches build toward 0.4.0.
- Only one milestone is open at a time.
- Patch numbers are assigned when a patch ships, never in advance. Unbuilt items are an ordered checklist under their milestone; when one ships, tick it and add its version, e.g. "[x] Quick melee attacks (0.3.31)".

## Definition of done (every change)

- [ ] Works on Foundry v13
- [ ] Schema change ⇒ migration included
- [ ] CHANGELOG entry
- [ ] README updated if the change is user-visible

## Pending network/security audit
Every network path the system adds, and what it accepts. Review all of them in one pass.
- **Damage relay** (`mekton-fusion.applyLocationDamage`, Foundry v13 User query to the active GM; 0.3.44,
  hardened 0.3.46). Accepts one location-damage write on one actor: a body location key, an armor zone
  key, damage 0-999, Wound or Bruise, force-Stun and AP flags, a Stun modifier within +/-10; never
  "ignore armor". The GM side requires the server-stamped sender to own the named attacker (a GM sender
  always may), and the target (linked or its own token) and the attacker to have a token on the named
  scene. Accepted: a GM-whispered audit line. Rejected: logged on the GM's console.
- **Close-effect relay** (`mekton-fusion.applyCloseEffect`, same route; 0.3.46). Accepts one of: Prone on;
  pins on 1-4 limbs (rArm, lArm, rLeg, lLeg) by the attacker itself; or one in-hand weapon of that actor
  put out of hand. Same sender, scene, audit and logging rules as the damage relay.
- **Sender capture** (0.3.46): a second `userQuery` socket listener records the server-stamped sender
  id per request object, because v13's `CONFIG.queries` handlers don't receive it. Relies on socket.io
  calling every listener synchronously with the same arguments (checked in the v13.351 client); if that
  ever breaks, the sender is unknown and every relayed request is rejected (fails closed). Re-check on
  Foundry v14, which may pass the sender directly.

## Milestones

### 0.4 — Human-scale polish ◀ CURRENT
**Done when:** a human-scale fight runs without paper.
- [x] Armor ablation (staged penetration); 5-Hit threshold at human scale (0.3.26)
- [x] Burst fire, RAW
- [x] No armor bypass (ruling)
- [x] GM Difficulty option retained
- [x] Human-scale armor coverage: 8 zones, garment presets, drop-on-zone, per-zone weight/cost (0.3.24)
- [x] Human-scale close combat: called locations, maneuver picker, maneuver damage (0.3.25)
- [x] Bite maneuver with mouth position (0.3.26)
- [x] Human-scale armor ablation threshold: 1 SP only on hits of 5+ (0.3.26)
- [x] Attack card clarity + friendly-fire guard: cards name attacker and target, exploding chains in words, confirm before attacking a friendly token (0.3.27)
- [x] Human-scale armor protection: best single piece per zone, sticky ablation (0.3.28)
  - The active piece loses 1 SP on that zone only, and only for a hit of >= `personalArmorAblationThreshold` (before armor); never more than 1 per hit. Use `ablatePersonalArmor()`.
  - Check: Heavy Mesh (15) + Light Mesh (10) on the torso, hits of 6 damage. After 6 hits the torso is at 9 (still Heavy Mesh); after 15 hits Light Mesh's 10 takes over.
- [x] Bruise damage, Fists From Hell core rule (0.3.29)
  - Soft pieces are ignored by Bruise attacks (no protection, no ablation).
  - Hard pieces protect normally and ablate only at >= `personalArmorAblationThreshold`.
  - A bruise hit uses the highest-currentSP hard piece covering the zone and doesn't change the wound `activeArmorId`.
- [x] Body tab redesign, UI only: Location | Armor | Hits | Status, one Hits bar per location, a location editor on row click; "SDP" renamed "Hits" (0.3.30)
- [x] Quick melee attacks, human scale: two attacks in one Action for Quick weapons and fist strikes (0.3.31)
- [x] Human-scale defense: In hand, weapon Parry, Arm Block, improvised use, Martial Art unarmed-only (0.3.32)
- [x] Armor piercing, melee: [AP] weapons meet armor at half SP (round down), ablation unchanged; Knockout no longer bypasses armor (0.3.33)
- [x] GM recovery tools: Full Recovery, Repair Armor, Rest; natural Wound recovery stays manual (0.3.34)
- [x] Natural recovery: Recover N days, Wounds per MZ Natural Recovery / Medical Attention tables, Bruises per hour rested, preview first, deterioration only when ticked (0.3.35)
- [x] Wound penalties: Realistic Damage Table on every roll (stacked, GM can untick per roll), MA/Lift halving, Stun/Shock every turn with a blown-off limb or a torso at 0 Hits (0.3.36)
- [x] Helpless targets: no defense vs Unconscious/Asleep/Defeated; melee auto-hits except a natural 1 with no called-shot penalty, ranged vs Difficulty 10; Bruise-wraparound split on the card (0.3.37)
- [x] Fumbles (Interlock Unlimited p.37, playtest): confirm a natural 1 vs skill rank, then the Combat / Athletics / Tech / Social / INT table; automate Combat drop, jam, self-wound and party wound, and Athletics damage (0.3.38)
- [x] Mook generator (human): GM copies a template NPC from the "Mook Templates" folder into fresh, numbered, linked actors, optionally placing tokens (0.3.41)
- [x] Skill list cleanup: seed = MZ core + used profession skills + MZ+ psionics; psionic groups, resist stat, cost and Lens flag; Update Characters keeps ranked removed skills (0.3.42)
- [x] Catalog icons: personal armor and weapons use verified Foundry v13 core icons; Update Characters moves owned copies off the old paths once (0.3.43)
- [x] Players can damage tokens they don't own: the hit is applied by the active GM's client via a validated User query; not applied (and the card says so) with no GM online (0.3.44)
- [x] Ammunition step 1, clips and counting, HE only: clip items (capacity from the weapon's Shots),
      loading, firing decrements, reload/clip swap costs 1 Action (ATM), the card shows rounds left,
      spare clips in inventory. A personal-weapon burst uses 1 shot (same ATM rule as mecha; all
      scales) (0.3.45)
- [x] Close combat, remaining human maneuvers: Throw, Slam, Trip/Sweep, Grab, Pin, Bearhug, Tackle;
      Pinned limbs (no attack, parry or block with a pinned arm); Escape (MZ core p.100) (0.3.46)
- [ ] Shotgun hit chart, human scale. MZ core p.96 (Shotguns). Spec:
  - Applies to weapons flagged `shotgun` (Shotgun, Auto Shotgun, 2-Barrel Shotgun): a new weapon
    boolean, set in the catalog, GM-overridable, set on owned copies once via the usual flag pattern.
  - Damage replaces the weapon's dice: for each point the attack beats the defense (Evade, or the
    GM Difficulty when there's no defense roll), 2 points of damage, 1 to each of two locations
    rolled on the Shotgun Hit Chart (1D10): 1-2 Head & Torso, 3-4 Left Arm & Torso, 5-6 Right Arm &
    Torso, 7-8 Left Leg & Right Leg, 9-10 Torso & Torso (both points to the torso). A leg picks the
    thigh or lower leg zone by the existing 50/50 rule.
  - Each location's damage resolves separately against that zone's armor (active piece, ablation
    threshold, Wound type). A margin of 0 or less is a miss (ties to the defender).
  - Double barrel (2-Barrel Shotgun): the dialog offers "both barrels at one target" = 4 points per
    point of success (2 per location).
  - Not callable (it uses its own chart).
  - Card: "Shotgun: beat by 4 -> Head & Torso, 4 each", with each location's armor line.
  - Tests: margin 4 single barrel = 4 + 4 to the rolled pair; double barrel = 8 + 8; 9-10 puts 8
    on the torso; a tie misses; armor resolves per location.
- [ ] Human-scale ranged aimed shots. MZ core p.95-96 (Called Shots), mecha table applied at
      human scale under "mecha rules apply at all scales". Spec:
  - Ranged attack dialog: "Called location" selector, default Random. Any body location (head,
    torso, arms, legs; a leg resolves thigh/lower leg by the existing 50/50 split) costs
    `rangedCalledShotPenalty` = -3; eyes/small targets cost `rangedCalledSmallPenalty` = -5 and
    resolve to the head. A held weapon (-4) waits for the parked "attacking held weapons" item.
  - A called shot that hits lands on that location (no location roll); a miss misses entirely.
  - Bursts and salvos can't be called (RAW p.96): hide the selector when Fire Mode = Burst.
  - Helpless targets: ranged called shots still take the penalty (already the ruling).
  - Aim already allows +4 (+1 per Action, RAW p.95); no change.
  - Tests: a called torso at -3 hits the torso; Burst hides the selector; a miss rolls no location.
  - Ruling confirmed. At ship, add to Current table rulings: "Ranged called shots: -3 any
    location, -5 eyes/small targets (mecha Called Shots table applied at human scale)."
- [ ] Medical drugs. Spec:
  - New consumable item type `drug`: name, cost, TL, quantity, effect key, notes. A compendium of
    the six MZ drugs, descriptions paraphrased. A "Use" button on the Equipment tab targets self or
    the single targeted token; quantity -1 (floors at 0); the chat card names user, target and effect.
  - `regenerationSpray`: heal 2 on a chosen location, Wounds first, then Bruises. Can't heal a limb
    at 0 Hits or below (broken bones).
  - `dsxAmpoule`: Full Recovery on the target. On a dead target the GM is asked "within 10 Turns of
    death?": yes = full heal and clear dead; no = no effect, the dose is still used.
  - `painkiller`: +2 to Stun/Shock rolls for a duration by the drug's TL (playtest table in
    `table-rulings.js`: TL5 1 minute, TL6 10 minutes, TL7 1 hour, TL8 8 hours, TL9 1 week, TL10
    1 month; below TL5 counts as TL5). Reuse refreshes the duration; no stacking.
  - `speedHeal`: -5 to all rolls for 24 hours, and natural recovery x2 on positive rates while
    active. Warn if already active (once per 24 hours; the GM can override).
  - `syntheFleshSpray`: natural recovery +1/day on a chosen location until it's fully healed.
  - `panSpectrumAntibiotic`: chat note only (cures rashes and infections).
  - Timed effects are Active Effects; verify the v13 duration API against the local v13.351 source.
    Long effects expire only when the GM advances world time. Stun/Shock and all-roll modifiers
    read these effects. Tests and a Foundry checklist as usual.
- [ ] Ammunition system, steps 2-4 (projectile weapons only; MZ+ ATM Ammunition; scale-neutral, built
      at mecha scale and converted where an effect lands; one patch each):
  2. Mixed loads + effect pipeline: a clip holds an ORDERED list of loads (e.g. 10 AP+Incendiary,
     then 20 HE) and fires in load order. Ammo type cost multiplier = product of its effects.
     Stages: on fire (Tracer +1 WA); on hit vs armor (A-P 1/2 SP, rounded down; Disruptor 1/2 SP vs
     energy shields, parked); on damage (Incendiary, Shock Added); replaces damage (Shock Only,
     Paintball, Foam, Tangler); area (Blast I-V). Stored, not automated: Kinetic (no knockback),
     Scatter Shot, Nuclear. This step ships Tracer and A-P.
  3. Incendiary and Shock. Shock (ATM): the weapon's original damage in KILLS is subtracted from
     the target's consciousness roll, NOT scaled. For a character: Stun/Shock roll with the Stun
     number reduced by the weapon's Kills. Blocked on personal-weapon Kill ratings (see the Parking
     lot weapon Hits/Kills design pass).
  4. Multi-Feed (ATM): several clips loaded at once; the attacker picks the feeding clip per attack
     with no Action. Without Multi-Feed, the loaded clip fires in load order.
- Out of scope for ammo: beam/energy weapons (charge) and missiles (own warhead types).

### 0.5 — Mecha sheet usability
**Done when:** I can stat a book NPC mech in under ~10 minutes.
- [x] Create `module/rules/table-rulings.js` and route existing rulings through it
- [ ] Redesign the mecha data model: separate inputs from derived values
- [ ] Split the sheet into a Construction view and a Play view
- [ ] Make derived values read-only and remove redundant input fields
- [ ] Use presets as the starting point (create a mech from a preset, then edit)
- [ ] Support non-humanoid servo layouts (generalized kind + side)
- [ ] Migrate existing mech actors

### 0.6 — Mecha combat loop
**Done when:** one full mecha skirmish has been played in Foundry.
- [~] Interlock attack roll (1d10 + MR + skill + WA vs. defense) — rolls exist; defense is still typed in by hand (no opposed-roll handshake)
- [x] Hit location, including the reroll-9 ruling and aimed-shot choice
- [x] Servo damage, with excess lost
- [x] Ammo and clips per ruling; reload as an Action
- [ ] Maneuver Pool use in combat
- [ ] Damage Coefficient (Alpha/Beta/Gamma): armor and shields ablate only on hits >= DC
- [ ] Beam and Reactive shields (no staged penetration; overload/reset)
- [ ] Streamline the shield parry flow (table finds it clunky)
- [ ] Non-weapon systems (sensors, subassemblies, movement) go out of action with a destroyed servo, except flight systems and maneuver verniers (RAW)
- [ ] Mecha projectile weapons use the same ammo/clip model (replaces the 0.3.13 clip counter);
      missile warhead types. Spare clips become clip items; reload = clip swap = 1 Action (ATM);
      depot rearm refills all clips.
- [ ] Close-combat called shots for mecha melee (same rule as human: default location free, other servos
      at the human penalty values).
- [ ] Fumbles on mecha rolls (same Interlock Unlimited tables; Combat results mapped to mecha: dropping a
      hand-held weapon, a weapon jam, self/ally hits).
- [ ] Helpless mecha (shut down, pilot unconscious or ejected): same rule as human helpless targets.
- [ ] Mecha versions of Knockdown / Grapple / Full Body maneuvers (tonnage WA penalties), Stomp, Ram,
      Drop, Dismember.
- [ ] Quick melee/EMW construction option and two attacks per Action in the Play view. Cost x2.0 per the Net Mekton Handbook summary; VERIFY against ATM's melee/EMW cost table before using it.

### 0.7 — Hardening
**Done when:** schema changes can't silently break worlds.
- [ ] Real migration script (versioned, not opportunistic)
- [ ] `node:test` coverage of the pure derive modules (`mecha-cost.js`, `mecha-construction.js`, etc.)
- [ ] README matches reality; repo description fixed

### 1.0 — Play a real session
- [ ] Run a session, then fix what broke

## Parking lot (post-1.0 or never)

- RAW toggles in settings for each table ruling
- Player mech creation and modification
- Knockback (under consideration)
- Weapon Linkage enforcement
- Transformation, stealth, and other cost multipliers (manual override exists)
- Verify the Powerplant Source cost against a worked book example
- Advanced psionic powers (MZ+ ATM Psionic Skills, pp.121-123; group, resisting stat, cost per level and the Lens flag are stored since 0.3.42):
  - Opposed resist roll: PSI + skill + extra Psi Points + 1D10 vs the target's group stat + PSI + Psi Points + 1D10.
  - Psi Point spending per level (activating at a lower level is allowed); points regained after 8 hours' rest.
  - Skill cap = PSI stat; psionic skills cost double IP.
  - ESPer Lens magnification (powers marked *).
  - Concentration: a COOL roll at Difficulty 10-25 when distracted.
- CP2020-only mechanics (BTM, cyberware/Humanity, netrunning)
- Localization
- Public release (manifest, compendium packs, docs)
  - Pinned releases: each `vX.Y.Z` tag gets a GitHub Release with a built `mekton-fusion.zip` (and its `system.json`) attached; that release's manifest `download` points at its own zip, and `manifest` points at `releases/latest/download/system.json`, so Foundry installs and updates by version instead of tracking the `main` branch. Needs `gh auth login` (or a GitHub Actions workflow that builds the zip on tag push).
- Shields at human scale
- Force screens (3D6 SP, 10 attacks/round); they're already hard vs Bruise (0.3.29)
- Shield needs an explicit hardness when implemented.
- Powered Armor extras (+4 BODY, +4H damage, -3 non-ablative)
- Custom hard Flight Jacket (built as plate)
- Chop's Stun effect in the Close Combat dialog (not automated; the card names it).
- Mecha-scale brawling (the table's Mecha column, + by servo size)
- Mook/NPC creation: new mook actors get a Hostile prototype token disposition (the friendly-fire guard reads token dispositions; Foundry's Token Config works but is clunky at the table).
- (0.6 Mecha combat loop) Head-mounted melee weapons for humanoid mecha, WA +0 (MZ core errata p.99; also simulates jaws).
- Paperdoll icon shows the active armor piece (currently the highest base SP).
- Creature natural armor as worn plate or mesh pieces (currently a flat location SP from the preset).
- Quadruped and hexapod creatures (non-humanoid body locations and hit charts).
- New characters show "Natural 10/10" on every location until armor is first dragged on; then every other location drops to 0 (the schema's initial `spMax` of 10 lingers until the armor recompute runs). New characters should start at 0 natural SP.
- Personal weapon Kill ratings, Hits, and attacking held weapons. Needed by Shock ammo. Human-scale weapons are built at Mekton scale in Kills (1K = 2.5 Hits, round down; dice from the K->D6 table), but catalog dice don't always map to a single K row (e.g. 3D6 sits between 6K = 2D6+3 and 7K = 3D6-1). Needs a rule for mapping.
- Shield parry (needs a DA; the MZ Personal Armor Table lists only SP 15).
- AP ammunition for firearms, as part of a separate personal ammo system (no AP-rounds toggle until then).
- Mook randomizer: stats and skills rolled within ranges per template.
- Mecha mooks: generator option to load a mecha preset onto each mook.
- Starter mook templates (generic Soldier, Criminal/Gang Member, Mechajock from MZ core professions), shipped as a macro.
- "Expert: Heavy Weapons" as a usable weapon attack skill for personal heavy weapons (grenade launchers, missile launchers); currently only a custom skill.
- Custom human-scale weapon builder. Design at Mekton scale and convert; BV from rate of fire (BV1
  semi-auto, BV2 300rpm, BV3 450, BV4 600, BV5 750, BV6 1000, BV7 3000, BV8 6000 cyclic). The source
  book stays out of the repo.
- Double-barrel shotgun: two adjacent targets with one roll (MZ core p.96, Shotguns).
- Grenades and thrown blasts: a miss scatters, the target can be a grid square/hex instead of a token, and the blast radius hits every token in it (currently needs exactly one targeted token as the point of impact).
- Remove or load styles/partials/ (currently unused; only mekton-fusion.css is loaded).
- When moving to Foundry v14, re-check the catalog icons. The original 0.3.2 paths (modern vests, tech helmets, suits) may exist in v14 and suit modern gear better than v13's fantasy art.
