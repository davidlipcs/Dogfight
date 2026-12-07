# Roblox project state

## Concept
Dogfight Plus: a jet combat game (16 real jets, an island with air bases, waves / duels / races / career). The browser game (`web/`)
is the original; the Roblox version (`roblox/`, Rojo layout) is a port with the same flight model and weapons (`roblox/src/shared/sim`
mirrors `web/js`, checked by the parity tests in `roblox/tests`). Core loop: take off → fight (missiles, gun, countermeasures) → land / earn.

## Differentiator
Simulation-grade flight model (fly-by-wire, thrust vectoring, real aircraft data) with a mouse-aim instructor, Blender-built jets that
match their blueprints, Hungarian UI.

## Decisions
- 2026-12-07 — The player's F-22 is the best air-to-air jet: 10 G with 18 G/s onset, lower induced drag, stronger thrust vectoring;
  APG-77 locks in 0.12 s with a 45° T-key cone, narrow notch, long track memory, chaff resistance; enemy missiles turn 35% less hard
  after it, a hard break in the last 2 s defeats them with 70% chance; 48 flares / 48 chaff. — the user asked for it. The enemy F-22
  (BANDITS.f22) keeps the old values. New spec fields: gOnset, gLocG, irAssistFov, irAssistCone, dodge, breakDefeat, notchScale,
  radar.quickCone, radar.eccm (web/js/specs.js → SpecData.luau via tools/gen_specs_lua.mjs).

## Task board
| id | owner skill | status | files owned | acceptance check |
|---|---|---|---|---|
| f22-buff | roblox-luau-scripting | done | sim/Flight, sim/Sim, sim/Weapons, game/Hud, game/Tutorial, SpecData | parity tests (util, flight, sim, race) OK; test_client 10/10 |

## Open playtest requests for the user
- In Studio, fly the F-22: does it turn noticeably harder than before, does T lock almost at once, does a hard turn shake off missiles?
- In a room with other players: is the F-22 too strong against human players?

## Known risks / unverified claims
- Not run in real Roblox Studio (only headless under Lua with a mock API); stylua / selene / luau-analyze are not installed here.
