/**
 * Effect generators produce a frame buffer (Uint8Array) for N LEDs.
 * Signature: (nLeds, t, params) => Uint8Array(length = nLeds*3)
 * Each effect exports:
 *  - id, name
 *  - params (defaults)
 *  - ui: [{ key, label, type, min, max, step, options, help }]
 */

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function makeBuffer(nLeds) {
  return new Uint8Array(nLeds * 3);
}

function hsv2rgb(h, s, v) {
  h = ((h % 1) + 1) % 1;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const r = v * (1 - (1 - f) * s);
  let r1 = 0,
    g1 = 0,
    b1 = 0;
  switch (i % 6) {
    case 0:
      r1 = v;
      g1 = r;
      b1 = p;
      break;
    case 1:
      r1 = q;
      g1 = v;
      b1 = p;
      break;
    case 2:
      r1 = p;
      g1 = v;
      b1 = r;
      break;
    case 3:
      r1 = p;
      g1 = q;
      b1 = v;
      break;
    case 4:
      r1 = r;
      g1 = p;
      b1 = v;
      break;
    case 5:
      r1 = v;
      g1 = p;
      b1 = q;
      break;
  }
  return [Math.round(r1 * 255), Math.round(g1 * 255), Math.round(b1 * 255)];
}
function scaleBrightness(rgb, bri) {
  const out = new Uint8Array(rgb.length);
  for (let i = 0; i < rgb.length; i++) out[i] = Math.round(rgb[i] * bri);
  return out;
}
function maybeReverse(arr, nLeds, reverse) {
  if (!reverse) return arr;
  const out = new Uint8Array(arr.length);
  for (let i = 0; i < nLeds; i++) {
    const si = i * 3,
      di = (nLeds - 1 - i) * 3;
    out[di] = arr[si];
    out[di + 1] = arr[si + 1];
    out[di + 2] = arr[si + 2];
  }
  return out;
}
function maybeMirror(arr, nLeds, mirror) {
  if (!mirror) return arr;
  const out = new Uint8Array(arr.length);
  const half = Math.floor(nLeds / 2);
  for (let i = 0; i < half; i++) {
    const si = i * 3,
      di = (nLeds - 1 - i) * 3;
    out[si] = arr[si];
    out[si + 1] = arr[si + 1];
    out[si + 2] = arr[si + 2];
    out[di] = arr[si];
    out[di + 1] = arr[si + 1];
    out[di + 2] = arr[si + 2];
  }
  if (nLeds % 2 === 1) {
    const mid = half * 3;
    out[mid] = arr[mid];
    out[mid + 1] = arr[mid + 1];
    out[mid + 2] = arr[mid + 2];
  }
  return out;
}

const Effects = {
  solid: {
    id: "solid",
    name: "Solid Color",
    params: { color: "#ffffff", brightness: 1.0 },
    ui: [
      { key: "color", label: "Color", type: "color" },
      {
        key: "brightness",
        label: "Brightness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
    fn(nLeds, t, p) {
      const buf = makeBuffer(nLeds);
      const r = parseInt(p.color.slice(1, 3), 16) || 255;
      const g = parseInt(p.color.slice(3, 5), 16) || 255;
      const b = parseInt(p.color.slice(5, 7), 16) || 255;
      for (let i = 0; i < nLeds; i++) {
        const idx = i * 3;
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = b;
      }
      return buf;
    },
  },

  rainbow_cycle: {
    id: "rainbow_cycle",
    name: "Rainbow Cycle",
    params: {
      speed: 0.2,
      brightness: 1.0,
      reverse: false,
      mirror: false,
      saturation: 1.0,
    },
    ui: [
      {
        key: "speed",
        label: "Speed",
        type: "number",
        min: 0,
        max: 3,
        step: 0.01,
        help: "Hue travel rate",
      },
      {
        key: "saturation",
        label: "Saturation",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        key: "brightness",
        label: "Brightness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
      { key: "reverse", label: "Reverse", type: "checkbox" },
      { key: "mirror", label: "Mirror", type: "checkbox" },
    ],
    fn(nLeds, t, p) {
      const buf = makeBuffer(nLeds);
      const speed = p.speed ?? 0.2;
      const sat = clamp01(p.saturation ?? 1);
      for (let i = 0; i < nLeds; i++) {
        const h = (i / nLeds + t * speed) % 1;
        const [r, g, b] = hsv2rgb(h, sat, 1);
        const idx = i * 3;
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = b;
      }
      let out = buf;
      if (p.reverse) out = maybeReverse(out, nLeds, true);
      if (p.mirror) out = maybeMirror(out, nLeds, true);
      return out;
    },
  },

  chase_comet: {
    id: "chase_comet",
    name: "Comet",
    params: {
      speed: 0.6,
      brightness: 1.0,
      color: "#ff8800",
      tail: 0.25,
      reverse: false,
      mirror: false,
      pulse: 0.6,
    },
    ui: [
      { key: "color", label: "Head Color", type: "color" },
      {
        key: "speed",
        label: "Speed",
        type: "number",
        min: 0,
        max: 3,
        step: 0.01,
      },
      {
        key: "tail",
        label: "Tail Length",
        type: "number",
        min: 0,
        max: 1,
        step: 0.01,
        help: "0=dot, 1=full string",
      },
      {
        key: "pulse",
        label: "Head Pulse",
        type: "number",
        min: 0,
        max: 1,
        step: 0.01,
        help: "amount of head breathing",
      },
      {
        key: "brightness",
        label: "Brightness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
      { key: "reverse", label: "Reverse", type: "checkbox" },
      { key: "mirror", label: "Mirror", type: "checkbox" },
    ],
    fn(nLeds, t, p) {
      const buf = makeBuffer(nLeds);
      const speed = p.speed ?? 0.6;
      const tail = clamp01(p.tail ?? 0.25);
      const head = (t * speed * nLeds) % nLeds;
      const r = parseInt(p.color.slice(1, 3), 16) || 255;
      const g = parseInt(p.color.slice(3, 5), 16) || 136;
      const b = parseInt(p.color.slice(5, 7), 16) || 0;
      for (let i = 0; i < nLeds; i++) {
        let d = Math.min(
          Math.abs(i - head),
          Math.abs(i + nLeds - head),
          Math.abs(i - (head + nLeds))
        );
        const falloff = Math.max(0, 1 - d / (nLeds * tail + 1e-6));
        const pulse = 0.6 + (p.pulse ?? 0.6) * Math.sin(t * 6.283 + d * 0.12);
        const bri = clamp01(falloff * pulse);
        const idx = i * 3;
        buf[idx] = Math.round(r * bri);
        buf[idx + 1] = Math.round(g * bri);
        buf[idx + 2] = Math.round(b * bri);
      }
      let out = buf;
      if (p.reverse) out = maybeReverse(out, nLeds, true);
      if (p.mirror) out = maybeMirror(out, nLeds, true);
      return out;
    },
  },

  theater_chase: {
    id: "theater_chase",
    name: "Theater Chase",
    params: {
      speed: 0.4,
      brightness: 1.0,
      color: "#ffffff",
      spacing: 3,
      reverse: false,
    },
    ui: [
      { key: "color", label: "Dot Color", type: "color" },
      {
        key: "spacing",
        label: "Spacing",
        type: "number",
        min: 2,
        max: 12,
        step: 1,
      },
      {
        key: "speed",
        label: "Speed",
        type: "number",
        min: 0,
        max: 3,
        step: 0.01,
      },
      {
        key: "brightness",
        label: "Brightness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
      { key: "reverse", label: "Reverse", type: "checkbox" },
    ],
    fn(nLeds, t, p) {
      const buf = makeBuffer(nLeds);
      const spacing = Math.max(2, Math.round(p.spacing ?? 3));
      const phase = Math.floor(t * (p.speed ?? 0.4) * spacing) % spacing;
      const r = parseInt(p.color.slice(1, 3), 16) || 255;
      const g = parseInt(p.color.slice(3, 5), 16) || 255;
      const b = parseInt(p.color.slice(5, 7), 16) || 255;
      for (let i = 0; i < nLeds; i++) {
        if ((i + phase) % spacing === 0) {
          const idx = i * 3;
          buf[idx] = r;
          buf[idx + 1] = g;
          buf[idx + 2] = b;
        }
      }
      let out = buf;
      if (p.reverse) out = maybeReverse(out, nLeds, true);
      return out;
    },
  },

  twinkle: {
    id: "twinkle",
    name: "Twinkle",
    params: { speed: 0.15, brightness: 1.0, density: 0.08, color: "#88c0ff" },
    ui: [
      { key: "color", label: "Color", type: "color" },
      {
        key: "density",
        label: "Density",
        type: "number",
        min: 0,
        max: 1,
        step: 0.01,
      },
      {
        key: "speed",
        label: "Flicker Speed",
        type: "number",
        min: 0,
        max: 3,
        step: 0.01,
      },
      {
        key: "brightness",
        label: "Brightness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
    fn(nLeds, t, p) {
      const buf = makeBuffer(nLeds);
      const density = p.density ?? 0.08;
      const r = parseInt(p.color.slice(1, 3), 16) || 136;
      const g = parseInt(p.color.slice(3, 5), 16) || 192;
      const b = parseInt(p.color.slice(5, 7), 16) || 255;
      for (let i = 0; i < nLeds; i++) {
        const seed = Math.sin((i + 1) * 9999.123) % 1;
        const flicker =
          0.5 + 0.5 * Math.sin(t * (p.speed ?? 0.15) * 6.283 + seed * 6.283);
        const on = ((i * 13) % 100) / 100 < density;
        const bri = on ? flicker : 0;
        const idx = i * 3;
        buf[idx] = Math.round(r * bri);
        buf[idx + 1] = Math.round(g * bri);
        buf[idx + 2] = Math.round(b * bri);
      }
      return buf;
    },
  },

  fire: {
    id: "fire",
    name: "Fire",
    params: {
      brightness: 1.0,
      intensity: 0.6,
      cooling: 0.45,
      flameHeight: 0.7,
    },
    ui: [
      {
        key: "intensity",
        label: "Intensity",
        type: "number",
        min: 0,
        max: 1,
        step: 0.01,
        help: "heat added each tick",
      },
      {
        key: "cooling",
        label: "Cooling",
        type: "number",
        min: 0,
        max: 1,
        step: 0.01,
        help: "heat dissipation",
      },
      {
        key: "flameHeight",
        label: "Flame Height",
        type: "number",
        min: 0,
        max: 1,
        step: 0.01,
      },
      {
        key: "brightness",
        label: "Brightness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
    // Simple 1D Fire (Perlin-free): heat diffusion + random sparks
    fn(nLeds, t, p) {
      const heat = new Float32Array(nLeds);
      const buf = makeBuffer(nLeds);
      const dt = 0.033; // ~30fps tick
      const add = (p.intensity ?? 0.6) * 0.5;
      const cool = (p.cooling ?? 0.45) * 0.5;
      const height = clamp01(p.flameHeight ?? 0.7);
      // seedless pseudo evolution: compute directly from time for stateless render
      for (let i = 0; i < nLeds; i++) {
        const y = i / nLeds;
        const spark =
          Math.max(0, Math.sin(t * 7 + i * 0.33)) *
          add *
          (y < height ? 1 : 0.2);
        const diff =
          Math.max(0, Math.sin(t * 1.7 + i * 0.12)) * 0.4 +
          Math.max(0, Math.cos(t * 2.3 + i * 0.19)) * 0.4;
        const h = clamp01(spark + diff - cool * y);
        heat[i] = h;
        // heat to color (black→red→orange→yellow→white)
        const colH = lerp(0.02, 0.13, h); // hue ~ red/orange
        const sat = lerp(1.0, 0.6, h);
        const val = lerp(0.1, 1.0, h);
        const [r, g, b] = hsv2rgb(colH, sat, val);
        const idx = i * 3;
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = b;
      }
      return buf;
    },
  },

  noise_flow: {
    id: "noise_flow",
    name: "Noise Flow",
    params: {
      brightness: 1.0,
      speed: 0.4,
      scale: 0.9,
      colorA: "#5ee7ff",
      colorB: "#ff5ee7",
    },
    ui: [
      {
        key: "speed",
        label: "Speed",
        type: "number",
        min: 0,
        max: 3,
        step: 0.01,
      },
      {
        key: "scale",
        label: "Scale",
        type: "number",
        min: 0.1,
        max: 2,
        step: 0.01,
      },
      { key: "colorA", label: "Color A", type: "color" },
      { key: "colorB", label: "Color B", type: "color" },
      {
        key: "brightness",
        label: "Brightness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
    // Fake noise via summed sines (stateless)
    fn(nLeds, t, p) {
      const buf = makeBuffer(nLeds);
      const sp = p.speed ?? 0.4;
      const sc = p.scale ?? 0.9;
      const a = [
        parseInt(p.colorA.slice(1, 3), 16),
        parseInt(p.colorA.slice(3, 5), 16),
        parseInt(p.colorA.slice(5, 7), 16),
      ];
      const b = [
        parseInt(p.colorB.slice(1, 3), 16),
        parseInt(p.colorB.slice(3, 5), 16),
        parseInt(p.colorB.slice(5, 7), 16),
      ];
      for (let i = 0; i < nLeds; i++) {
        const x = (i / nLeds) * sc;
        const n =
          0.5 +
          0.5 * Math.sin(x * 6.283 + t * sp * 2) +
          0.25 * Math.sin(x * 10.1 + t * sp * 3.1) +
          0.125 * Math.cos(x * 14.7 + t * sp * 4.7);
        const k = clamp01(n / 1.875); // normalize ~0..1
        const r = Math.round(a[0] * (1 - k) + b[0] * k);
        const g = Math.round(a[1] * (1 - k) + b[1] * k);
        const bl = Math.round(a[2] * (1 - k) + b[2] * k);
        const idx = i * 3;
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = bl;
      }
      return buf;
    },
  },
  color_wipe: {
    id: "color_wipe",
    name: "Color Wipe",
    // added reverse + mirror; pingpong fixed
    params: {
      brightness: 1.0,
      color: "#00ff88",
      speed: 0.8,
      backColor: "#000000",
      pingpong: true,
      reverse: false,
      mirror: false,
    },
    ui: [
      { key: "color", label: "Wipe Color", type: "color" },
      { key: "backColor", label: "Background", type: "color" },
      {
        key: "speed",
        label: "Speed",
        type: "number",
        min: 0,
        max: 3,
        step: 0.01,
      },
      {
        key: "pingpong",
        label: "Ping-pong",
        type: "checkbox",
        help: "go forward then backward",
      },
      {
        key: "reverse",
        label: "Reverse",
        type: "checkbox",
        help: "wipe from the other end",
      },
      {
        key: "mirror",
        label: "Mirror",
        type: "checkbox",
        help: "wipe from both ends toward the center (or vice versa)",
      },
      {
        key: "brightness",
        label: "Brightness",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
    fn(nLeds, t, p) {
      const buf = new Uint8Array(nLeds * 3);
      const sp = p.speed ?? 0.8;

      // triangle wave for proper ping-pong: 0→1→0
      // frac in [0,1)
      const x = (t * sp) % 1;
      const tri = 1 - Math.abs(((t * sp) % 2) - 1); // 0..1..0
      const u = p.pingpong ? tri : x; // progress 0..1

      const r1 = parseInt(p.color.slice(1, 3), 16) || 0;
      const g1 = parseInt(p.color.slice(3, 5), 16) || 0;
      const b1 = parseInt(p.color.slice(5, 7), 16) || 0;

      const r0 = parseInt(p.backColor.slice(1, 3), 16) || 0;
      const g0 = parseInt(p.backColor.slice(3, 5), 16) || 0;
      const b0 = parseInt(p.backColor.slice(5, 7), 16) || 0;

      if (p.mirror) {
        // mirror: wipe from both ends toward center (and ping-pong will go back)
        const half = Math.floor(nLeds / 2);
        const cutoff = Math.floor(u * half);
        for (let i = 0; i < nLeds; i++) {
          const j = Math.min(i, nLeds - 1 - i); // distance from nearest end
          const on = p.reverse ? j > cutoff : j <= cutoff;
          const idx = i * 3;
          if (on) {
            buf[idx] = r1;
            buf[idx + 1] = g1;
            buf[idx + 2] = b1;
          } else {
            buf[idx] = r0;
            buf[idx + 1] = g0;
            buf[idx + 2] = b0;
          }
        }
      } else {
        // normal: wipe along the strip in one direction
        const cutoff = Math.floor(u * nLeds);
        for (let i = 0; i < nLeds; i++) {
          const idx = i * 3;
          const on = p.reverse ? i >= nLeds - 1 - cutoff : i <= cutoff;
          if (on) {
            buf[idx] = r1;
            buf[idx + 1] = g1;
            buf[idx + 2] = b1;
          } else {
            buf[idx] = r0;
            buf[idx + 1] = g0;
            buf[idx + 2] = b0;
          }
        }
      }

      return buf;
    },
  },
};

export function listEffects() {
  // expose schema so the UI can render the right controls
  return Object.values(Effects).map((e) => ({
    id: e.id,
    name: e.name,
    params: e.params,
    ui: e.ui || [],
  }));
}

export function renderEffect(effectId, nLeds, t, params = {}) {
  const e = Effects[effectId] || Effects.solid;
  const p = { ...e.params, ...params };
  let frame = e.fn(nLeds, t, p);
  const bri = clamp01(p.brightness ?? 1.0);
  if (bri !== 1.0) frame = scaleBrightness(frame, bri);
  return frame;
}
