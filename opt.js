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
(function () {
  'use strict';
  if (typeof CanvasRenderingContext2D === 'undefined') return;

  var P = CanvasRenderingContext2D.prototype;
  var stats = {
    drawImage: 0, save: 0, restore: 0, fillRect: 0, arc: 0,
    gradients: 0, composite: 0,
    fps: 0, frameMs: 0, drawMs: 0, budget: 0,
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
      '  culled ' + stats.culledEnemies + '  budget ' + stats.budget;
    stats.drawImage = stats.save = stats.restore = stats.fillRect = stats.arc = 0;
    stats.gradients = stats.composite = 0;
  }
  requestAnimationFrame(hudFrame);
})();
