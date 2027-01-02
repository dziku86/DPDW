/* DPDW — Canvas2D measurement layer (loaded BEFORE script.js).
 *
 * Purely observational: it wraps a few CanvasRenderingContext2D methods with
 * counters so real per-frame cost can be measured on the Android WebView.
 * It does not change what gets drawn.
 *
 * Enable the on-screen HUD with ?perf=1 in the URL, or set
 * window.DPDW_OPT.hud = true in the console. Numbers live in window.DPDW_PERF.
 *
 * Note: a gradient-object cache was tried and removed. Canvas addColorStop()
 * appends stops, so reusing a gradient object accumulates duplicate stops.
 */
/* ---- cached radial glows ---------------------------------------------
 * Fixed-geometry radial gradients are rendered once into a small offscreen
 * sprite and then drawImage()'d, instead of creating a gradient and filling
 * a rect every frame. Callers must include any varying colour/alpha in `key`
 * (quantised by the caller), so each key maps to one sprite.
 * stopsFn is only called when the sprite is first built.
 */
window.DPDW_GLOW = (function () {
  var cache = Object.create(null);
  function build(key, r0, r1, stopsFn) {
    var size = Math.ceil(r1 * 2) + 2, h = size / 2;
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(h, h, r0, h, h, r1);
    var stops = stopsFn();
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return (cache[key] = { c: c, h: h });
  }
  return {
    draw: function (ctx, key, x, y, r0, r1, stopsFn) {
      var e = cache[key] || build(key, r0, r1, stopsFn);
      ctx.drawImage(e.c, x - e.h, y - e.h);
    }
  };
})();

/* ---- filtered-image cache (replaces per-frame ctx.filter) ------------
 * ctx.filter is costly when applied to a drawImage every frame. DPDW_TINT.get
 * returns a canvas holding the image with the CSS filter applied once.
 * Only static, loaded images are cached; anything else is returned as-is.
 */
window.DPDW_TINT = (function () {
  var cache = new WeakMap();
  return {
    get: function (im, filter) {
      var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
      if (!w || !h || (im.complete === false)) return im;
      var byFilter = cache.get(im);
      if (!byFilter) { byFilter = Object.create(null); cache.set(im, byFilter); }
      var hit = byFilter[filter];
      if (hit) return hit;
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      var g = c.getContext('2d');
      g.filter = filter;
      g.drawImage(im, 0, 0, w, h);
      g.filter = 'none';
      return (byFilter[filter] = c);
    }
  };
})();

/* ---- view rectangle for draw culling -----------------------------------
 * script.js updates x/y/hw/hh once per frame from the player/camera.
 * ok(x,y,pad) is true when a point (with a pad for its sprite size) is
 * on-screen. While `on` is false (before the game runs), everything passes.
 */
window.DPDW_VIEW = {
  on: false, x: 0, y: 0, hw: 0, hh: 0,
  ok: function (x, y, pad) {
    if (!this.on) return true;
    return Math.abs(x - this.x) < this.hw + pad && Math.abs(y - this.y) < this.hh + pad;
  }
};

/* ---- canvas creation counter (HUD: canv/s) ---------------------------- */
(function () {
  if (typeof document === 'undefined' || !document.createElement) return;
  var orig = document.createElement.bind(document);
  var n = 0;
  document.createElement = function (tag) {
    if (String(tag).toLowerCase() === 'canvas') n++;
    return orig.apply(null, arguments);
  };
  window.DPDW_CANVAS_COUNT = function () { var v = n; n = 0; return v; };
})();

/* ---- cached shadow glow for a static image (replaces per-frame shadowBlur)
 * Renders image + shadow once into a sprite, then drawImage()s it. The blur
 * is converted from backing pixels to sprite pixels using the current
 * transform scale, so the glow keeps the size it had with shadowBlur.
 */
window.DPDW_GLOWPIC = (function () {
  var cache = Object.create(null);
  return {
    draw: function (ctx, im, key, x, y, h, color, blur) {
      if (!im || !im.width) return false;
      var w = im.width * h / im.height;
      var t = ctx.getTransform ? ctx.getTransform() : { a: 1 };
      var k = Math.abs(t.a) || 1;
      var blurS = blur / k;
      var ck = key + '|' + h + '|' + color + '|' + Math.round(blurS * 10) + '|' + Math.round(k * 100);
      var e = cache[ck];
      if (!e) {
        var pad = Math.ceil(blurS * 3) + 2;
        var c = document.createElement('canvas');
        c.width = Math.ceil(w + pad * 2);
        c.height = Math.ceil(h + pad * 2);
        var g = c.getContext('2d');
        g.shadowColor = color;
        g.shadowBlur = blurS;
        g.drawImage(im, pad, pad, w, h);
        e = cache[ck] = { c: c, pad: pad };
      }
      ctx.drawImage(e.c, x - w / 2 - e.pad, y - h / 2 - e.pad);
      return true;
    }
  };
})();

/* ---- in-place compaction (replaces per-frame filter() on particle arrays) --
 * Keeps elements for which pred(v) is true, in their original order, by
 * rewriting the same array. pred is called once per element, in order, like
 * Array#filter. Avoids allocating a new array every frame (less GC on Android).
 */
window.DPDW_COMPACT = function (arr, pred) {
  var w = 0;
  for (var r = 0; r < arr.length; r++) {
    var v = arr[r];
    if (pred(v)) arr[w++] = v;
  }
  arr.length = w;
  return arr;
};

/* ---- on-demand audio data (audio/clips-*.js) -------------------------
 * Loads a clip-data script the first time it is needed and resolves with
 * window['DPDW_AUDIO_'+name]. Repeated calls share one request.
 */
window.DPDW_LAZY_AUDIO = function (name, file) {
  var g = 'DPDW_AUDIO_' + name;
  if (window[g]) return Promise.resolve(window[g]);
  var cache = (window.__dpdwLazy = window.__dpdwLazy || {});
  if (!cache[name]) {
    cache[name] = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = file;
      s.onload = function () { window[g] ? ok(window[g]) : no(new Error('empty ' + name)); };
      s.onerror = function () { cache[name] = null; no(new Error(file)); };
      document.head.appendChild(s);
    });
  }
  return cache[name];
};

/* ---- text updates that skip unchanged values ---------------------------
 * Setting textContent every frame forces a DOM text replacement even when the
 * string is identical. DPDW_SETTEXT writes only when the value changed.
 */
window.DPDW_SETTEXT = function (el, v) {
  if (!el) return;
  if (el.__dpdwTxt !== v) { el.__dpdwTxt = v; el.textContent = v; }
};

/* ---- sprite atlas ------------------------------------------------------
 * Sprites registered with DPDW_ATLAS.add() are packed into a few large
 * canvases once they have all loaded. drawImage() calls that use one of those
 * images are redirected to the atlas with the same destination, so call sites
 * do not change. Anything else (dynamic canvases, unregistered images, sub-rects
 * that leave the image) is drawn exactly as before.
 * Pages are 2048x2050: the area is kept above 4194304 px so the script's
 * willReadFrequently patch does not turn the atlas into a CPU canvas.
 */
window.DPDW_ATLAS = (function () {
  var PAGE_W = 2048, PAGE_H = 2050, PAD = 2;
  var pending = [], where = new WeakMap(), pages = [], built = false;
  var api = { enabled: true, count: 0, pages: 0 };

  function tryBuild() {
    if (built) return;
    for (var i = 0; i < pending.length; i++) if (!pending[i].complete) return;
    built = true;
    build();
  }

  function newPage() {
    var c = document.createElement('canvas');
    c.width = PAGE_W; c.height = PAGE_H;
    var pg = { c: c, g: c.getContext('2d'), x: 0, y: 0, shelf: 0 };
    pages.push(pg);
    return pg;
  }

  function build() {
    var list = pending.filter(function (im) { return im.naturalWidth > 0 && im.naturalHeight > 0; });
    list.sort(function (a, b) { return b.naturalHeight - a.naturalHeight; });
    var pg = newPage();
    for (var i = 0; i < list.length; i++) {
      var im = list[i], w = im.naturalWidth + PAD * 2, h = im.naturalHeight + PAD * 2;
      if (w > PAGE_W || h > PAGE_H) continue;
      if (pg.x + w > PAGE_W) { pg.x = 0; pg.y += pg.shelf; pg.shelf = 0; }
      if (pg.y + h > PAGE_H) { pg = newPage(); }
      if (pg.shelf === 0) pg.shelf = h;
      var x = pg.x + PAD, y = pg.y + PAD;
      pg.g.drawImage(im, x, y, im.naturalWidth, im.naturalHeight);
      where.set(im, { c: pg.c, x: x, y: y, w: im.naturalWidth, h: im.naturalHeight });
      pg.x += w;
      api.count++;
    }
    api.pages = pages.length;
  }

  api.add = function (im) {
    pending.push(im);
    im.addEventListener('load', tryBuild);
    im.addEventListener('error', tryBuild);
    tryBuild();
  };

  var P = CanvasRenderingContext2D.prototype;
  var orig = P.drawImage;
  P.drawImage = function (img) {
    var r = api.enabled && built && img && where.get(img);
    if (!r) return orig.apply(this, arguments);
    var a = Array.prototype.slice.call(arguments, 1);
    if (a.length === 2) return orig.call(this, r.c, r.x, r.y, r.w, r.h, a[0], a[1], r.w, r.h);
    if (a.length === 4) return orig.call(this, r.c, r.x, r.y, r.w, r.h, a[0], a[1], a[2], a[3]);
    if (a.length === 8) {
      var sx = a[0], sy = a[1], sw = a[2], sh = a[3];
      if (sx >= 0 && sy >= 0 && sw > 0 && sh > 0 && sx + sw <= r.w && sy + sh <= r.h)
        return orig.call(this, r.c, r.x + sx, r.y + sy, sw, sh, a[4], a[5], a[6], a[7]);
    }
    return orig.apply(this, arguments);
  };
  return api;
})();

(function () {
  'use strict';
  if (typeof CanvasRenderingContext2D === 'undefined') return;

  var P = CanvasRenderingContext2D.prototype;
  var stats = {
    drawImage: 0, save: 0, restore: 0, fillRect: 0, arc: 0,
    gradients: 0, composite: 0,
    fps: 0, frameMs: 0, drawMs: 0, budget: 0, canvPerSec: 0,
    particles: 0, enemies: 0, culledEnemies: 0
  };
  window.DPDW_PERF = stats;
  window.DPDW_OPT = { enabled: true, hud: /[?&]perf=1\b/.test(location.search || '') };

  function count(method, field) {
    var orig = P[method];
    if (typeof orig !== 'function') return;
    P[method] = function () {
      stats[field]++;
      return orig.apply(this, arguments);
    };
  }
  count('drawImage', 'drawImage');
  count('save', 'save');
  count('restore', 'restore');
  count('fillRect', 'fillRect');
  count('arc', 'arc');
  count('createRadialGradient', 'gradients');
  count('createLinearGradient', 'gradients');

  var gco = Object.getOwnPropertyDescriptor(P, 'globalCompositeOperation');
  if (gco && gco.get && gco.set) {
    Object.defineProperty(P, 'globalCompositeOperation', {
      configurable: true,
      enumerable: gco.enumerable,
      get: function () { return gco.get.call(this); },
      set: function (v) {
        if (gco.get.call(this) !== v) stats.composite++;
        return gco.set.call(this, v);
      }
    });
  }

  /* ---- optional HUD (?perf=1) ------------------------------------------ */
  var el = null, last = 0;
  function hudFrame(now) {
    requestAnimationFrame(hudFrame);
    if (!window.DPDW_OPT.hud) { if (el) el.style.display = 'none'; return; }
    if (!el) {
      el = document.createElement('div');
      el.style.cssText = 'position:fixed;right:6px;top:6px;z-index:9999;pointer-events:none;' +
        'padding:4px 7px;background:#000b;color:#7fff9f;font:11px/1.35 monospace;' +
        'white-space:pre;border:1px solid #3a6;';
      document.body.appendChild(el);
    }
    el.style.display = 'block';
    if (now - last < 400) return;
    last = now;
    el.textContent =
      'FPS ' + Math.round(stats.fps) + '  frame ' + stats.frameMs.toFixed(1) +
      'ms  draw ' + stats.drawMs.toFixed(1) + 'ms\n' +
      'drawImage ' + stats.drawImage + '  save ' + stats.save +
      '  gco ' + stats.composite + '  grad ' + stats.gradients + '\n' +
      'parts ' + stats.particles + '  foes ' + stats.enemies +
      '  culled ' + stats.culledEnemies + '  canv/400ms ' + stats.canvPerSec;
    stats.drawImage = stats.save = stats.restore = stats.fillRect = stats.arc = 0;
    stats.gradients = stats.composite = 0;
    stats.canvPerSec = window.DPDW_CANVAS_COUNT ? window.DPDW_CANVAS_COUNT() : 0;
  }
  requestAnimationFrame(hudFrame);
})();
