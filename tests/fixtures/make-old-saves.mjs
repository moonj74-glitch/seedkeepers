// Generates the synthetic pre-policy fixture with an OLD commit's own code (run from outside the repo):
//   git archive a218333 | tar -x -C /tmp/old && node tests/fixtures/make-old-saves.mjs /tmp/old out.json
// No real player data: scripted games from fixed seeds; the PIN is 2468.
import { webcrypto } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const root = process.argv[2], out = process.argv[3];
const imp = p => import(`${root}/${p}`);
const { FakeStorage } = await imp('tests/fakes.js');
const { Game } = await imp('tests/helpers.js');
const { playFullGame } = await imp('tests/bot.js');
const { createProfile, writeCurrent, writeSession, slotKey } = await imp('site/js/save/storage.js');
const { encodeSave } = await imp('site/js/save/savecode.js');
const { createPinSecurity } = await imp('site/js/save/pin.js');

const IDS = { tutorial: '0123456789abcdef0123456789abcdef', full: 'fedcba9876543210fedcba9876543210', pin: '00112233445566778899aabbccddeeff' };
const NOW = 1761500000000;
const storage = new FakeStorage();
const codes = {};

function profile(id, older, newer) {
  const c = createProfile(storage, older, { id, now: NOW });
  if (c.status !== 'verified') throw new Error('create ' + JSON.stringify(c));
  const w = writeCurrent(storage, id, newer, { now: NOW + 60000, expectedLocalRevision: c.localRevision });
  if (w.status !== 'verified' || !w.rotated) throw new Error('write ' + JSON.stringify(w));
  if (!writeSession(storage, id, w.text).ok) throw new Error('session');
}

// 1. Guided tutorial finished, custom settings; the previous copy is one action earlier.
const tut = Game.tutorialDone(4242);
const tutBefore = structuredClone(tut.s);
tut.act('takeStarter', { crop: 1, line: 'recessive' });
tut.s.profile.settings = { music: 30, effects: 55, text: 150, reducedMotion: true, colorblind: true, readAloud: false, gardenView: 'list' };
tut.s.profile.labelPreset = 7; tut.s.profile.iconPreset = 3;
profile(IDS.tutorial, tutBefore, tut.s);
codes.tutorial = encodeSave(tut.s);

// 2. Whole game played by the scripted player; previous copy is a mid-game snapshot.
let mid = null, n = 0;
const bot = playFullGame(777, s => { if (++n === 400) mid = structuredClone(s); });
const full = bot.s ?? bot;
profile(IDS.full, mid, full);
codes.full = encodeSave(full);
codes.mid = encodeSave(mid);

// 3. PIN-protected profile (the PIN lived only inside the save in pre-policy builds).
const pg = Game.tutorialDone(99);
pg.s.security = await createPinSecurity('2468', webcrypto);
const pinBefore = structuredClone(pg.s);
pg.act('takeStarter', { crop: 1, line: 'dominant' });
profile(IDS.pin, pinBefore, pg.s);
codes.pin = encodeSave(pg.s);

const keys = Object.fromEntries([...storage.map.entries()].sort());
writeFileSync(out, JSON.stringify({ generatedBy: root.split('/').pop(), ids: IDS, codes, storage: keys }, null, 1));
console.log(Object.keys(keys).length, 'keys;', Object.entries(codes).map(([k, v]) => `${k}=${v.length}`).join(' '));
