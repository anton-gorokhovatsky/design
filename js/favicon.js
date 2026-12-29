import { pauseMapPreviewPlayback as e } from "./map-media.js";

import { captureMode as t, reducedMotion as a, root } from "./preferences.js";

import { pauseSignalConstellation as l, resumeSignalConstellation as i } from "./signal-scene.js";

const n = document.querySelector("#site-favicon");

const o = document.createElement("canvas");

const s = o.getContext("2d");

let r = 0;

let c = 0;

const d = new Map;

o.width = 64;

o.height = 64;

const h = e => {
  const t = 1 - e;
  return {
    x: t ** 3 * 4 + 3 * t ** 2 * e * 16 + 3 * t * e ** 2 * 44 + e ** 3 * 61,
    y: t ** 3 * 48 + 3 * t ** 2 * e * 24 + 3 * t * e ** 2 * 17 + e ** 3 * 31
  };
};

const f = (e = 0) => {
  if (!n || !s) {
    return;
  }
  e %= 48;
  if (d.has(e)) {
    n.href = d.get(e);
    return;
  }
  const t = e / 48;
  const a = Math.sin(t * Math.PI * 2);
  s.clearRect(0, 0, 64, 64);
  s.save();
  s.beginPath();
  s.moveTo(4, 48);
  s.bezierCurveTo(16, 24, 44, 17, 61, 31);
  s.lineCap = "square";
  s.lineWidth = 2.6;
  s.strokeStyle = "#315dff";
  s.globalAlpha = .34;
  s.stroke();
  s.restore();
  s.save();
  s.beginPath();
  s.moveTo(7, 40);
  s.bezierCurveTo(20, 23, 43, 19, 58, 29);
  s.setLineDash([ 2, 5 ]);
  s.lineCap = "square";
  s.lineWidth = 2.4;
  s.strokeStyle = "#315dff";
  s.globalAlpha = .48;
  s.stroke();
  s.restore();
  [ {
    lag: 0,
    size: 9,
    alpha: 1
  }, {
    lag: .065,
    size: 6,
    alpha: .58
  }, {
    lag: .13,
    size: 4,
    alpha: .3
  } ].forEach(({lag: e, size: a, alpha: l}) => {
    const i = (t - e + 1) % 1;
    const n = h(i);
    s.fillStyle = "#315dff";
    s.globalAlpha = l;
    s.fillRect(n.x - a / 2, n.y - a / 2, a, a);
  });
  s.fillStyle = "#315dff";
  s.globalAlpha = .18 + (a + 1) * .03;
  s.beginPath();
  s.arc(34, 21, 6.5, 0, Math.PI * 2);
  s.fill();
  s.globalAlpha = 1;
  s.beginPath();
  s.arc(34, 21, 3.15 + a * .72, 0, Math.PI * 2);
  s.fill();
  s.strokeStyle = "#315dff";
  s.lineCap = "square";
  s.lineWidth = 3;
  s.beginPath();
  s.moveTo(26, 21);
  s.lineTo(42, 21);
  s.moveTo(34, 13);
  s.lineTo(34, 29);
  s.stroke();
  s.globalAlpha = .62 + a * .18;
  s.fillRect(12, 32, 4, 4);
  s.globalAlpha = .62 - a * .18;
  s.fillRect(52, 27, 4, 4);
  s.globalAlpha = 1;
  const l = o.toDataURL("image/png");
  d.set(e, l);
  n.href = l;
};

const stopFaviconMotion = () => {
  window.clearInterval(c);
  c = 0;
};

const syncFaviconMotion = () => {
  stopFaviconMotion();
  if (!n || !s || a.matches || t || root.hasAttribute("data-celestial-paused") || document.hidden) {
    root.dataset.faviconMotion = "static";
    return;
  }
  root.dataset.faviconMotion = "animated";
  f(r);
  const frameInterval = 80;
  c = window.setInterval(() => {
    r = (r + 1) % 48;
    f(r);
  }, frameInterval);
};

if (n && s) {
  syncFaviconMotion();
  a.addEventListener?.("change", syncFaviconMotion);
  new MutationObserver(syncFaviconMotion).observe(root, {
    attributes: true,
    attributeFilter: [ "data-celestial-paused" ]
  });
}

document.addEventListener("visibilitychange", () => {
  syncFaviconMotion();
  if (document.hidden) {
    l();
    e();
  } else {
    i();
  }
});

window.addEventListener("pagehide", stopFaviconMotion);

window.addEventListener("pageshow", syncFaviconMotion);
