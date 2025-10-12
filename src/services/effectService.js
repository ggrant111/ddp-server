// services/effectService.js
import { writeJson, readJson } from "../storage/index.js";

export class EffectService {
  constructor() {
    this.effects = []; // [{ id, name, defaults, render() }]
    this.active = {}; // { "virtual:foo": { effectId, params, startedAt } }
  }
  addEffect(def) {
    this.effects = this.effects.filter((e) => e.id !== def.id).concat(def);
  }
  getEffect(id) {
    return this.effects.find((e) => e.id === id);
  }
  getAllEffects() {
    return this.effects;
  }
  renderEffect(effectId, numLeds, t, params = {}) {
    const fx = this.getEffect(effectId);
    if (!fx) throw new Error(`Unknown effectId: ${effectId}`);
    const p = { ...(fx.defaults || {}), ...(params || {}) };
    return fx.render(numLeds, t, p);
  }
  targetKey(type, id) {
    return `${type}:${id}`;
  }
  async saveActive() {
    try {
      await writeJson("active", this.active || {});
    } catch (e) {
      // swallow to avoid breaking render loop, but log once
      console.warn("Failed to persist active map:", e?.message || e);
    }
  }
  async loadActive() {
    try {
      const data = await readJson("active");
      if (data && typeof data === "object" && !Array.isArray(data)) {
        this.active = data;
      }
    } catch {}
  }
}

// Singleton
export const effectService = new EffectService();

// Register a few built-ins (add more later)
export function registerBuiltInEffects(es = effectService) {
  // Solid
  es.addEffect({
    id: "solid",
    name: "Solid Color",
    defaults: { color: [255, 255, 255], brightness: 255 },
    render(numLeds, _t, p) {
      const [r0, g0, b0] = p.color || [255, 255, 255];
      const s = Math.max(0, Math.min(255, p.brightness | 0)) / 255;
      const r = Math.round(r0 * s),
        g = Math.round(g0 * s),
        b = Math.round(b0 * s);
      const out = new Uint8Array(numLeds * 3);
      for (let i = 0; i < numLeds; i++) {
        const o = i * 3;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b;
      }
      return out;
    },
  });

  // Comet
  es.addEffect({
    id: "chase_comet",
    name: "Comet",
    defaults: { speed: 60, tail: 40, brightness: 180, color: [255, 180, 60] },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      if (numLeds <= 0) return out;
      const spd = Math.max(0, Math.min(100, p.speed | 0));
      const period = Math.max(0.1, 10 - spd * 0.09);
      const pos = Math.floor(((t % period) / period) * (numLeds - 1));
      const tail = Math.max(1, Math.min(numLeds, p.tail | 0));
      const bri = Math.max(0, Math.min(255, p.brightness | 0));
      const [r0, g0, b0] = p.color || [255, 255, 255];
      for (let i = 0; i < tail; i++) {
        const led = pos - i;
        if (led < 0) break;
        const fall = 1 - i / tail;
        const scale = (bri / 255) * fall;
        const r = Math.round(r0 * scale),
          g = Math.round(g0 * scale),
          b = Math.round(b0 * scale);
        const o = led * 3;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b;
      }
      return out;
    },
  });

  // ==== Color Wipe (with ping-pong & mirror) ====
  es.addEffect({
    id: "color_wipe",
    name: "Color Wipe",
    defaults: {
      speed: 60, // 0–100
      pingPong: true,
      mirror: false,
      color: [255, 100, 40],
      background: [0, 0, 0],
      brightness: 255,
    },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      if (numLeds <= 0) return out;

      const spd = clamp(p.speed ?? 60, 0, 100);
      const period = Math.max(0.2, 8 - spd * 0.07);
      const phase = (t / period) % 1;

      let prog = Math.floor(phase * numLeds);
      if (p.pingPong) {
        const cyc = Math.floor(t / period) % 2;
        if (cyc === 1) prog = numLeds - 1 - prog;
      }

      const bri = clamp(p.brightness ?? 255, 0, 255) / 255;
      const [cr, cg, cb] = (p.color ?? [255, 100, 40]).map((v) =>
        Math.round(v * bri)
      );
      const [br, bg, bb] = (p.background ?? [0, 0, 0]).map((v) =>
        Math.round(v * bri)
      );

      const setLed = (i, r, g, b) => {
        const o = i * 3;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b;
      };

      if (p.mirror) {
        const half = Math.ceil(numLeds / 2);
        for (let i = 0; i < half; i++) {
          const on = i <= prog % half;
          const r = on ? cr : br,
            g = on ? cg : bg,
            b = on ? cb : bb;
          setLed(i, r, g, b);
          const j = numLeds - 1 - i;
          if (j !== i) setLed(j, r, g, b);
        }
      } else {
        for (let i = 0; i < numLeds; i++) {
          const on = i <= prog;
          setLed(i, on ? cr : br, on ? cg : bg, on ? cb : bb);
        }
      }
      return out;
    },
  });

  // ==== Theater Chase ====
  es.addEffect({
    id: "theater_chase",
    name: "Theater Chase",
    defaults: {
      speed: 70,
      gap: 3, // LEDs between lit pixels
      color: [255, 255, 255],
      background: [0, 0, 0],
      brightness: 200,
    },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      const gap = Math.max(1, p.gap | 0);
      const spd = clamp(p.speed ?? 70, 0, 100);
      const period = Math.max(0.12, 3.5 - spd * 0.03);
      const shift = Math.floor(((t % period) / period) * gap);
      const bri = clamp(p.brightness ?? 200, 0, 255) / 255;
      const [r1, g1, b1] = (p.color ?? [255, 255, 255]).map((v) =>
        Math.round(v * bri)
      );
      const [r0, g0, b0] = (p.background ?? [0, 0, 0]).map((v) =>
        Math.round(v * bri)
      );
      for (let i = 0; i < numLeds; i++) {
        const on = (i + shift) % gap === 0;
        const o = i * 3;
        out[o] = on ? r1 : r0;
        out[o + 1] = on ? g1 : g0;
        out[o + 2] = on ? b1 : b0;
      }
      return out;
    },
  });

  // ==== Larson Scanner (Cylon) with tail, mirror, reverse) ====
  es.addEffect({
    id: "larson_scanner",
    name: "Larson Scanner",
    defaults: {
      speed: 65,
      tail: 25,
      color: [255, 0, 0],
      brightness: 220,
      mirror: false,
      reverse: false,
    },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      if (numLeds <= 0) return out;
      const spd = clamp(p.speed ?? 65, 0, 100);
      const period = Math.max(0.2, 6 - spd * 0.05);
      const saw = (t / period) % 2;
      let pos = saw < 1 ? saw : 2 - saw; // 0→1→0
      if (p.reverse) pos = 1 - pos;
      pos = Math.floor(pos * (numLeds - 1));
      const tail = clamp(p.tail ?? 25, 1, numLeds);
      const bri = clamp(p.brightness ?? 220, 0, 255);
      const [r0, g0, b0] = p.color ?? [255, 0, 0];

      const drawDot = (idx, k) => {
        if (idx < 0 || idx >= numLeds) return;
        const scale = (bri / 255) * k;
        const o = idx * 3;
        out[o] = Math.round(r0 * scale);
        out[o + 1] = Math.round(g0 * scale);
        out[o + 2] = Math.round(b0 * scale);
      };

      const apply = (i, k) => {
        drawDot(i, k);
        if (p.mirror) {
          const j = numLeds - 1 - i;
          if (j !== i) drawDot(j, k);
        }
      };

      for (let i = 0; i < tail; i++) {
        const k = 1 - i / tail;
        apply(pos - i, k);
        apply(pos + i, k);
      }
      return out;
    },
  });

  // ==== Twinkle (stateless pseudo-random) ====
  es.addEffect({
    id: "twinkle",
    name: "Twinkle",
    defaults: {
      speed: 50,
      density: 0.12, // 0–1 fraction of LEDs lit
      color: [180, 220, 255],
      background: [0, 0, 5],
      sparkleBias: 0.6, // 0–1, more time bright vs dark
      brightness: 255,
    },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      const bri = clamp(p.brightness ?? 255, 0, 255) / 255;
      const [r1, g1, b1] = (p.color ?? [180, 220, 255]).map((v) =>
        Math.round(v * bri)
      );
      const [r0, g0, b0] = (p.background ?? [0, 0, 5]).map((v) =>
        Math.round(v * bri)
      );
      const spd = clamp(p.speed ?? 50, 0, 100);
      const tempo = 0.5 + spd * 0.02; // Hz-ish
      const phase = t * tempo;

      for (let i = 0; i < numLeds; i++) {
        // A cheap hash for repeatable sparkle
        const h = fract(
          Math.sin((i + 1) * 127.1) * 43758.5453 + Math.sin((phase + i) * 3.1)
        );
        const active = h < (p.density ?? 0.12);
        const flick = active
          ? smoothStep(
              0.0,
              1.0,
              Math.sin((phase + i * 0.13) * 2 * Math.PI) * 0.5 + 0.5
            )
          : 0;
        const k = active ? mix(p.sparkleBias ?? 0.6, 1, flick) : 0;
        const o = i * 3;
        out[o] = Math.round(r0 * (1 - k) + r1 * k);
        out[o + 1] = Math.round(g0 * (1 - k) + g1 * k);
        out[o + 2] = Math.round(b0 * (1 - k) + b1 * k);
      }
      return out;
    },
  });

  // ==== Meteor Rain (multiple comets with decay) ====
  es.addEffect({
    id: "meteor_rain",
    name: "Meteor Rain",
    defaults: {
      speed: 70,
      meteorSize: 10,
      trailDecay: 0.75, // 0–1
      spacing: 0.35, // 0–1 fraction between meteors
      color: [80, 200, 255],
      brightness: 220,
      reverse: false,
    },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      if (numLeds <= 0) return out;
      const spd = clamp(p.speed ?? 70, 0, 100);
      const period = Math.max(0.3, 7 - spd * 0.05);
      const headPosF = ((t % period) / period) * (numLeds - 1);
      const head = p.reverse ? numLeds - 1 - headPosF : headPosF;

      const size = clamp(p.meteorSize ?? 10, 1, numLeds);
      const gap = Math.max(0, Math.floor((p.spacing ?? 0.35) * numLeds));
      const bri = clamp(p.brightness ?? 220, 0, 255) / 255;
      const [r0, g0, b0] = (p.color ?? [80, 200, 255]).map((v) =>
        Math.round(v * bri)
      );

      // draw several meteors offset by gap
      const meteors = Math.ceil(numLeds / (size + gap));
      for (let m = 0; m < meteors; m++) {
        const mHead = Math.floor(head) - m * (size + gap);
        for (let i = 0; i < size; i++) {
          const idx = mHead - i;
          if (idx < 0 || idx >= numLeds) continue;
          const k = Math.pow(1 - i / size, 1.6);
          const o = idx * 3;
          out[o] = clamp(out[o] + Math.round(r0 * k), 0, 255);
          out[o + 1] = clamp(out[o + 1] + Math.round(g0 * k), 0, 255);
          out[o + 2] = clamp(out[o + 2] + Math.round(b0 * k), 0, 255);
        }
      }

      // simple decay trail (mix toward black)
      const decay = clamp(p.trailDecay ?? 0.75, 0, 1);
      for (let i = 0; i < numLeds; i++) {
        const o = i * 3;
        out[o] = Math.round(out[o] * (1 - (1 - decay)));
        out[o + 1] = Math.round(out[o + 1] * (1 - (1 - decay)));
        out[o + 2] = Math.round(out[o + 2] * (1 - (1 - decay)));
      }
      return out;
    },
  });

  // ==== Breathe / Pulse ====
  es.addEffect({
    id: "breathe",
    name: "Breathe",
    defaults: {
      speed: 40,
      color: [255, 255, 255],
      brightness: 255,
      floor: 0.08,
    },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      const spd = clamp(p.speed ?? 40, 0, 100);
      const freq = 0.25 + spd * 0.012; // Hz-ish
      const k = Math.sin(2 * Math.PI * freq * t) * 0.5 + 0.5;
      const level =
        mix(p.floor ?? 0.08, 1, k) * (clamp(p.brightness ?? 255, 0, 255) / 255);
      const [r0, g0, b0] = p.color ?? [255, 255, 255];
      const r = Math.round(r0 * level),
        g = Math.round(g0 * level),
        b = Math.round(b0 * level);
      for (let i = 0; i < numLeds; i++) {
        const o = i * 3;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b;
      }
      return out;
    },
  });

  // ==== Gradient Wave (two-color sine wave that scrolls) ====
  es.addEffect({
    id: "gradient_wave",
    name: "Gradient Wave",
    defaults: {
      speed: 50,
      wavelength: 24, // LEDs per wave
      colorA: [255, 0, 120],
      colorB: [0, 180, 255],
      brightness: 255,
    },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      const lambda = Math.max(4, p.wavelength | 0);
      const spd = clamp(p.speed ?? 50, 0, 100);
      const scroll = t * (0.3 + spd * 0.015);
      const bri = clamp(p.brightness ?? 255, 0, 255) / 255;
      const a = (p.colorA ?? [255, 0, 120]).map((v) => Math.round(v * bri));
      const b = (p.colorB ?? [0, 180, 255]).map((v) => Math.round(v * bri));
      for (let i = 0; i < numLeds; i++) {
        const u = i / lambda + scroll;
        const s = Math.sin(u * 2 * Math.PI) * 0.5 + 0.5; // 0..1
        const o = i * 3;
        out[o] = Math.round(a[0] * (1 - s) + b[0] * s);
        out[o + 1] = Math.round(a[1] * (1 - s) + b[1] * s);
        out[o + 2] = Math.round(a[2] * (1 - s) + b[2] * s);
      }
      return out;
    },
  });

  // ==== Fire (palette-mapped stateless noise + height fade) ====
  es.addEffect({
    id: "fire",
    name: "Fire",
    defaults: {
      speed: 55,
      flameHeight: 0.65, // 0–1: how high the hot area reaches
      cooling: 0.35, // 0–1: more = cooler (dimmer)
      sparking: 0.6, // 0–1: more = more bright pops
      brightness: 255,
    },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      const bri = clamp(p.brightness ?? 255, 0, 255) / 255;
      const speed = clamp(p.speed ?? 55, 0, 100);
      const freq = 0.8 + speed * 0.04;
      const height = clamp(p.flameHeight ?? 0.65, 0.05, 1);
      const cool = clamp(p.cooling ?? 0.35, 0, 1);
      const spark = clamp(p.sparking ?? 0.6, 0, 1);

      // palette stops: black -> red -> orange -> yellow -> white
      const pal = [
        [0, 0, 0],
        [255, 20, 0],
        [255, 90, 0],
        [255, 180, 20],
        [255, 255, 200],
      ];

      const sample = (u, v) => {
        // cheap 2D noise via hash of (u,v,t)
        const x = u * 12.9898 + v * 78.233 + t * freq * 10.0;
        return fract(Math.sin(x) * 43758.5453); // 0..1
      };

      for (let i = 0; i < numLeds; i++) {
        const y = i / (numLeds - 1); // 0 bottom .. 1 top
        const base = smoothStep(0, height, 1 - y); // hotter near bottom
        const n =
          sample(i * 0.15, base) * (1 - cool) +
          sample(i * 0.51, base * 0.7) * 0.5;
        const pop = Math.pow(
          Math.max(0, sample(i * 0.3, base * 1.7) - (1 - spark)),
          2.0
        );
        const heat = clamp01(base * 0.7 + n * 0.5 + pop * 0.9);

        // map heat 0..1 through palette
        const x = heat * (pal.length - 1);
        const i0 = Math.floor(x),
          i1 = Math.min(pal.length - 1, i0 + 1);
        const k = x - i0;
        const r = Math.round((pal[i0][0] * (1 - k) + pal[i1][0] * k) * bri);
        const g = Math.round((pal[i0][1] * (1 - k) + pal[i1][1] * k) * bri);
        const b = Math.round((pal[i0][2] * (1 - k) + pal[i1][2] * k) * bri);
        const o = i * 3;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b;
      }
      return out;
    },
  });

  // Rainbow Cycle
  es.addEffect({
    id: "rainbow_cycle",
    name: "Rainbow Cycle",
    defaults: { speed: 40, brightness: 255 },
    render(numLeds, t, p) {
      const out = new Uint8Array(numLeds * 3);
      const spd = (p.speed | 0) / 100;
      for (let i = 0; i < numLeds; i++) {
        const hue = (i / numLeds + t * spd) % 1;
        const [r, g, b] = hsvToRgb(
          hue,
          1,
          Math.max(0, Math.min(1, p.brightness / 255))
        );
        const o = i * 3;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b;
      }
      return out;
    },
  });

  console.log(
    `✅ Effects registered: ${es.effects.map((e) => e.id).join(", ")}`
  );
}
// --- tiny math helpers used by several effects ---
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
function mix(a, b, k) {
  return a + (b - a) * k;
}
function fract(x) {
  return x - Math.floor(x);
}
function smoothStep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function hsvToRgb(h, s, v) {
  let r, g, b;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s),
    q = v * (1 - f * s),
    t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0:
      r = v;
      g = t;
      b = p;
      break;
    case 1:
      r = q;
      g = v;
      b = p;
      break;
    case 2:
      r = p;
      g = v;
      b = t;
      break;
    case 3:
      r = p;
      g = q;
      b = v;
      break;
    case 4:
      r = t;
      g = p;
      b = v;
      break;
    case 5:
      r = v;
      g = p;
      b = q;
      break;
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}
