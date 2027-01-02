/* Wspólne narzędzia testów (czysty Node, bez zależności).
 * Wyciągamy wybrane fragmenty script.js, żeby dało się je sprawdzić bez
 * przeglądarki: walidacja zapisu, ceny ulepszeń, formuła obrażeń, tasowanie. */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(ROOT, name), 'utf8');

/** Wyciąga z pliku blok tekstu od `start` do `end` (oba włącznie). */
function between(src, start, end) {
  const i = src.indexOf(start);
  if (i < 0) throw new Error('nie znaleziono: ' + start.slice(0, 60));
  const j = src.indexOf(end, i);
  if (j < 0) throw new Error('nie znaleziono końca: ' + end.slice(0, 60));
  return src.slice(i, j + end.length);
}

/** Skompilowuje wycięty fragment w funkcję (new Function zwraca gotowy kod). */
function compile(code, names, exportExpr) {
  const fn = new Function(names.join(','), code + '\n;return (' + exportExpr + ');');
  return fn;
}

module.exports = { ROOT, read, between, compile };
