// Offline cache for the installed app (console-anywhere): everything the game loads is kept after the first
// visit, so it starts without internet.  Same-origin files: cache first, then refreshed in the background.
const CACHE = 'dogfight-plus-v96';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'js/three.min.js', 'js/game.js',
  'js/util.js', 'js/specs.js', 'js/terrain.js', 'js/sim.js', 'js/ai.js', 'js/render.js', 'js/atmo.js', 'js/vclouds.js', 'js/jetpaint.js', 'js/post.js', 'js/glb.js', 'js/hud.js', 'js/mfd.js',
  'js/tutorial.js', 'js/audio.js', 'js/flight.js', 'js/weapons.js', 'js/career.js', 'js/voice.js', 'js/touch.js', 'js/hangar.js',
  'js/shopui.js', 'js/music.js', 'js/keys.js', 'js/race.js', 'js/tube.js', 'js/net.js', 'js/session.js', 'js/fx.js', 'js/citypack.js', 'js/houses.js', 'js/cityfx.js', 'js/stunts.js', 'js/roomstrike.js', 'js/coopwar.js', 'js/squad.js', 'js/airrace.js', 'js/duelintro.js', 'js/wreck.js', 'js/damage.js', 'js/damagefx.js', 'js/replay.js', 'js/ground.js', 'js/groundmodels.js', 'js/sites.js', 'js/bombers.js', 'js/bombers2.js', 'js/heavy.js', 'js/flightdeck.js', 'js/special.js', 'js/swarm.js', 'js/hunt.js', 'js/single.js', 'js/guard.js', 'js/front.js', 'js/tanker.js', 'js/hungary.js', 'js/scud.js', 'js/newspaper.js', 'js/landmarks.js', 'js/city.js', 'js/duel.js', 'js/landmarks2.js', 'js/ops.js', 'js/para.js', 'js/helo.js', 'js/strikeai.js', 'js/raid.js', 'js/warboard.js', 'js/warmap.js', 'js/warui.js', 'js/warmissions.js', 'js/miniatures.js', 'js/strike.js', 'js/spot.js', 'js/research.js', 'js/weather.js', 'js/paint.js', 'js/painterui.js', 'js/challenges.js', 'js/showcase.js', 'js/cinema.js', 'js/story.js', 'js/radio.js', 'js/peerjs.min.js',
  'js/timewarp.js', 'js/exam.js', 'js/aces.js', 'js/arcade.js', 'js/careermode.js', 'js/school.js', 'js/sortie.js', 'js/mission.js', 'js/autopilot.js',
  'assets/war/countries.json', 'assets/war/height.png', 'assets/f16.json', 'assets/terrain.json', 'assets/livery_viper.jpg', 'assets/livery_aggressor.jpg', 'assets/terrain_color.jpg',
  'assets/cockpit.png', 'assets/f16.glb', 'assets/fa18.glb', 'assets/f22.glb', 'assets/f15.glb', 'assets/aim9m.glb', 'assets/aim120c.glb'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // the game's code and pages: the network first (a fix reaches you at once), the cache when offline;
  // everything else (models, textures): the cache first, refreshed in the background
  const code = e.request.mode === 'navigate' || /\.(js|html)$/.test(url.pathname) || url.pathname.endsWith('/');
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return code ? net.then((r) => r || hit) : hit || net;
  }));
});
