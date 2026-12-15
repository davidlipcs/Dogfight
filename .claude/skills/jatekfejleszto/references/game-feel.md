# Game feel, feedback, audio and onboarding

Modern games feel good because every action answers within one frame, the camera sells speed and weight,
and a beginner is having fun within 30 seconds. Graphics alone do not get there.

## Contents
1. Camera
2. Feedback for actions
3. Audio
4. Controls and assists
5. Onboarding for people who do not like the genre
6. HUD and UI polish
7. Pacing a long campaign (the boring middle)

## 1. Camera
- **Spring follow, not rigid**: critically damped spring on position (ω≈8-12) and a slower one on look
  target; never let the spring lag so much the player loses the target. Frame-rate independent:
  `k = 1 - exp(-dt * w)`; `cur += (target - cur) * k`.
- **Speed sells through FOV**: widen 3-6° with speed / boost, ease back over ~0.5 s. Keep it subtle;
  large FOV kicks cause nausea.
- **Shake is layered noise, not random jitter**: sum 2-3 sines at unrelated frequencies (or simplex noise),
  amplitude from sources (gun firing 0.05-0.1°, high G, nearby blast decaying over ~0.6 s). Rotate the camera,
  do not move it through geometry. Offer a setting to reduce shake.
- **G and acceleration**: the head (cockpit camera) dips 2-5 cm under positive G and lags in rolls; a slow
  edge darkening above ~7 G sustained. No full-screen colour (user rule).
- **Look-at helpers**: padlock / target camera, kill camera that holds 1-2 s on the kill then returns.

## 2. Feedback for actions
Every input gets an answer on three channels: visual, audio, haptic.
- Shooting: muzzle flash (local), tracers, brass/casing or smoke puff, recoil shake, sound per shot with
  slight pitch variation, controller rumble.
- Hitting: sparks + debris at the hit point, a short metallic sound, a hit marker / score pop on the HUD.
  Avoid hit-stop (freezing time) in action-sim games; it reads as lag.
- Killing: big banner text with streak count, the wreck breaking into large pieces, a voice line, a
  slower-burning smoke trail falling. The pilot/character escaping softens the violence for casual players.
- Damage taken: directional indicator, a gentle edge vignette that fades, alarm sound, rumble. Never a
  full-screen red flash (user rule: no full-screen flash).

## 3. Audio
- WebAudio graph: per-source gain → panner (HRTF or equal-power) → bus (sfx / music / voice) → master
  compressor. Unlock the AudioContext on the first click.
- Engine: 2-3 looped layers crossfaded by throttle/RPM; pitch follows speed; afterburner/boost layer.
- Distance: explosions use inverse-distance falloff plus a low-pass filter far away; delay by distance/343 m/s
  for very far blasts (only when it does not confuse feedback).
- Doppler for fly-bys (pitch from closing speed, smoothed).
- Music ducks under voice and big events; a menu loop and an action loop.

## 4. Controls and assists
- Support mouse+keyboard, gamepad (Gamepad API, standard mapping, dead zones 0.1-0.15, response curves),
  and touch (virtual stick + big buttons, auto-detected, switchable).
- Assists on by default in casual modes: aim assist / auto lock, ground avoidance, auto throttle, auto weapon
  choice, infinite fuel/ammo, fast respawn. Hardcore players turn them off in settings.
- Remappable keys saved in localStorage; settings apply live.

## 5. Onboarding for people who do not like the genre
(From the "my friends should love it" request in Dogfight.)
- Start screen: one huge "play now" button and one "play with friends" button; everything else secondary.
- First enemy or goal within 5 seconds; first success within 30 seconds.
- Four-button summary on screen at start (move, shoot, special, help), not a manual.
- Friends mode: room code + invite link, one click to start together; peer-to-peer (PeerJS/WebRTC) if
  there is no server.
- Big, readable kill/score messages, streaks, short rounds, instant restart.

## 6. HUD and UI polish
- Crisp vector HUD (canvas 2D or SVG) at device pixel ratio; consistent colour language (friend/foe/warning).
- UI motion: 150-250 ms ease-out transitions, hover/press states, sound on click.
- Readable on phones: min 14 px text, touch targets ≥ 44 px, safe-area insets.
- Localise all text (this user: Hungarian UI).

## 7. Pacing a long campaign (the boring middle)
(From "a karrier felénél unalmas" in Dogfight: the fix that was asked for and built.)
- **Make empty legs short, not gone**: time compression (x2/x4) that drops to x1 by itself on any contact, missile,
  lock, low height or gear down, and says why; a transit autopilot to the fight and home to the final-approach gate.
- **Rituals once**: a long ceremony (kit, walk, checklist, handwritten log) is great the first time; after it, offer
  a shortcut ("straight to the runway", a generated log the player can edit). Never remove the full path.
- **Every exam is scored live**: points pop on the HUD the moment a manoeuvre is flown (take-off speed and centre
  line, each ring by distance to its centre, touchdown sink/zone/centre line/speed, radio reply time); a grade sheet
  with the school grade, a record and a retake for a better grade.
- **Something always goes wrong, differently**: one incident per check ride, never the same twice in a row (bird
  strike, engine fire, stuck gear, go-around with a real aircraft on the runway, wave-off). Each one is an action to
  take (MAYDAY, throttle idle, pull G), scored by how fast.
- **Hand the player the controls in "watch" segments** (the instructor's "you have control"), with marks to fly to,
  a scored height band, and the instructor taking it back when it gets dangerous (grace period; mouse-aim banks hard).
- **Stories that escalate**: headlines between stages, bolder intruders, the war breaking out during a live sortie,
  a named rival who comes back (and a squadron mate to race for kills).
- **Free play hooks**: named kills (first blood, revenge, saved a friend, long shot, close call), named aces with a
  bounty and a nemesis, a wave that announces itself and is different (bombers, stealth, ambush, escort, night), XP
  and levels, an end-of-match summary with the best moment and a filling XP bar.
- Test these flows headless by flying them with the game's own pilots (InstructorPilot, AIPilot with
  `invulnerable`) and a patched `game.warp.check` to run many physics steps per frame.
