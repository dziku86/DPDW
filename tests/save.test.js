'use strict';
/* Testy walidacji zapisu (script.js: sanitizeSave) — zły typ w LocalStorage
 * nie może wywalić menu ani zepsuć arytmetyki złota/ulepszeń. */
const test = require('node:test');
const assert = require('node:assert');
const { read, between, compile } = require('./helpers');

const src = read('script.js');
const block = between(src, 'const SAVE_V=1;', 'const DPDW_SAVE=') + between(src, 'function sanitizeSave(o){', '\n}\n');
const sanitize = compile(
  block,
  [],
  'sanitizeSave'
)();

test('pusty / uszkodzony zapis daje domyślny obiekt', () => {
  for (const bad of [null, undefined, 42, 'x', [], true]) {
    const s = sanitize(bad);
    assert.strictEqual(s.gold, 0);
    assert.deepStrictEqual(s.unlockedHeroes, ['jason']);
    assert.deepStrictEqual(s.unlockedMaps, ['canyon']);
    assert.strictEqual(s.selectedHero, 'jason');
    assert.deepStrictEqual(s.scores, []);
    assert.deepStrictEqual(s.upgrades, {});
  }
});

test('złe typy pól są naprawiane, nie rzucają wyjątku', () => {
  const s = sanitize({
    gold: '999999',
    total: NaN,
    unlockedHeroes: 'viper',
    unlockedMaps: { a: 1 },
    selectedHero: 7,
    selectedMap: null,
    upgrades: { hp: '5', dmg: -3, spd: 999, 'zły klucz!': 2 },
    scores: { length: 1 },
    mecze: [{ name: 5, kills: '10', hero: null }],
    seen: 'rev',
    cfg: [],
    ach: 'x',
    mile: ['3', 15, 99],
    name: 42,
    lang: 'de',
    pend: { g: '10', k: '2' },
  });
  assert.strictEqual(s.gold, 0, 'string nie może udawać liczby');
  assert.strictEqual(s.total, 0);
  assert.deepStrictEqual(s.unlockedHeroes, ['jason']);
  assert.deepStrictEqual(s.unlockedMaps, ['canyon']);
  assert.strictEqual(s.selectedHero, 'jason');
  assert.strictEqual(s.selectedMap, 'canyon');
  assert.deepStrictEqual(s.upgrades, { hp: 0, dmg: 0, spd: 20 }); // tekst i liczba ujemna nie przechodzą
  assert.deepStrictEqual(s.scores, []);
  assert.strictEqual(s.mecze.length, 1);
  assert.strictEqual(s.mecze[0].kills, 0); // tekst nie udaje liczby
  assert.strictEqual(s.mecze[0].name, '');
  assert.deepStrictEqual(s.seen, []);
  assert.deepStrictEqual(s.cfg, {}); // nieznane/typowo złe ustawienia odpadają
  assert.deepStrictEqual(s.ach, {});
  assert.deepStrictEqual(s.mile, [0, 15, 60]);
  assert.strictEqual(s.name, '');
  assert.strictEqual(s.lang, undefined, 'brak języka = automatyczny wybór z navigator.language');
  assert.deepStrictEqual(s.pend, { g: 0, k: 0 }); // tekst nie udaje liczby
});

test('poprawny zapis przechodzi bez zmian (poza wersją)', () => {
  const in_ = {
    gold: 1234,
    total: 77,
    unlockedHeroes: ['jason', 'viper'],
    unlockedMaps: ['canyon', 'ghost'],
    selectedHero: 'viper',
    selectedMap: 'ghost',
    upgrades: { dmg: 3 },
    scores: [{ hero: 'Viper', map: 'Miasto Duchów', name: 'Ala', kills: 120, timeStr: '12:34', pts: 300, lv: 20, combo: 5, time: 754, weapon: 'Rewolwer', when: 1234567890 }],
    name: 'Ala',
    lang: 'en',
  };
  const s = sanitize(in_);
  assert.strictEqual(s.gold, 1234);
  assert.deepStrictEqual(s.unlockedHeroes, ['jason', 'viper']);
  assert.strictEqual(s.selectedHero, 'viper');
  assert.strictEqual(s.selectedMap, 'ghost');
  assert.deepStrictEqual(s.upgrades, { dmg: 3 });
  assert.strictEqual(s.scores[0].name, 'Ala');
  assert.strictEqual(s.scores[0].kills, 120);
  assert.strictEqual(s.name, 'Ala');
  assert.strictEqual(s.lang, 'en');
  assert.strictEqual(s.v, 1);
});

test('imię gracza jest przycinane do 12 znaków i nie zawiera znaczników', () => {
  const s = sanitize({ name: '<img src=x onerror=alert(1)>' });
  assert.ok(s.name.length <= 12);
  assert.strictEqual(s.name, '<img src=x o');
});

test('liczba wyników jest ograniczana', () => {
  const many = Array.from({ length: 200 }, (_, i) => ({ kills: i }));
  assert.strictEqual(sanitize({ scores: many }).scores.length, 50);
});

test('selectedHero musi być odblokowany', () => {
  const s = sanitize({ unlockedHeroes: ['jason'], selectedHero: 'viper' });
  assert.strictEqual(s.selectedHero, 'jason');
});

test('ustawienia (cfg) są walidowane: złe typy i zakresy odpadają', () => {
  const s = sanitize({ cfg: { vol: 99, sens: 'x', stick: 10, hud: 2, blood: -1, mute: 'yes', low: true, crt: 0 } });
  assert.strictEqual(s.cfg.vol, 1);
  assert.strictEqual(s.cfg.hud, 1.4);
  assert.strictEqual(s.cfg.stick, 64);
  assert.strictEqual(s.cfg.blood, 0);
  assert.strictEqual(s.cfg.sens, undefined);
  assert.strictEqual(s.cfg.mute, false, "tylko true jest włączone");
  assert.strictEqual(s.cfg.low, true);
  assert.strictEqual(s.cfg.crt, false);
});
