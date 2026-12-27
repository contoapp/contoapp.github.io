const live = document.documentElement.classList.contains('live');
const RED = '#ea2a2a', GREEN = '#18a06b', BLUE = '#4169d8', ORANGE = '#ef8000', PURPLE = '#b52bc4', INK = '#1c1c1e';
const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b), mix = (a, b, k) => a + (b - a) * k;
/** 0 before `a`, 1 after `b`, slow at both ends. */
const ease = (t, a = 0, b = 1) => { const x = clamp((t - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10); };
const settle = (t, a, b) => 1 - (1 - clamp((t - a) / (b - a))) ** 4;
/** Always the same "random" number for a place. */
const noise = (a, b = 0) => { const g = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return g - Math.floor(g); };
const $ = (s, from = document) => from.querySelector(s), $$ = (s, from = document) => [...from.querySelectorAll(s)];


/** Many round dots at once, on the graphics chip: a wall of them is about 40,000. */
class Dots {
  constructor(canvas, inks) {
    const gl = this.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return;
    this.canvas = canvas; this.d = new Float32Array(4096); this.n = 0;
    const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; }, p = this.p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, `attribute vec4 d; uniform vec2 size; uniform float k; uniform vec3 inks[3]; varying vec4 ink; varying float r;
      void main() {
        r = d.z * k; gl_Position = vec4(d.x / size.x * 2. - 1., 1. - d.y / size.y * 2., 0., 1.); gl_PointSize = 2. * r + 2.;
        float n = floor(d.w / 2.); ink = vec4(inks[int(n + .5)], d.w - 2. * n);
      }`));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, `precision mediump float; varying vec4 ink; varying float r;
      void main() { float a = clamp(r + .5 - length(gl_PointCoord - .5) * (2. * r + 2.), 0., 1.) * ink.a; gl_FragColor = vec4(ink.rgb * a, a); }`));
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'd'); gl.linkProgram(p); gl.useProgram(p);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform3fv(gl.getUniformLocation(p, 'inks'), Array.from({ length: 3 }, (_, i) => inks[i] ?? inks[0]).flatMap(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)));
  }
  /** `ink` is which of the three, `a` how solid. */
  dot(x, y, r, ink, a = 1) {
    if (4 * this.n + 4 > this.d.length) { const d = new Float32Array(this.d.length * 2); d.set(this.d); this.d = d; }
    const o = 4 * this.n++, d = this.d; d[o] = x; d[o + 1] = y; d[o + 2] = r; d[o + 3] = ink * 2 + a;
  }
  show(w, h, k) {
    const { gl, p } = this; if (!gl) return;
    const at = n => gl.getUniformLocation(p, n);
    this.at ??= { size: at('size'), k: at('k') };
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.at.size, w, h); gl.uniform1f(this.at.k, k);
    gl.bufferData(gl.ARRAY_BUFFER, this.d.subarray(0, 4 * this.n), gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, this.n); this.n = 0;
  }
}


const scenes = [], watch = new IntersectionObserver(list => { for (const e of list) { const s = scenes.find(s => s.el === e.target); s.on = e.isIntersecting; s.seen?.(s.on); } wake(); });
function scene(name, make) {
  for (const el of $$(`[data-scene=${name}]`)) {
    const s = { el, canvas: $('canvas', el), p: null, t: 0, fresh: true, held: !!$('.pin', el), ...make(el) };
    scenes.push(s); watch.observe(el);
  }
}
function measure(s) {
  const c = s.canvas; if (!c) return;
  const w = c.clientWidth, h = c.clientHeight, k = Math.min(devicePixelRatio || 1, w < 800 ? 3 : 2);
  s.w = w; s.h = h; s.k = k; c.width = Math.round(w * k); c.height = Math.round(h * k); s.sized?.(w, h);
}
let running = false, before = 0;
function wake() { if (!running) { running = true; requestAnimationFrame(tick); } }
function tick(now) {
  const step = Math.min((now - before) / 1000, .1); before = now;
  let any = false;
  for (const s of scenes) {
    if (!s.on) continue;
    any = true;
    if (s.fresh) { s.fresh = false; measure(s); }
    const r = s.el.getBoundingClientRect(), room = r.height - innerHeight, to = !live ? 1 : s.held && room > 0 || room > innerHeight * .5 ? clamp(-r.top / room) : clamp((innerHeight - r.top) / (innerHeight + r.height));
    s.p = s.p === null || !live ? to : s.p + (to - s.p) * (1 - Math.exp(-step * 14));
    s.t += step; s.draw?.(s.p, s.t, step, s);
  }
  if (any && live) requestAnimationFrame(tick); else running = false;
}
let wide = 0;
document.fonts.ready.then(() => { for (const s of scenes) s.fresh = true; wake(); });
addEventListener('resize', () => { for (const s of scenes) if (innerWidth !== wide || s.canvas && s.canvas.clientHeight !== s.h) s.fresh = true; wide = innerWidth; wake(); });
const flat = s => { const c = s.c2 ??= s.canvas.getContext('2d'); c.setTransform(s.k, 0, 0, s.k, 0, 0); c.clearRect(0, 0, s.w, s.h); return c; };
const steps = (el, n) => { if (live) $$('.step', el).forEach((s, i) => s.classList.toggle('on', i === n)); };


const wall = { across: 106, down: 112, figure: 92 };
/** The chosen one grows and the rest make room: a lens over the wall, counted in places. The ones next to it slide out and shrink a little, less
    and less with distance, so nothing vanishes or jumps as the lens moves. */
const lens = big => {
  const small = .78, first = (big + small) / 2, end = (first - small) / (1 - small);
  return {
    big, end,
    out: d => d <= 1 ? d * first : Math.max(d, first + (d - 1) * small),
    in: g => g <= first ? g / first : Math.min(g, 1 + (g - first) / small),
    size: d => d <= 1 ? mix(big, small, ease(d)) : mix(small, 1, ease(d, end - 1.2, end))
  };
};
let packed = null;
const figures = () => packed ??= unpack();
async function unpack() {
  const file = await fetch('media/figures.bin'); if (!file.ok) throw Error('figures.bin: ' + file.status);
  const b = new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  const head = new DataView(b.buffer).getUint32(0, true), { names, drawings } = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + head)));
  let at = 4 + head;
  const drawn = drawings.map(([w, h, step, x0, y0, cols, rows, frames, loop, still]) => {
    const cells = [], all = cols * rows;
    for (let i = 0; i < all; i++) {
      const s = new Float32Array(frames); let any = false;
      for (let f = 0; f < frames; f++) { const v = b[at + f * all + i]; if (v) { any = true; s[f] = (v > 32 ? -(v - 32) : v) / 16; } }
      if (any) cells.push({ x: x0 + i % cols * step - w / 2, y: y0 + Math.floor(i / cols) * step - h / 2, s });
    }
    at += frames * all;
    const xs = cells.map(c => c.x), ys = cells.map(c => c.y), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    return { step, frames, loop, still, cells, box };
  });
  return names.map(([name, n]) => ({ name, ...drawn[n] }));
}
/** The app's own clock for a rep: a wait, there in a second, a wait, and back a little slower. Round and round for running and swimming. */
function moment(f, t) {
  if (f.loop) return (t / f.loop % 1 + 1) % 1 * f.frames;
  const s = (t % 3.4 + 3.4) % 3.4, slow = x => x * x * (3 - 2 * x);
  return (s < .4 ? 0 : s < 1.4 ? slow(s - .4) : s < 2 ? 1 : 1 - slow((s - 2) / 1.4)) * (f.frames - 1);
}
scene('wall', el => {
  const dots = new Dots($('canvas', el), ['#ffffff', '#000000', '#ffffff']), which = $('.which', el), tags = $('.tags', el), hero = $('.hero', el), all = $('.all', el), canvas = $('canvas', el);
  let list = null, born = null, plan = null, me = { x: 0, y: 0, on: false }, picked = -1, turn = 0, places = [], clear = null, lenses = [];
  figures().then(f => {
    list = f.map((f, i) => ({ ...f, i })); s().fresh = true; wake();
    for (const f of list.slice(0, 26)) { const e = document.createElement('span'); e.textContent = f.name; tags.append(e); f.tag = e; f.wide = e.offsetWidth; }
  }).catch(e => { console.error('The figures couldn’t be drawn.', e); el.classList.add('x'); });
  const s = () => scenes.find(s => s.el === el);
  const over = e => { const r = canvas.getBoundingClientRect(); me.x = e.clientX - r.left; me.y = e.clientY - r.top; me.on = true; };
  el.addEventListener('pointermove', over); el.addEventListener('pointerdown', over);
  el.addEventListener('pointerleave', () => me.on = false);
  return {
    sized(w, tall) {
      const h = live ? $('.pin', el).clientHeight : tall;
      clear = hero ? clearing(canvas, $('.hero h2', el), $('.hero p', el)) : () => 1;
      if (!list) return;
      const words = (live ? 0 : all.offsetTop) + all.offsetHeight + (w < 760 ? 18 : 34), foot = w < 760 ? 14 : 30, side = w < 760 ? 10 : 40, room = [w - 2 * side, h - words - foot];
      let best = null;
      for (const cols of [9, 12, 16, 18, 24, 32, 36]) {
        const rows = 288 / cols, k = Math.min(room[0] / (cols * wall.across), room[1] / (rows * wall.down));
        if (!best || k > best.k) best = { cols, rows, k };
      }
      const { cols, rows, k } = best, cw = wall.across * k, ch = wall.down * k, left = (w - cols * cw) / 2, top = words + (room[1] - rows * ch) / 2;
      const c0 = Math.floor(cols / 2), r0 = Math.floor(rows / 2); places = [];
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) places.push({ c: c - c0, r: r - r0, away: Math.hypot((c - c0), (r - r0) * 1.06) + c * .001 + r * .0001 });
      places.sort((a, b) => a.away - b.away).forEach((p, i) => Object.assign(list[i], p));
      const [x0, y0, x1, y1] = list[0].box, narrow = w < 760, under = hero ? hero.offsetHeight : 0, near = narrow ? Math.min((h - under - 26) / (y1 - y0 + 6), (w - 40) / (x1 - x0)) : h * .8 / (y1 - y0);
      plan = { far: k, near, x: (narrow ? w * .54 : w * .76) - (x0 + x1) / 2 * near, y: (narrow ? under + (h - under) / 2 - 2 : h * .55) - (y0 + y1) / 2 * near, fx: left + (c0 + .5) * cw, fy: top + (r0 + .5) * ch, top: words - 24 };
    },
    draw(p, t, step, s) {
      if (!plan) return;
      if (born === null && (!live || el.getBoundingClientRect().top < s.h * .55)) born = t;
      const { w, h, k: density } = s, z = live && hero ? ease(p, .02, .74) : 1, scale = plan.near * (plan.far / plan.near) ** z;
      const back = (plan.near - scale) / (plan.near - plan.far), ox = mix(plan.x, plan.fx, back), oy = mix(plan.y, plan.fy, back), come = !live ? 9 : born === null ? 0 : t - born;
      if (live && hero) { hero.style.opacity = 1 - ease(z, 0, .1); hero.style.visibility = z > .1 ? 'hidden' : ''; }
      const end = hero ? ease(z, .93, 1) : +(come > 1.6); if (live && hero) all.style.opacity = end;
      const cw = wall.across * scale, ch = wall.down * scale, look = lens(w < 760 ? 2.7 : 2.3);
      if (end > .6) {
        turn += step;
        const now = lenses.at(-1), at = [(me.x - ox) / cw, (me.y - oy) / ch], v = now ? [at[0] - now.c, at[1] - now.r] : null, g = v && Math.max(Math.abs(v[0]), Math.abs(v[1])), k = g && now.on ? look.in(g) / g : 1;
        const c = Math.round(v ? now.c + v[0] * k : at[0]), r = Math.round(v ? now.r + v[1] * k : at[1]), f = me.on && list.find(f => f.c === c && f.r === r);
        if (f) { picked = f.i; turn = 0; }
        else if (picked < 0) { picked = Math.floor(noise(Math.floor(t * 7), 3) * 90); turn = 0; }
        else if (turn > 4.5) { const a = list[picked], near = list.filter(f => { const d = Math.hypot(f.c - a.c, f.r - a.r); return f.i < 130 && d >= 2 && d <= 4.2; }); picked = near.length ? near[Math.floor(noise(Math.floor(t * 7), 3) * near.length)].i : 0; turn = 0; }
      } else picked = -1;
      const a = picked < 0 ? null : list[picked], half = wall.figure / 2 * scale;
      let now = lenses.at(-1);
      if (a && (!now?.on || Math.hypot(now.c - a.c, now.r - a.r) > 6 && !(now.i === a.i))) { if (now) now.on = false; lenses.push(now = { c: a.c, r: a.r, vc: 0, vr: 0, force: 0, on: true }); }
      if (a) now.i = a.i; else if (now) now.on = false;
      for (const l of lenses) {
        const go = 1 - Math.exp(-step * 11); if (l.on && me.on) { l.c += (a.c - l.c) * go; l.r += (a.r - l.r) * go; l.vc = l.vr = 0; }
        else if (l.on) { l.vc += ((a.c - l.c) * 16 - l.vc * 8) * step; l.vr += ((a.r - l.r) * 16 - l.vr * 8) * step; l.c += l.vc * step; l.r += l.vr * step; }
        l.force = live ? clamp(l.force + (l.on ? step : -step) / .42) : +l.on;
        const m = half * look.big, x = ox + l.c * cw, y = oy + l.r * ch; l.dx = clamp(x, m + 6, w - m - 6) - x; l.dy = clamp(y, plan.top + m, h - m - 6) - y;
      }
      lenses = lenses.filter(l => l.on || l.force > 0);
      if (a && which.textContent !== a.name && (me.on || Math.hypot(now.c - a.c, now.r - a.r) < .7)) which.textContent = a.name;
      const paint = (f, x, y, size, here) => {
        const m = live ? moment(f, t - f.away * .11 + 34) : f.still, i = Math.floor(m) % f.frames, j = f.loop ? (i + 1) % f.frames : Math.min(i + 1, f.frames - 1), u = m - Math.floor(m), r = f.step * .47 * size * here, first = hero && f.i === 0 && come < 2.6;
        for (const c of f.cells) {
          const v = c.s[i] + (c.s[j] - c.s[i]) * u; if (v > -.05 && v < .05) continue;
          let px = x + c.x * size, py = y + c.y * size, q = r * Math.abs(v);
          if (first) { const n = noise(c.x, c.y), g = ease(come, .1 + n * .7, 1.2 + n * 1.1), b = noise(c.y, c.x) * 6.283; px += Math.cos(b) * (1 - g) * w * .5 * n; py += Math.sin(b) * (1 - g) * h * .4 * n; q *= settle(come, n * .3, .5 + n * .3) * clear(px, py); }
          dots.dot(px, py, q, v > 0 ? 0 : 1);
        }
      };
      for (const f of list) {
        let x = ox + f.c * cw, y = oy + f.r * ch, size = 1;
        let here = f.i ? ease(z, .02 + Math.min(f.away, 5) * .035, .16 + Math.min(f.away, 5) * .035) : 1; if (!hero && live) here = settle(come, f.away * .035, f.away * .035 + .7);
        if (f.tag) { const g = here * ease(wall.across * scale - f.wide, 8, 44) * (1 - ease(half * 2, 330, 520)) * (z > .05 ? 1 - ease(z, .58, .7) : 0); f.tag.style.opacity = g; if (g > 0) f.tag.style.transform = `translate(${x}px, ${y + half + 5}px) translateX(-50%)`; }
        if (here < .01 || x + half * 1.3 < 0 || x - half * 1.3 > w || y + half * 1.3 < 0 || y - half * 1.3 > s.h) continue;
        for (const l of lenses) {
          const u = f.c - l.c, v = f.r - l.r, d = Math.max(Math.abs(u), Math.abs(v)), q = ease(l.force), k = d ? look.out(d) / d - 1 : 0, along = 1 - ease(d, 0, look.end);
          if (d >= look.end) continue;
          x += (u * k * cw + l.dx * along) * q; y += (v * k * ch + l.dy * along) * q; size *= mix(1, look.size(d), q);
        }
        paint(f, x, y, scale * size, here);
      }
      dots.show(w, h, density);
    }
  };
});


/** Plays from the start whenever it comes into view, over a picture of its first moment. */
function film(v) {
  if (!v) return { play() {}, stop() {} };
  let on = false; v.addEventListener('playing', () => on && v.classList.add('playing'));
  return {
    play() { if (on || !live) return; on = true; v.preload = 'auto'; try { v.currentTime = 0; } catch { /* not loaded yet: it starts there anyway */ } v.play().catch(() => { /* Low Power Mode: the picture stays */ }); },
    stop() { if (!on) return; on = false; v.pause(); v.classList.remove('playing'); }
  };
}
scene('set', el => {
  const f = film($('video', el)), v = $('video', el);
  return { seen(on) { if (on && live) v.preload = 'auto'; else f.stop(); }, draw(p) { if (live) { steps(el, p > .4 ? 1 : 0); p > .4 ? f.play() : p < .34 && f.stop(); } } };
});
for (const el of $$('[data-scene=clip]')) {
  const v = $('video', el), f = film(v);
  new IntersectionObserver(([e]) => e.isIntersecting ? f.play() : f.stop(), { threshold: .55 }).observe(v);
  new IntersectionObserver(([e], me) => { if (e.isIntersecting) { v.preload = 'auto'; me.disconnect(); } }, { rootMargin: '100% 0px' }).observe(v);
}


scene('medal', el => {
  const cup = new Path2D(CONTO.cup), me = { x: .25, y: .15, on: false }, light = { x: .25, y: .15 }; let rest = 0, close = 0, tile = null;
  el.addEventListener('pointermove', e => { me.on = e.pointerType === 'mouse'; me.px = e.clientX; me.py = e.clientY; }); el.addEventListener('pointerleave', () => me.on = false);
  return {
    sized() {
      if (el.matches('.tile')) { // where its picture is, and what the dots keep clear of
        const o = $('canvas', el).getBoundingClientRect(), i = $('img', el).getBoundingClientRect(), words = [...$('div', el).children].map(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); });
        tile = { d: i.width * 200 / 220, x: i.left - o.left + i.width / 2, y: i.top - o.top + i.height / 2, clear: { x: Math.max(...words.map(r => r.right)) - o.left + 6, y: Math.max(...words.map(r => r.bottom)) - o.top + 4 } }; $('img', el).style.visibility = 'hidden'; return;
      }
      const r = document.createRange(); r.selectNodeContents($('h2', el)); this.wide = r.getBoundingClientRect().width; },
    draw(p, t, step, s) {
      const c = flat(s), { w, h } = s; let d, x, y, clear;
      if (tile) { ({ d, x, y, clear } = tile); p = clamp(p * 1.45); }
      else {
        const narrow = w < 760, words = $('.words', el), edge = parseFloat(getComputedStyle(words).paddingLeft); d = narrow ? Math.min(w * .78, h * .42) : Math.min(h * .6, w * .4, 560); x = narrow ? w * .5 : w - edge - d * .56; y = narrow ? h * .36 : h * .53;
        clear = { x: words.offsetLeft + $('h2', el).offsetLeft + s.wide + 20, y: words.offsetTop - 10 };
      }
      const k = live ? ease(p, -.04, .6) : 1;
      // It faces you until the pointer comes near: `over` is 1 on the medal and fades out across its ring of dots.
      const box = s.canvas.getBoundingClientRect(), mx = (me.px - box.left - x) / d, my = (me.py - box.top - y) / d, over = me.on ? 1 - ease(Math.hypot(mx, my), .5, .82) : 0,
        to = { x: mix(.25 + .5 * ease(p, .25, 1), clamp((mx || 0) + .5, -.1, 1.1), over), y: mix(.15, clamp((my || 0) + .5, -.1, 1.1), over) };
      close += (over - close) * (1 - Math.exp(-step * 6));
      for (const n of ['x', 'y']) light[n] += (to[n] - light[n]) * (1 - Math.exp(-step * 6));
      const a = Math.atan2(light.y - .5, light.x - .5), R = d / 2;
      const pitch = d / 38;
      for (let n = 0; n < 9; n++) {
        const r = R + pitch * (1.35 + n), many = Math.round(2 * Math.PI * r / pitch), out = live ? ease(p, .2 + n * .036, .56 + n * .036) : 1; if (!out) continue;
        for (let i = 0; i < many; i++) {
          const b = i / many * 2 * Math.PI + n * .5 / many * 6.283, near = .5 + .5 * Math.cos(b - a), px = x + Math.cos(b) * r, py = y + Math.sin(b) * r, free = tile ? Math.max(clamp((px - clear.x) / 40), clamp((py - clear.y) / 30)) : Math.max(clamp((px - clear.x) / 90), clamp((clear.y - py) / 60)), q = pitch * .43 * (1 - n / 9.5) * (.42 + .75 * near) * out * (1 + .12 * Math.sin(t * 1.6 - n * .8));
          if (!free) continue; c.globalAlpha = (.34 + .66 * near) * (1 - n / 11) * free; c.fillStyle = '#d9bc83'; c.beginPath(); c.arc(px, py, q, 0, 7); c.fill();
        }
      }
      c.globalAlpha = 1;
      if (k <= 0) return;
      const aim = over * clamp((.5 - light.x) * 1.5, -.62, .62); rest = live ? rest + (aim - rest) * (1 - Math.exp(-step * 5)) : 0;
      const turn = mix(Math.PI / 2, rest, Math.sin(k * Math.PI / 2)), wide = Math.cos(turn), T = d * .15, cut = d * .014, big = mix(.7, 1, k);
      c.save(); c.translate(x, y); c.scale(big, big);
      const body = (z0, r0, z1, r1, stops) => {
        const [a, b] = Math.sin(turn) >= 0 ? [[z1, r1], [z0, r0]] : [[z0, r0], [z1, r1]], g = c.createLinearGradient(0, -R, 0, R); stops.forEach(([o, h]) => g.addColorStop(o, h));
        c.beginPath(); c.ellipse(a[0] * Math.sin(turn), 0, Math.max(.01, a[1] * wide), a[1], 0, -Math.PI / 2, Math.PI / 2); c.ellipse(b[0] * Math.sin(turn), 0, Math.max(.01, b[1] * wide), b[1], 0, Math.PI / 2, Math.PI * 1.5); c.closePath(); c.fillStyle = g; c.fill();
      };
      body(-T / 2, R - cut, cut - T / 2, R, [[0, '#d9bc83'], [.4, '#8a6a35'], [1, '#4a3817']]);
      body(cut - T / 2, R, T / 2 - cut, R, [[0, '#a8874e'], [.05, '#e9d3a0'], [.17, '#fbf1d6'], [.3, '#c9a96c'], [.52, '#8a6a35'], [.76, '#5d471e'], [.9, '#9a7a42'], [1, '#5d471e']]);
      body(T / 2 - cut, R, T / 2, R, [[0, '#fffaf0'], [.35, '#f6e9c8'], [.7, '#cfae70'], [1, '#a8874e']]);
      c.translate(T / 2 * Math.sin(turn), 0); c.scale(Math.max(.001, wide) * (1 - 2 * cut / d), 1 - 2 * cut / d); c.translate(-R, -R);
      const L = [light.x * d, light.y * d], A = [d - L[0], d - L[1]], line = (...stops) => { const g = c.createLinearGradient(...L, ...A); stops.forEach(([o, h]) => g.addColorStop(o, h)); return g; };
      const disc = inset => { c.beginPath(); c.arc(R, R, R - inset, 0, 7); };
      c.fillStyle = line([0, '#f6e9c8'], [.45, '#d9bc83'], [1, '#a8874e']); disc(0); c.fill();
      c.globalCompositeOperation = 'soft-light';
      let g = c.createRadialGradient(...L, 0, ...L, d * .7); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; disc(0); c.fill();
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = line([0, 'rgba(138,106,53,.35)'], [1, 'rgba(246,233,200,.5)']); c.lineWidth = d / 80; disc(d * .095); c.stroke();
      for (const [o, ink] of [[d / 120 + .3, 'rgba(246,233,200,.7)'], [0, '#6e5526']]) { c.save(); c.translate(R + o, R + o); const q = d * .43 / 76; c.scale(q, q); c.translate(-50, -50); c.fillStyle = ink; c.fill(cup, 'evenodd'); c.restore(); }
      const band = mix(mix(-1.2, 1.2, clamp((p - .2) / .75)), (light.x - .5) * 1.5, close);
      c.save(); disc(0); c.clip(); c.globalCompositeOperation = 'soft-light'; c.translate(R + band * d * 1.0, R); c.rotate(25 * Math.PI / 180);
      g = c.createLinearGradient(-d * .3, 0, d * .3, 0); g.addColorStop(.3, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.85)'); g.addColorStop(.7, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-d * .3, -d * .9, d * .6, d * 1.8); c.restore();
      c.strokeStyle = line([0, '#f6e9c8'], [1, '#8a6a35']); c.lineWidth = d / 40; disc(d / 80); c.stroke();
      c.restore();
    }
  };
});


scene('scan', el => {
  const groups = [[0, 12, GREEN], [12, 21, BLUE], [21, 23, ORANGE], [23, 30, PURPLE]], rows = $$('dl div', el), title = $('h3', el), figures = rows.map(r => [$('dd', r), parseInt($('dd', r).textContent), $('dt', r)]);
  let lines = [], foot = 0;
  return {
    sized(w, h) {
      const o = $('.pin', el).getBoundingClientRect();
      lines = rows.map(r => { const b = $('i', r).getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height }; });
      foot = $('.steps', el).offsetTop - h * .045;
    },
    draw(p, t, step, s) {
      steps(el, p > .6 ? 1 : 0); if (!live) return;
      const c = flat(s), { w } = s, unit = w * 1.04 / 95, off = -w * .02, f = ease(p, .36, .4);
      const bar = (x, y, bw, bh, r) => { c.beginPath(); c.roundRect(x, y, bw, bh, Math.min(r, bw / 2, bh / 2)); c.fill(); };
      const light = mix(-.22, 1.22, clamp((p - .1) / .24)) * foot, soft = foot * .16;
      groups.forEach(([from, to, ink], g) => {
        const L = lines[g], total = CONTO.bars.slice(from, to).reduce((n, b) => n + b[1], 0), late = g * .012; let done = 0;
        for (let n = from; n < to; n++) {
          const [at, wide] = CONTO.bars[n], x = off + at * unit, bw = wide * unit, own = (n - from) * .0018;
          const down = ease(p, .36 + late + own, .47 + late + own), along = ease(p, .41 + late + own, .53 + late + own);
          const a = L.x + L.w * done / total, b = L.x + L.w * (done + wide) / total, reach = L.h / 2 * along; done += wide;
          const l = Math.max(a - reach, L.x), r = Math.min(b + reach, L.x + L.w);
          if (down === 0) {
            c.fillStyle = '#000'; c.fillRect(x, 0, bw, foot);
            if (light > -soft) {
              const q = c.createLinearGradient(0, light - soft, 0, light + soft); q.addColorStop(0, ink); q.addColorStop(.12, ink); q.addColorStop(.5, '#f2f2f7'); q.addColorStop(.62, 'rgba(242,242,247,.7)'); q.addColorStop(1, 'rgba(242,242,247,0)');
              c.fillStyle = ink; c.fillRect(x, 0, bw, clamp(light - soft + 1, 0, foot)); c.fillStyle = q; c.fillRect(x - .5, Math.max(light - soft, 0), bw + 1, Math.max(0, Math.min(light + soft, foot) - Math.max(light - soft, 0)));
            }
          } else { c.fillStyle = ink; bar(mix(x, l, along), mix(0, L.y, down), mix(bw, r - l, along), mix(foot, L.h, down), mix(0, L.h / 2, along)); }
        }
        const up = ease(p, .47 + late, .57 + late), [dd, amount, dt] = figures[g]; dd.style.opacity = dt.style.opacity = up;
        const text = Math.round(amount * up) + (g ? ' g' : ''); if (dd.textContent !== text) dd.textContent = text;
      });
      title.style.opacity = ease(p, .5, .58);
    }
  };
});


/** Dots never sit on words: how large one may be here, from 0 on the words or beside them to 1 well clear of them. */
function clearing(canvas, ...words) {
  const o = canvas.getBoundingClientRect(), boxes = words.flatMap(e => {
    const r = document.createRange(); r.selectNodeContents(e);
    const lines = [...r.getClientRects()].filter(b => b.width > 1);
    return (lines.length && !('box' in e.dataset) ? lines : [e.getBoundingClientRect()]).map(b => [b.left - o.left, b.top - o.top, b.right - o.left, b.bottom - o.top]);
  });
  return (x, y) => { let k = 1; for (const b of boxes) k = Math.min(k, clamp((Math.hypot(Math.max(b[0] - x, x - b[2], 0), Math.max(b[1] - y, y - b[3], 0)) - 12) / 46)); return k; };
}

/** The app's wave of dots. `line` is its height at x, `thick` how far it reaches, `there` how much of it there is. With two, they weave: `over(x)` says which one is
    in front, and the one behind stops a little short of it, so each stays its own colour all the way. */
function waves(dots, w, h, pitch, list, clear, over = () => 0) {
  for (let x = 0; x <= w + pitch; x += pitch) {
    const [front, back] = [over(x), 1 - over(x)], at = list.map(l => { const slope = (l.line(x + 4) - l.line(x - 4)) / 8; return { mid: l.line(x), reach: l.thick * Math.sqrt(1 + slope * slope), there: l.there ? l.there(x) : 1 }; });
    const strength = (l, y) => l && l.there > .01 ? Math.exp(-(((y - l.mid) / l.reach) ** 2) * 1.6) * l.there : 0;
    for (let y = 0; y <= h + pitch; y += pitch) {
      const a = strength(at[front], y), b = strength(at[back], y) * (1 - ease(a, .12, .62)), v = Math.max(a, b);
      if (v < .03) continue;
      const room = clear(x, y); if (!room) continue;
      dots.dot(x, y, pitch * .45 * v ** .75 * room, a >= b ? front : back, .3 + .7 * v);
    }
  }
}
scene('wave', el => {
  const dots = new Dots($('canvas', el), ['#e5e5ea', '#e5e5ea', '#e5e5ea']);
  let clear = null;
  return { sized() { clear = clearing($('canvas', el), $('h2', el)); }, draw(p, t, step, { w, h, k }) { const n = w < 760, a = h * (n ? .045 : .06), l = w * (n ? .2 : .135); waves(dots, w, h, n ? 11 : 14, [{ thick: h * (n ? .09 : .11), line: x => h * (n ? .23 : .24) + a * Math.sin(x / l - t * .5 + 1) + a * .5 * Math.sin(x / l / 1.9 - t * .27) }], clear); dots.show(w, h, k); } };
});


scene('join', el => {
  const dots = new Dots($('canvas', el), [INK]); let clear = null, meet = 0;
  return {
    sized() { const o = $('canvas', el).getBoundingClientRect(), b = $('.phone', el).getBoundingClientRect(); const bar = $('.chapters'), head = $('header'); bar.style.position = 'relative'; head.style.position = 'absolute'; /* where they sit at the top, even when measured further down */ clear = clearing($('canvas', el), ...$$('h1 span', el), $('.lead', el), $('.soon', el), $('header .home'), $('header nav a'), ...$$('a', bar)); const foot = bar.getBoundingClientRect().bottom - o.top; bar.style.position = head.style.position = ''; meet = { x: b.left - o.left + b.width / 2, y: b.top - o.top + b.height * .5, climb: Math.max(b.width * .8, 240), top: $('.duo', el).offsetWidth ? ($('.duo', el).getBoundingClientRect().top - o.top + foot) / 2 : 0 }; },
    draw(p, t, step, { w, h, k }) {
      const n = w < 760, pitch = n ? 11 : 15, far = live ? mix(-.4, 1.4, ease(t, .1, 2.6)) * w : 9 * w, there = x => ease(far - x, 0, w * .4);
      const low = n ? meet.y : h * .955, high = n ? meet.y : meet.top || h * .3, line = x => mix(low, high, n ? 0 : ease(x, w * .24, w * 1.04)) + (n ? 10 : 16) * Math.sin(x / (n ? 110 : 210) - t * .28);
      waves(dots, w, h, pitch, [{ thick: n ? 17 : 24, line, there }], clear);
      dots.show(w, h, k);
    }
  };
});


scene('weight', el => {
  const { mornings, trend } = CONTO, last = mornings.at(-1), prior = mornings.at(-2), balls = $$('.ball', el);
  $('b', balls[0]).textContent = prior[1].toFixed(1); $('b', balls[1]).textContent = last[1].toFixed(1);
  let area = null;
  return {
    sized(w, h) {
      const steps = $('.steps', el), foot = steps.offsetTop, n = w < 760, edge = parseFloat(getComputedStyle(steps).paddingLeft), tall = Math.min(foot - (n ? 120 : 130), n ? 330 : 320); area = { foot, x: edge + 8, w: w - 2 * edge - 16, y: foot - tall - (n ? 34 : 44), h: tall };
    },
    draw(p, t, step, s) {
      steps(el, p > .52 ? 1 : 0);
      const c = flat(s), { w, h } = s, n = w < 760, days = last[0], lo = 176.7, hi = 180.3, place = (d, lb) => [area.x + area.w * d / days, area.y + area.h * (hi - lb) / (hi - lo)];
      const small = n ? 6 : 8, one = ease(p, .02, .24), many = p => ease(p, .4, .56), k = many(p);
      const big = Math.min(w * .36, area.h * .56), mid = Math.min(w * .22, area.h * .4), cy = area.y + area.h * .5;
      const spots = [[mix(n ? w * .5 : area.x + big, n ? w * .29 : area.x + mid, one), mix(cy, cy + area.h * (n ? .2 : .08), one), mix(big, mid, one)], [n ? w * .7 : area.x + mid * 3.3, cy - area.h * (n ? .2 : .08), mid * ease(p, .1, .26)]];
      c.fillStyle = '#8e8e93';
      [prior, last].forEach((m, i) => {
        const [x, y] = place(...m), b = spots[i], at = [mix(b[0], x, k), mix(b[1], y, k), mix(b[2], small, k)]; if (at[2] <= 0) return;
        c.beginPath(); c.arc(...at, 0, 7); c.fill();
        balls[i].style.opacity = live ? (1 - ease(k, 0, .25)) * (i ? ease(p, .18, .27) : 1) : 0; balls[i].style.transform = `translate(${at[0]}px, ${at[1]}px) scale(${at[2] / 100})`;
      });
      mornings.slice(0, -2).forEach((m, i) => { const [x, y] = place(...m), g = settle(p, .5 + noise(i) * .1, .6 + noise(i) * .1); if (!g) return; c.beginPath(); c.arc(x, y, small * g, 0, 7); c.fill(); });
      const drawn = ease(p, .62, .88); if (drawn <= 0) return;
      c.strokeStyle = '#000'; c.lineWidth = n ? 5 : 7; c.lineCap = c.lineJoin = 'round'; c.beginPath();
      const far = drawn * (trend.length - 1);
      for (let i = 0; i <= Math.floor(far); i++) c.lineTo(...place(i / 2, trend[i]));
      if (far % 1) { const i = Math.floor(far); c.lineTo(...place(far / 2, mix(trend[i], trend[i + 1], far % 1))); }
      c.stroke();
    }
  };
});


scene('muscles', el => {
  const m = CONTO.muscles, top = 12, foot = 124; let clear = null;
  return {
    sized() { clear = clearing($('canvas', el), $('h2', el), $('.words p', el)); },
    draw(p, t, step, s) {
      const c = flat(s), { w, h } = s, n = w < 760, edge = parseFloat(getComputedStyle($('.words', el)).paddingLeft), k = n ? w * .92 / m.width : Math.min(w * .4 / 74, (h - 190) / (foot - top)), x = n ? w / 2 : w - edge - m.width * k * .5, y = n ? 78 - top * k : (h + 52 - (foot - top) * k) / 2 - top * k, last = foot;
      for (const [dx, dy, size, red] of m.dots) {
        const end = clamp((last - dy) / 9); if (!end || dy < top - 14) continue;
        const g = live ? ease(p, .2 + (last - dy) / 420 + noise(dx, dy) * .06, .36 + (last - dy) / 420 + noise(dx, dy) * .06) : 1, q = red * g, r = m.step * (.2 + .29 * q) * size * k * end, px = x + (dx - m.width / 2) * k, py = y + dy * k;
        if (!clear(px, py)) continue;
        c.fillStyle = `rgba(0,0,0,${.2 * (1 - q)})`; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill();
        if (q > .03) { c.fillStyle = `rgba(234,42,42,${Math.min(1, .1 + 1.05 * q)})`; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill(); }
      }
    }
  };
});


scene('figures', el => {
  const dots = new Dots($('canvas', el), [RED, '#000000', RED]), names = el.dataset.names.split(','); let some = [];
  figures().then(list => { some = names.map(n => list.find(f => f.name === n)); wake(); }).catch(() => { /* the wall says so */ });
  // Where the head is as a movement starts: what a column lines up on.
  const head = f => { const body = f.cells.filter(c => c.s[0] > .05), top = Math.min(...body.map(c => c.y)), its = body.filter(c => c.y < top + 12); return its.reduce((n, c) => n + c.x, 0) / its.length; };
  return {
    draw(p, t, step, { w, h, k }) {
      // A tall tile holds four, two by two. A wide one holds the first three in a row.
      const gap = 14, high = f => f.box[3] - f.box[1], put = []; let long = -gap, tall = 0;
      if (h > w * .95 && some.length > 3) {
        const top = Math.max(...some.slice(0, 2).map(high));
        for (const i of [0, 1]) {
          const pair = [some[i], some[i + 2]], left = Math.max(...pair.map(f => head(f) - f.box[0])), right = Math.max(...pair.map(f => f.box[2] - head(f)));
          pair.forEach((f, n) => put.push({ f, x: long + gap + left - (head(f) - f.box[0]), floor: n ? tall : top })); long += gap + left + right;
          if (!i) { tall = top + gap * 1.4 + Math.max(...some.slice(2, 4).map(high)); put[1].floor = tall; }
        }
      } else for (const f of some.slice(0, 3)) { put.push({ f, x: long + gap }); long += gap + f.box[2] - f.box[0]; tall = Math.max(tall, high(f)); }
      const size = some.length ? Math.min(w * .86 / long, h * .76 / tall) : 1, x0 = (w - size * long) / 2, y0 = (h - size * tall) / 2;
      for (const { f, x, floor = tall } of put) {
        const m = live ? moment(f, t - some.indexOf(f) * .5 + 34) : f.still, i = Math.floor(m) % f.frames, j = f.loop ? (i + 1) % f.frames : Math.min(i + 1, f.frames - 1), u = m - Math.floor(m);
        for (const c of f.cells) { const v = c.s[i] + (c.s[j] - c.s[i]) * u; if (Math.abs(v) >= .05) dots.dot(x0 + (x + c.x - f.box[0]) * size, y0 + (floor + c.y - f.box[3]) * size, f.step * .47 * size * Math.abs(v), v > 0 ? 0 : 1); }
      }
      dots.show(w, h, k);
    }
  };
});


scene('choose', el => {
  const dots = new Dots($('canvas', el), [RED, GREEN, RED]), inputs = $$('input', el); let off = 0, gone = 'nutrition', clear = null;
  const set = () => {
    const none = inputs.find(i => !i.checked); if (none) gone = none.name;
    inputs.forEach(i => { if (none && i !== none) i.checked = true; i.disabled = !!none && i !== none; });
    el.classList.toggle('off', !!none); el.dataset.off = none ? none.name : ''; wake();
  };
  inputs.forEach(i => i.addEventListener('change', set)); set();   // a browser can remember them
  return {
    sized() { clear = clearing($('canvas', el), $('h2', el), ...$$('.switch span, .switch i, .both', el)); },
    draw(p, t, step, s) {
      const { w, h, k } = s, n = w < 760, pitch = n ? 11 : 15, to = inputs.some(i => !i.checked) ? 1 : 0; off = live ? off + clamp(to - off, -step / 1.25, step / 1.25) : to;
      const left = ease(off, 0, .62), flood = ease(off, .22, 1), phone = $('.phone', el), y = n ? phone.offsetTop + phone.offsetHeight * .22 : h * .84, edge = mix(-w * .4, w, left);
      const q = n ? .5 : 1, turn = x => x / (176 * q) + 1.05 * Math.sin(x / (400 * q) - t * .19 + 1) + .5 - t * .42, apart = x => 128 * q * (1 + .2 * Math.sin(x / (310 * q) + t * .16)) * Math.sin(turn(x)), swell = x => y + 34 * q * Math.sin(x / (390 * q) - t * .3 + 2);
      const leaving = x => ease(x, edge, edge + w * .4), there = name => left && gone === name ? leaving : null;
      waves(dots, w, h, pitch, [{ thick: 46 * q, line: x => swell(x) - .7 * apart(x) + 8 * q * Math.sin(x / (150 * q) - t * .6), there: there('training') }, { thick: 40 * q, line: x => swell(x) + .42 * apart(x), there: there('nutrition') }], clear, x => Math.cos(turn(x)) > 0 ? 0 : 1);
      if (flood > 0) {
        const at = $(`input[name=${gone}] + i`, el).getBoundingClientRect(), box = s.canvas.getBoundingClientRect(), cx = at.left - box.left + at.width * .3, cy = at.top - box.top + at.height / 2, far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)), ink = gone === 'training' ? 1 : 0;
        for (let x = 0; x <= w + pitch; x += pitch) for (let yy = 0; yy <= h + pitch; yy += pitch) { const r = pitch * .76 * ease(flood * 1.55 - Math.hypot(x - cx, yy - cy) / far * .75, .02, .5); if (r > .4) dots.dot(x, yy, r, ink); }
      }
      dots.show(w, h, k);
    }
  };
});


{
  const bar = $('.chapters'), head = $('header'), links = $$('a', bar), parts = links.map(a => $(a.getAttribute('href')));
  const dim = $$('.black, .insight'), reds = $$('.wall, .end'), top = $('meta[name=theme-color]');
  const mark = () => {
    const under = s => { const r = s.getBoundingClientRect(); return r.top < 30 && r.bottom > 30; }, dark = dim.some(under), red = reds.some(under), high = bar.getBoundingClientRect().top > 0 || scrollY < 8;
    for (const b of [bar, head]) { b.classList.toggle('dark', dark); b.classList.toggle('red', red); }
    bar.classList.toggle('top', high);
    const tint = high ? '#f2f2f7' : dark ? '#1c1c1e' : red ? RED : '#ffffff'; if (top.content !== tint) top.content = document.body.style.backgroundColor = tint;
    const now = parts.findLastIndex(p => p.getBoundingClientRect().top < innerHeight * .4);
    links.forEach((a, i) => { if (a.classList.toggle('on', i === now) && bar.dataset.now !== String(i)) { bar.dataset.now = i; bar.scrollTo({ left: a.offsetLeft - bar.clientWidth / 2 + a.offsetWidth / 2, behavior: live ? 'smooth' : 'auto' }); } });
  };
  addEventListener('scroll', mark, { passive: true }); mark();
}


if (live) {
  const lines = $$('.free li + li');
  const o = new IntersectionObserver(list => list.forEach(e => e.target.classList.toggle('on', e.isIntersecting)), { rootMargin: '-49.9% 0px -50% 0px' }); lines.forEach(l => o.observe(l));
}


scene('end', el => {
  const dots = new Dots($('canvas', el), ['#ffffff', '#000000', '#ffffff']); let run = null;
  figures().then(list => { run = list.find(f => f.name === 'Running'); wake(); }).catch(() => { /* the wall says so */ });
  return {
    draw(p, t, step, { w, h, k }) {
      if (!run || !w) return;
      const [x0, y0, x1, y1] = run.box, size = h * .86 / (y1 - y0), m = live ? moment(run, t) : run.still, i = Math.floor(m) % run.frames, j = (i + 1) % run.frames, u = m - Math.floor(m);
      for (const c of run.cells) { const v = c.s[i] + (c.s[j] - c.s[i]) * u; if (Math.abs(v) >= .05) dots.dot(w / 2 + (c.x - (x0 + x1) / 2) * size, h / 2 + (c.y - (y0 + y1) / 2) * size, run.step * .47 * size * Math.abs(v), v > 0 ? 0 : 1); }
      dots.show(w, h, k);
    }
  };
});

if (!live) for (const s of scenes) s.on = true;


/* What only the new page has: the small part of Conto you can use. */
{
  const el = $('.try'), scr = $('.scr', el), tip = $('.tip', el), film = $('video', el), next = $('.next', el), picks = $$('.picks button', el), buttons = $$('button', scr);
  const lbs = [190, 195, 200, 205, 210, 215], reps = [3, 4, 5, 6, 7, 8], now = { mode: 'set', at: 'set3', w: 2, r: 2, plates: false, adding: false, food: '' };
  const can = () => now.adding ? ['shut', !now.food.includes('s') && 'pick'] : now.mode === 'food' ? ['add', !now.food.includes('r') && 'rice', !now.food.includes('s') && 'shake', now.food && 'undo'] : now.plates ? ['close'] : now.at === 'rest3' ? ['skip'] : now.at === 'rest4' ? [] : [now.w && 'lb-', now.w < 5 && 'lb+', now.r && 'reps-', now.r < 5 && 'reps+', 'plates', 'complete'];
  const says = {
    set3: 'Tap + to go heavier. Then tap Complete set.', plates: 'That’s how to load the bar. Tap\u00a0× to go back.', rest3: 'Rest started by itself. Tap Skip if you’re ready.', set4: 'It kept your numbers. One more set.', rest4: 'Squats are done, and deadlifts are up next. The rest is in the app.',
    food: 'Tap + beside the rice. The big + has everything else.', adding: 'Tap + beside the shake to log it.', 'food-r': '1,464 calories. Wrong one? The arrow takes it back.', 'food-s': '1,339 calories. Wrong one? The arrow takes it back.', 'food-rs': 'Two taps, and lunch is logged.', 'food-sr': 'Two taps, and lunch is logged.'
  };
  const say = text => { if (tip.textContent !== text) tip.textContent = text; };
  // One screen gives way to the next with never a gap between them, or the workout underneath would show through.
  const shots = $$('img[data-on]', scr); let shown = null, turn = 0, after = 0; const strips = []; let ready = false;
  const load = i => { if (i.dataset.src) { i.src = i.dataset.src; delete i.dataset.src; } return i.decode().catch(() => { /* it appears when it arrives */ }); };
  const set = (i, to, soft) => { i.style.transition = soft ? '' : 'none'; if (soft) void i.offsetWidth; i.style.opacity = to; };
  const change = (to, rest) => {
    const from = shown; clearTimeout(after); rest(); if (to === from) return; shown = to;
    for (const i of shots) if (i !== from && i !== to) set(i, 0);
    if (from && to && live && now.mode === 'food' && from.dataset.on.startsWith('food')) {
      set(from, 1);
      if (from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING) { set(to, 0); set(to, 1, true); after = setTimeout(() => { set(to, 1); set(from, 0); }, 260); }
      else { set(to, 1); set(from, 0, true); }
    } else { if (to) set(to, 1); if (from) set(from, 0); }
    scr.style.background = to ? '#f2f2f7' : '';
  };
  const show = () => {
    const at = now.mode === 'food' ? 'food' + (now.food && '-' + now.food) : now.at, plain = at.startsWith('set'), to = shots.find(i => i.dataset.on === at) ?? null, id = ++turn;
    const rest = () => {
      if (at === 'rest3' && live) { film.style.display = 'block'; film.currentTime = 0; film.style.opacity = 0; film.play().then(() => { if (now.at === 'rest3' && now.mode === 'set') film.style.opacity = 1; }).catch(() => { /* the picture stays */ }); } else { film.pause(); film.style.opacity = 0; film.style.display = ''; }
      for (const [name, i] of [['.lb', now.w], ['.reps', now.r], ['.line', now.w], ['.sheet', now.w]]) { const e = $(name, scr); e.style.setProperty('--i', i); if (name !== '.sheet') e.style.visibility = plain && (ready || i !== 2) ? '' : 'hidden'; /* until the numbers' own pictures are here, the screen's 200 lb and 5 show */ }
      next.textContent = `${lbs[now.w]} lb × ${reps[now.r]}`; next.style.display = at === 'rest3' && (now.w !== 2 || now.r !== 2) ? 'grid' : '';
    };
    if (to) load(to).then(() => { if (id === turn) change(to, rest); }); else change(null, rest);
    scr.classList.toggle('plates', now.plates); scr.classList.toggle('adding', now.adding);
    const list = can(); for (const b of buttons) b.classList.toggle('can', list.includes(b.dataset.do));
    for (const b of picks) b.setAttribute('aria-pressed', b.dataset.mode === now.mode);
    say(now.adding && now.food.includes('s') ? 'Everything you eat, in one place. Tap\u00a0× to go back.' : says[now.plates ? 'plates' : now.adding ? 'adding' : at]);
  };
  let timer = 0;
  const point = () => { scr.classList.remove('show'); void scr.offsetWidth; scr.classList.add('show'); clearTimeout(timer); timer = setTimeout(() => scr.classList.remove('show'), 1500); };
  const start = mode => { Object.assign(now, { mode, at: 'set3', w: 2, r: 2, plates: false, adding: false, food: '' }); show(); };
  const does = {
    'lb-': () => now.w--, 'lb+': () => now.w++, 'reps-': () => now.r--, 'reps+': () => now.r++, plates: () => now.plates = true, close: () => now.plates = false,
    complete: () => now.at = now.at === 'set3' ? 'rest3' : 'rest4', skip: () => now.at = 'set4', add: () => now.adding = true, shut: () => now.adding = false, pick: () => { now.food += 's'; now.adding = false; }, rice: () => now.food += 'r', shake: () => now.food += 's', undo: () => now.food = now.food.slice(0, -1)
  };
  scr.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) { does[b.dataset.do](); show(); if (b.dataset.do.startsWith('lb')) say('The plates changed too. Tap them for a closer look.'); if (b.dataset.do === 'undo' && !now.food) say('Gone. Nothing logged by mistake.'); }
    else if (now.at === 'rest4' && now.mode === 'set') start('set');
    else if (now.plates) { now.plates = false; show(); } else point();
  });
  for (const b of picks) b.addEventListener('click', () => { start(b.dataset.mode); point(); });
  film.addEventListener('ended', () => { if (now.at === 'rest3') { now.at = 'set4'; show(); say('Rest is over. One more set.'); } });
  show(); new IntersectionObserver((list, o) => { if (list.some(e => e.isIntersecting)) { film.preload = 'auto'; point(); o.disconnect(); } }, { threshold: .6 }).observe(scr);
  new IntersectionObserver((list, o) => { if (list.some(e => e.isIntersecting)) { shots.forEach(load); strips.push(...['n-lb', 'n-reps', 'n-line', 'n-sheet', 'n-add'].map(n => { const i = new Image(); i.src = `media/${n}.avif`; return i; })); Promise.all(strips.map(i => i.decode())).then(() => { ready = true; if (now.mode === 'set' && now.at.startsWith('set')) for (const e of $$('.n', scr)) e.style.visibility = ''; }).catch(() => { /* they come with the first tap */ }); o.disconnect(); } }, { rootMargin: '100% 0px' }).observe(scr);
}


scene('month', el => {
  const dots = new Dots($('canvas', el), ['#ffffff']); let foot = 0;
  return {
    sized() { foot = $('ul', el).offsetTop; },
    draw(p, t, step, { w, h, k }) {
      const n = w < 480, pitch = n ? 11 : 14, mid = foot * .56, swing = foot * .2, line = x => mid + swing * Math.sin(x / w * 5.4 - t * .32 - .6) + swing * .16 * Math.sin(x / w * 12 + t * .5);
      waves(dots, w, foot, pitch, [{ thick: foot * (n ? .17 : .16), line }], () => 1); dots.show(w, h, k);
    }
  };
});
