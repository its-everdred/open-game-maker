/* Local stand-in for the Claude Design canvas runtime (support.js is supplied by the canvas at serve time and is not
   part of the export). It does only what these artboards need to render offline: moves <helmet> into <head>, fills
   {{holes}} from the artboard's renderVals(), and calls ref="{{fn}}" functions with their element. */
(function () {
  window.DCLogic = class DCLogic {};
  function run() {
    var root = document.querySelector('x-dc');
    if (!root) return;
    var helmet = root.querySelector('helmet');
    if (helmet) {
      Array.prototype.slice.call(helmet.childNodes).forEach(function (n) { document.head.appendChild(n); });
      helmet.remove();
    }
    var vals = {};
    var s = document.querySelector('script[data-dc-script]');
    if (s) {
      try {
        var C = new Function('DCLogic', s.textContent + '\nreturn Component;')(window.DCLogic);
        vals = new C().renderVals() || {};
      } catch (e) { console.error('dc script', e); }
    }
    var hole = /\{\{\s*([\w$.]+)\s*\}\}/g;
    var refs = [];
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (var n = walk.currentNode; n; n = walk.nextNode()) {
      if (n.nodeType === 3) {
        if (hole.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(hole, function (_, k) { return vals[k] == null ? '' : String(vals[k]); });
        continue;
      }
      Array.prototype.slice.call(n.attributes).forEach(function (a) {
        hole.lastIndex = 0;
        if (!hole.test(a.value)) return;
        var m = /^\{\{\s*([\w$.]+)\s*\}\}$/.exec(a.value);
        if (a.name === 'ref' && m && typeof vals[m[1]] === 'function') { refs.push([vals[m[1]], n]); n.removeAttribute('ref'); return; }
        n.setAttribute(a.name, a.value.replace(hole, function (_, k) { return vals[k] == null ? '' : String(vals[k]); }));
      });
    }
    refs.forEach(function (r) { try { r[0](r[1]); } catch (e) { console.error('dc ref', e); } });
    /* Exported /_blob files have no extension, so a plain static server sends an SVG as octet-stream: re-type it. */
    Array.prototype.slice.call(document.querySelectorAll('img[src^="/_blob/"]')).forEach(function (img) {
      function retype() {
        fetch(img.getAttribute('src')).then(function (r) { return r.text(); }).then(function (t) {
          if (/^\s*(<\?xml|<svg)/.test(t)) img.src = URL.createObjectURL(new Blob([t], { type: 'image/svg+xml' }));
        });
      }
      if (img.complete && img.naturalWidth === 0) retype(); else img.addEventListener('error', retype, { once: true });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
