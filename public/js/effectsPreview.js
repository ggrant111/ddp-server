// Lightweight client-side effect preview renderer
// Produces Uint8Array length nLeds*3 for a subset of built-in effects

export class PreviewRenderer {
  render(effectId, nLeds, t, params = {}) {
    switch (effectId) {
      case "solid":
        return this.solid(nLeds, params);
      case "chase_comet":
        return this.chaseComet(nLeds, t, params);
      case "color_wipe":
        return this.colorWipe(nLeds, t, params);
      case "theater_chase":
        return this.theaterChase(nLeds, t, params);
      case "larson_scanner":
        return this.larson(nLeds, t, params);
      case "twinkle":
        return this.twinkle(nLeds, t, params);
      case "meteor_rain":
        return this.meteor(nLeds, t, params);
      case "breathe":
        return this.breathe(nLeds, t, params);
      case "gradient_wave":
        return this.gradientWave(nLeds, t, params);
      case "fire":
        return this.fire(nLeds, t, params);
      case "rainbow_cycle":
        return this.rainbow(nLeds, t, params);
      default:
        return this.solid(nLeds, params);
    }
  }

  // ---- Effects ----
  solid(n, p) {
    const out = new Uint8Array(n * 3);
    const [r0, g0, b0] = p.color || [255, 255, 255];
    const bri = clamp(p.brightness ?? 255, 0, 255) / 255;
    const r = Math.round((r0 || 0) * bri), g = Math.round((g0 || 0) * bri), b = Math.round((b0 || 0) * bri);
    for (let i = 0; i < n; i++) {
      const o = i * 3; out[o] = r; out[o+1] = g; out[o+2] = b;
    }
    return out;
  }

  chaseComet(n, t, p) {
    const out = new Uint8Array(n * 3);
    const spd = clamp(p.speed ?? 60, 0, 100);
    const period = Math.max(0.1, 10 - spd * 0.09);
    const pos = Math.floor(((t % period) / period) * Math.max(1, n - 1));
    const tail = clamp(p.tail ?? 40, 1, n);
    const bri = clamp(p.brightness ?? 180, 0, 255);
    const [r0, g0, b0] = p.color || [255, 180, 60];
    for (let i = 0; i < tail; i++) {
      const led = pos - i; if (led < 0) break;
      const k = (bri / 255) * (1 - i / tail);
      const o = led * 3;
      out[o] = Math.round(r0 * k);
      out[o+1] = Math.round(g0 * k);
      out[o+2] = Math.round(b0 * k);
    }
    return out;
  }

  colorWipe(n, t, p) {
    const out = new Uint8Array(n * 3);
    const spd = clamp(p.speed ?? 60, 0, 100);
    const period = Math.max(0.2, 8 - spd * 0.07);
    const phase = (t / period) % 1;
    let prog = Math.floor(phase * n);
    if (p.pingPong) { const cyc = Math.floor(t / period) % 2; if (cyc === 1) prog = Math.max(0, n - 1 - prog); }
    const bri = clamp(p.brightness ?? 255, 0, 255) / 255;
    const [cr, cg, cb] = (p.color ?? [255, 100, 40]).map((v) => Math.round(v * bri));
    const [br, bg, bb] = (p.background ?? [0, 0, 0]).map((v) => Math.round(v * bri));
    if (p.mirror) {
      const half = Math.ceil(n / 2);
      for (let i = 0; i < half; i++) {
        const on = i <= (prog % half);
        const r = on ? cr : br, g = on ? cg : bg, b = on ? cb : bb;
        this._set(out, i, r, g, b);
        const j = n - 1 - i; if (j !== i) this._set(out, j, r, g, b);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const on = i <= prog; this._set(out, i, on ? cr : br, on ? cg : bg, on ? cb : bb);
      }
    }
    return out;
  }

  theaterChase(n, t, p) {
    const out = new Uint8Array(n * 3);
    const gap = Math.max(1, p.gap | 0);
    const spd = clamp(p.speed ?? 70, 0, 100);
    const period = Math.max(0.12, 3.5 - spd * 0.03);
    const shift = Math.floor(((t % period) / period) * gap);
    const bri = clamp(p.brightness ?? 200, 0, 255) / 255;
    const [r1, g1, b1] = (p.color ?? [255, 255, 255]).map((v) => Math.round(v * bri));
    const [r0, g0, b0] = (p.background ?? [0, 0, 0]).map((v) => Math.round(v * bri));
    for (let i = 0; i < n; i++) {
      const on = (i + shift) % gap === 0; const o = i * 3;
      out[o] = on ? r1 : r0; out[o+1] = on ? g1 : g0; out[o+2] = on ? b1 : b0;
    }
    return out;
  }

  larson(n, t, p) {
    const out = new Uint8Array(n * 3);
    const spd = clamp(p.speed ?? 65, 0, 100);
    const period = Math.max(0.2, 6 - spd * 0.05);
    const saw = (t / period) % 2; let pos = saw < 1 ? saw : 2 - saw; // 0..1..0
    if (p.reverse) pos = 1 - pos; pos = Math.floor(pos * Math.max(1, n - 1));
    const tail = clamp(p.tail ?? 25, 1, n);
    const bri = clamp(p.brightness ?? 220, 0, 255);
    const [r0, g0, b0] = p.color || [255, 0, 0];
    const draw = (idx, k) => { if (idx < 0 || idx >= n) return; const o = idx * 3; const s = (bri/255)*k; out[o]=Math.round(r0*s); out[o+1]=Math.round(g0*s); out[o+2]=Math.round(b0*s); };
    const apply = (i,k)=>{ draw(i,k); if (p.mirror) { const j = n-1-i; if (j!==i) draw(j,k);} };
    for (let i=0;i<tail;i++){ const k = 1 - i/tail; apply(pos-i,k); apply(pos+i,k);} return out;
  }

  twinkle(n, t, p) {
    const out = new Uint8Array(n * 3);
    const bri = clamp(p.brightness ?? 255, 0, 255) / 255;
    const [r1,g1,b1]=(p.color??[180,220,255]).map((v)=>Math.round(v*bri));
    const [r0,g0,b0]=(p.background??[0,0,5]).map((v)=>Math.round(v*bri));
    const spd=clamp(p.speed??50,0,100); const tempo=0.5+spd*0.02; const phase=t*tempo;
    for (let i=0;i<n;i++){
      const h=fract(Math.sin((i+1)*127.1)*43758.5453+Math.sin((phase+i)*3.1));
      const active=h<(p.density??0.12);
      const flick=active?smoothStep(0,1,Math.sin((phase+i*0.13)*2*Math.PI)*0.5+0.5):0;
      const k=active?mix(p.sparkleBias??0.6,1,flick):0; const o=i*3;
      out[o]=Math.round(r0*(1-k)+r1*k); out[o+1]=Math.round(g0*(1-k)+g1*k); out[o+2]=Math.round(b0*(1-k)+b1*k);
    } return out;
  }

  meteor(n,t,p){
    const out=new Uint8Array(n*3); if(n<=0) return out;
    const spd=clamp(p.speed??70,0,100); const period=Math.max(0.3,7-spd*0.05);
    const headF=((t%period)/period)*Math.max(1,n-1); const head=p.reverse? n-1-headF: headF;
    const size=clamp(p.meteorSize??10,1,n); const gap=Math.max(0,Math.floor((p.spacing??0.35)*n));
    const bri=clamp(p.brightness??220,0,255)/255; const [r0,g0,b0]=(p.color??[80,200,255]).map(v=>Math.round(v*bri));
    const meteors=Math.ceil(n/(size+gap));
    for(let m=0;m<meteors;m++){
      const h=Math.floor(head)-m*(size+gap);
      for(let i=0;i<size;i++){
        const idx=h-i; if(idx<0||idx>=n) continue; const k=Math.pow(1-i/size,1.6); const o=idx*3;
        out[o]=clamp(out[o]+Math.round(r0*k),0,255);
        out[o+1]=clamp(out[o+1]+Math.round(g0*k),0,255);
        out[o+2]=clamp(out[o+2]+Math.round(b0*k),0,255);
      }
    }
    const decay=clamp(p.trailDecay??0.75,0,1);
    for(let i=0;i<n;i++){ const o=i*3; out[o]=Math.round(out[o]*(decay)); out[o+1]=Math.round(out[o+1]*(decay)); out[o+2]=Math.round(out[o+2]*(decay)); }
    return out;
  }

  breathe(n,t,p){
    const out=new Uint8Array(n*3); const spd=clamp(p.speed??40,0,100); const freq=0.25+spd*0.012; const k=Math.sin(2*Math.PI*freq*t)*0.5+0.5;
    const level=mix(p.floor??0.08,1,k)*(clamp(p.brightness??255,0,255)/255);
    const [r0,g0,b0]=p.color??[255,255,255]; const r=Math.round(r0*level), g=Math.round(g0*level), b=Math.round(b0*level);
    for(let i=0;i<n;i++){ const o=i*3; out[o]=r; out[o+1]=g; out[o+2]=b;} return out;
  }

  gradientWave(n,t,p){
    const out=new Uint8Array(n*3); const lambda=Math.max(4,p.wavelength|0);
    const spd=clamp(p.speed??50,0,100); const scroll=t*(0.3+spd*0.015);
    const bri=clamp(p.brightness??255,0,255)/255;
    const a=(p.colorA??[255,0,120]).map(v=>Math.round(v*bri)); const b=(p.colorB??[0,180,255]).map(v=>Math.round(v*bri));
    for(let i=0;i<n;i++){ const u=i/lambda+scroll; const s=Math.sin(u*2*Math.PI)*0.5+0.5; const o=i*3;
      out[o]=Math.round(a[0]*(1-s)+b[0]*s); out[o+1]=Math.round(a[1]*(1-s)+b[1]*s); out[o+2]=Math.round(a[2]*(1-s)+b[2]*s); }
    return out;
  }

  fire(n,t,p){
    const out=new Uint8Array(n*3); const bri=clamp(p.brightness??255,0,255)/255; const speed=clamp(p.speed??55,0,100);
    const freq=0.8+speed*0.04; const height=clamp(p.flameHeight??0.65,0.05,1); const cool=clamp(p.cooling??0.35,0,1); const spark=clamp(p.sparking??0.6,0,1);
    const pal=[[0,0,0],[255,20,0],[255,90,0],[255,180,20],[255,255,200]];
    for(let i=0;i<n;i++){
      const y=n<=1?0: i/(n-1); const base=smoothStep(0,height,1-y);
      const n1=fract(Math.sin((i*0.15 + t*freq*10))*43758.5453)*(1-cool);
      const n2=fract(Math.sin((i*0.51 + t*freq*7))*12543.33)*0.5;
      const pop=Math.pow(Math.max(0, fract(Math.sin((i*0.3 + t*freq*17))*3333) - (1-spark)), 2.0);
      const heat=clamp01(base*0.7 + n1*0.5 + n2*0.3 + pop*0.9);
      const x=heat*(pal.length-1); const i0=Math.floor(x), i1=Math.min(pal.length-1,i0+1), k=x-i0;
      const r=Math.round((pal[i0][0]*(1-k)+pal[i1][0]*k)*bri);
      const g=Math.round((pal[i0][1]*(1-k)+pal[i1][1]*k)*bri);
      const b=Math.round((pal[i0][2]*(1-k)+pal[i1][2]*k)*bri);
      const o=i*3; out[o]=r; out[o+1]=g; out[o+2]=b;
    }
    return out;
  }

  rainbow(n,t,p){
    const out=new Uint8Array(n*3); const spd=(p.speed|0)/100; const v=Math.max(0,Math.min(1,(p.brightness??255)/255));
    for(let i=0;i<n;i++){ const hue=(i/n + t*spd)%1; const [r,g,b]=hsvToRgb(hue,1,v); const o=i*3; out[o]=r; out[o+1]=g; out[o+2]=b; }
    return out;
  }

  _set(arr,i,r,g,b){ const o=i*3; arr[o]=r; arr[o+1]=g; arr[o+2]=b; }
}

// --- helpers ---
function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }
function clamp01(v){ return Math.max(0, Math.min(1, v)); }
function mix(a,b,k){ return a + (b-a)*k; }
function fract(x){ return x - Math.floor(x); }
function smoothStep(a,b,x){ const t=clamp01((x-a)/(b-a)); return t*t*(3-2*t); }
function hsvToRgb(h, s, v) {
  let r, g, b; const i = Math.floor(h * 6); const f = h * 6 - i;
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: r=v; g=t; b=p; break; case 1: r=q; g=v; b=p; break; case 2: r=p; g=v; b=t; break; case 3: r=p; g=q; b=v; break; case 4: r=t; g=p; b=v; break; default: r=v; g=p; b=q; break;
  }
  return [Math.round(r*255), Math.round(g*255), Math.round(b*255)];
}


