// Named aces - the enemy's best pilots: a name and a call sign, a paint scheme of their own, a tougher jet, the
// sharpest pilot, and a voice on the radio.  Free play sends one now and then and on every fifth wave, with a bounty
// on his head; if he shoots you down he becomes your nemesis (revenge pays extra).  The career has one rival, the
// "Fekete Kobra", who first shows up as a cheeky intruder in peacetime and comes back again and again in the war.
import { paintSkin } from './paint.js';

// paint: base colour, pattern (paint.js PAINT_PATTERNS) and its colours
export const ACES = [
  { id: 'baron', name: 'Vörös Báró', en: 'Red Baron', hello: 'This is Red Baron. Your luck ends today, fighter.', paint: { emblem: 'crown', dc: 0xf0e2b8, base: 0x7a1712, pattern: 'stripes', pc: 0x161616, pc2: 0xd8c9a0 } },
  { id: 'wolf', name: 'Szürke Farkas', en: 'Grey Wolf', hello: 'Grey Wolf hunting. I can smell you, little bird.', paint: { emblem: 'wolf', dc: 0xe8ecef, base: 0x50565c, pattern: 'splinter', pc: 0x2a2d31, pc2: 0x777e86, pc3: 0x3a3f44 } },
  { id: 'tiger', name: 'Jégtigris', en: 'Ice Tiger', hello: 'Ice Tiger on station. Come and dance with me.', paint: { emblem: 'tiger', dc: 0x20262c, base: 0xc3ccd3, pattern: 'tiger', pc: 0x1c2228 } },
  { id: 'ghost', name: 'Kísértet', en: 'Ghost', hello: 'You will never see me coming.', paint: { emblem: 'ghost', dc: 0xaebac4, base: 0x262b30, pattern: 'digital', pc: 0x15181b, pc2: 0x343a40, pc3: 0x1d2125 } },
  { id: 'dragon', name: 'Vörös Sárkány', en: 'Red Dragon', hello: 'The dragon is awake. Run while you can.', paint: { emblem: 'dragon', dc: 0xf6c544, base: 0x9c1d17, pattern: 'flame', pc: 0xf2b630 } },
  { id: 'hammer', name: 'Pöröly', en: 'Hammer', hello: 'Hammer inbound. Nobody leaves this fight.', paint: { emblem: 'hammer', dc: 0xe9c63f, base: 0x5b6340, pattern: 'camo', pc: 0x2f3a24, pc2: 0x6b5a40, pc3: 0x2a2e22 } },
];
export const RIVAL = { id: 'cobra', name: 'Fekete Kobra', en: 'Black Cobra', pilot: 'Volkov őrnagy', hello: 'Black Cobra here. We meet again, fighter.',
  paint: { emblem: 'cobra', dc: 0xe23a28, base: 0x17191b, pattern: 'flame', pc: 0xb3231a }, portrait: { nation: 'ru', portrait: 1 }, acc: 'Fekete Kobrát', award: 'Kobra-vadász', from: 'orosz', jets: ['su35', 'su57'] };
// ... and the one over the Pacific
export const RIVAL_CN = { id: 'jade', name: 'Jáde Tigris', en: 'Jade Tiger', pilot: 'Lin ezredes', hello: 'Jade Tiger is listening. Show me what the famous Americans can do.',
  paint: { emblem: 'tiger', dc: 0xe9d28a, base: 0x2a5347, pattern: 'tiger', pc: 0x0e1714 }, portrait: { nation: 'cn', portrait: 2 }, acc: 'Jáde Tigrist', award: 'Tigrisvadász', from: 'kínai', jets: ['j20', 'j20'] };
// what a beaten ace leaves you: his paint for your own jets (painterui.js; earned in duel.js)
export const ACE_PAINTS = [...ACES, RIVAL, RIVAL_CN].map((a) => [`ace:${a.id}`, a.name, { under: -1, pc2: a.paint.pc, pc3: a.paint.pc2 || a.paint.pc, finish: 'satin', ...a.paint }]);
export const RIVALS = { ru: RIVAL, cn: RIVAL_CN };

// what an ace says on the radio (English, like everything on the radio)
export const TAUNT = {
  win: ['Too easy.', 'Another one for my collection.', 'Stay on the ground next time, fighter.', 'Is that the best they have?'],
  down: ['Ejecting! This is not over!', 'Lucky shot... I will be back.', 'You got me. Remember my name.'],
  back: ['Remember me? I remember you.', 'Round two, fighter.', 'I have been waiting for you.'],
};
export const pickLine = (list) => list[Math.floor(Math.random() * list.length)];

// make a freshly built enemy jet an ace: name, paint, toughness (damage is divided by it, sim.js), more flares
export function makeAce(ac, ace, { toughness = 1.6 } = {}) {
  ac.ace = ace;
  ac.name = `★ ${ace.name} (${ac.spec.short})`;
  ac.toughness = toughness;
  ac.flares = Math.round(ac.flares * 1.5); ac.chaff = Math.round(ac.chaff * 1.5);
  try { ac.skin = paintSkin({ on: true, finish: 'satin', wear: 1, under: -1, ...ace.paint }); } catch (e) { /* the factory paint, then */ }
  return ac;
}
// is this jet an ace (on a co-op guest the ghosts carry only the name)
export const isAce = (ac) => !!(ac && (ac.ace || (typeof ac.name === 'string' && ac.name.startsWith('★'))));
