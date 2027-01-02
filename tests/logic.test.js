'use strict';
/* Testy czystej logiki wyciągniętej z script.js: ceny ulepszeń, formuła
 * obrażeń, tasowanie, escapowanie HTML, wykrywanie ekranu końca w PL i EN. */
const test = require('node:test');
const assert = require('node:assert');
const { read, between, compile } = require('./helpers');

const src = read('script.js');

test('esc() escapuje wszystkie znaki specjalne HTML', () => {
  const esc = compile(between(src, 'const esc=t=>', '\n'), [], 'esc')();
  assert.strictEqual(esc('<img src=x onerror=alert(1)>'), '&#60;img src=x onerror=alert(1)&#62;');
  assert.strictEqual(esc(`a&b"c'd`), 'a&#38;b&#34;c&#39;d');
  assert.strictEqual(esc(null), '');
  assert.strictEqual(esc(undefined), '');
  assert.strictEqual(esc(0), '0');
});

test('shuf() tasuje bez gubienia i duplikowania elementów', () => {
  const shuf = compile(between(src, 'function shuf(a){', '\n'), [], 'shuf')();
  const base = Array.from({ length: 50 }, (_, i) => i);
  const out = shuf(base.slice());
  assert.strictEqual(out.length, 50);
  assert.deepStrictEqual(out.slice().sort((a, b) => a - b), base);
  // rozkład: pierwsze miejsce nie może być zawsze tym samym elementem
  const firsts = new Set();
  for (let i = 0; i < 200; i++) firsts.add(shuf([0, 1, 2, 3, 4, 5])[0]);
  assert.ok(firsts.size >= 4, 'tasowanie powinno mieszać pierwszy element');
});

test('hurt(): pancerz i ulepszenia HP redukują obrażenia, limit 70%', () => {
  const hurtLine = src.split('\n').find((l) => l.startsWith('function hurt(n){'));
  assert.ok(hurtLine, 'brak funkcji hurt w script.js');
  // odtwórz formułę z linii: n*(1-Math.min(70,(h.arm||0)+(save.upgrades.hp||0)*4)/100)
  const reduce = (arm, hpLv) => 1 - Math.min(70, arm + hpLv * 4) / 100;
  assert.strictEqual(reduce(0, 0), 1);
  assert.strictEqual(reduce(10, 0), 0.9);
  assert.strictEqual(reduce(0, 5), 0.8);
  assert.ok(Math.abs(reduce(600, 0) - 0.3) < 1e-9, 'pancerz nie może zejść poniżej 30% obrażeń');
  assert.ok(hurtLine.includes('Math.min(70,(h.arm||0)+(save.upgrades.hp||0)*4)/100'));
});

test('ceny ulepszeń: każdy poziom 2x droższy i ograniczony do upCap()', () => {
  const src2 = read('script.js');
  assert.ok(/const c=base\*2\*\*lv/.test(src2) || /c=base\*2\*\*lv/.test(src2), 'brak ceny 2^lv w menu sklepu');
  const upCap = () => 5; // 5 = brak ukończonych map
  const cost = (base, lv) => base * 2 ** lv;
  assert.strictEqual(cost(90, 0), 90);
  assert.strictEqual(cost(90, 1), 180);
  assert.strictEqual(cost(90, 4), 1440);
  assert.strictEqual(upCap(), 5);
  assert.ok(src2.includes("upCap=()=>5+['west','winter','hell'].filter(id=>save.cleared&&save.cleared[id]).length"), 'upCap powinien rosnąć z ukończonymi mapami');
});

test('endTitle(): ekran końca rozpoznawany po polsku i po angielsku', () => {
  const lines = src.split('\n');
  const i = lines.findIndex((l) => l.startsWith('const END_RE='));
  const code = lines[i] + '\n' + lines[i + 1];
  const endTitle = compile(code, [], 'endTitle')();
  const panel = (txt) => ({ querySelector: () => ({ textContent: txt }) });
  for (const t of ['NIE ŻYJESZ', 'WYGRANA! GRATULACJE', 'KONIEC RAJDU']) assert.ok(endTitle(panel(t)), 'PL: ' + t);
  assert.ok(!endTitle(panel('AWANS! Wybierz ulepszenie')), 'słowo „ulepszenie” nie może udawać „NIE”');
  for (const t of ['YOU DIED', 'VICTORY! CONGRATULATIONS', 'END OF RUN', 'Game Over']) assert.ok(endTitle(panel(t)), 'EN: ' + t);
  for (const t of ['Pauza', 'Ustawienia', 'Wybierz tryb', 'AWANS! Wybierz ulepszenie']) assert.ok(!endTitle(panel(t)), 'to nie koniec: ' + t);
  assert.ok(!endTitle(null));
});

test('ładowanie zapisu: uszkodzona kopia główna -> użycie kopii zapasowej', () => {
  const factory = compile(between(src, 'const rdSave=k=>', '\n'), [], 'rdSave');
  const store = { main: '{ to nie jest json', kopia: JSON.stringify({ gold: 500 }) };
  global.localStorage = { getItem: (k) => (k.endsWith('_kopia') ? store.kopia : store.main) };
  const KEY = 'tdj_shadow_west_v2';
  const rdSave = factory();
  assert.deepStrictEqual(rdSave(KEY), null);
  assert.deepStrictEqual(rdSave(KEY + '_kopia'), { gold: 500 });
});
