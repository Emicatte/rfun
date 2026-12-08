// Ring Shift: a one-button arcade game. Original work for the Rfun catalog.
// Runs in a sandboxed iframe (opaque origin). The only channel to the portal is postMessage:
//   game → parent  { type: "rworld:score", game: "ring-shift", best }
//   game → parent  { type: "rworld:input" } (someone played; at most every 2 s)
//   parent → game  { type: "rworld:init", best }
//   parent → game  { type: "rworld:pause" } / { type: "rworld:resume" } (metered play time)
(() => {
  "use strict";
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const C = { bg: "#08090c", ring: "rgba(243,241,234,0.14)", ringOn: "rgba(243,241,234,0.34)", paper: "#f3f1ea", mute: "#a1a4ad", volt: "#d6ff3f", rock: "#ff6b5b", rockDark: "#7a2e27" };

  let W = 0, H = 0, DPR = 1, R1 = 0, R2 = 0;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const m = Math.min(W, H);
    R1 = m * 0.22; R2 = m * 0.4;
    buildStars();
  }
  // Static star field, drawn once per resize.
  const stars = document.createElement("canvas");
  function buildStars() {
    stars.width = canvas.width; stars.height = canvas.height;
    const s = stars.getContext("2d");
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const n = Math.round((W * H) / 2600);
    for (let i = 0; i < n; i++) {
      const x = rnd() * stars.width, y = rnd() * stars.height, r = (rnd() < 0.9 ? 0.6 : 1.3) * DPR;
      s.fillStyle = `rgba(243,241,234,${0.08 + rnd() * 0.32})`;
      s.beginPath(); s.arc(x, y, r, 0, Math.PI * 2); s.fill();
    }
  }
  window.addEventListener("resize", resize);
  resize();

  let best = 0;
  try { best = Number(localStorage.getItem("ring-shift-best")) || 0; } catch { /* sandboxed: the portal keeps it */ }
  // held: the portal paused the game (play time is metered); only the portal can resume it.
  let held = false;
  window.addEventListener("message", (e) => {
    if (e.source !== window.parent || !e.data) return;
    if (e.data.type === "rworld:pause") { held = true; if (state === "play") state = "pause"; return; }
    if (e.data.type === "rworld:resume") { held = false; return; }
    if (e.data.type !== "rworld:init") return;
    const b = Number(e.data.best);
    if (Number.isFinite(b) && b > best) best = Math.floor(b);
  });
  function saveBest() {
    try { localStorage.setItem("ring-shift-best", String(best)); } catch { /* ignore */ }
    if (window.parent !== window) window.parent.postMessage({ type: "rworld:score", game: "ring-shift", best }, "*");
  }

  // ---- state
  let state = "title"; // title | play | pause | over
  let angle, ring, ringT, speed, t, score, mult, items, nextSpawn, shake, particles, flash, lastPassScore;
  function reset() {
    angle = -Math.PI / 2; ring = 1; ringT = 1; speed = 1.35; t = 0; score = 0; mult = 1;
    items = []; nextSpawn = angle + 1.6; shake = 0; particles = []; flash = 0; lastPassScore = 0;
  }
  reset();

  const TAU = Math.PI * 2;
  const radiusOf = (k) => R1 + (R2 - R1) * k;

  function spawn() {
    // Always leave a free ring at each spot, and enough angular room to switch in time.
    const gap = Math.max(0.52, 1.05 - t * 0.006) + Math.random() * 0.45;
    nextSpawn += gap;
    const r = Math.random() < 0.5 ? 0 : 1;
    items.push({ a: nextSpawn, ring: r, kind: "rock", w: 0.16 + Math.random() * 0.08, passed: false });
    if (Math.random() < 0.5) items.push({ a: nextSpawn + gap * 0.5, ring: Math.random() < 0.5 ? 0 : 1, kind: "spark", w: 0.06, passed: false });
  }

  function burst(x, y, color, n) {
    if (reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = 40 + Math.random() * 160;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, c: color });
    }
  }

  function press() {
    if (held) return;
    if (state === "title" || state === "over") { reset(); state = "play"; return; }
    if (state === "pause") { state = "play"; return; }
    ring = ring === 1 ? 0 : 1;
  }
  // Someone is playing: the portal pauses a metered game nobody plays (at most one report every 2 s).
  let inputAt = -Infinity;
  const reportInput = () => {
    const now = performance.now();
    if (window.parent === window || now - inputAt < 2000) return;
    inputAt = now;
    window.parent.postMessage({ type: "rworld:input" }, "*");
  };
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, reportInput, true);
  canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); canvas.focus(); press(); });
  window.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    if (e.code === "Space" || e.code === "Enter" || e.code === "ArrowUp" || e.code === "ArrowDown") { e.preventDefault(); press(); }
    else if ((e.code === "KeyP" || e.code === "Escape") && state === "play") state = "pause";
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play") state = "pause"; });

  function update(dt) {
    if (state !== "play") { updateParticles(dt); return; }
    t += dt;
    speed = Math.min(3.3, 1.35 + t * 0.035);
    angle += speed * dt;
    ringT += (ring - ringT) * Math.min(1, dt * 22);
    while (nextSpawn < angle + Math.PI * 1.15) spawn();

    const pr = radiusOf(ringT);
    const px = W / 2 + Math.cos(angle) * pr, py = H / 2 + Math.sin(angle) * pr;
    for (const it of items) {
      if (it.passed) continue;
      const d = angle - it.a;
      const onRing = Math.abs(ringT - it.ring) < 0.35;
      const reach = it.w / 2 + 12 / radiusOf(it.ring);
      if (Math.abs(d) < reach && onRing) {
        if (it.kind === "spark") {
          it.passed = true; it.hit = true; mult = Math.min(5, mult + 1); score += 5 * mult;
          burst(px, py, C.volt, 18);
        } else {
          state = "over"; shake = reduced ? 0 : 14; flash = 1;
          burst(px, py, C.rock, 40);
          if (score > best) { best = score; saveBest(); }
          return;
        }
      } else if (d > reach) {
        it.passed = true;
        if (it.kind === "rock") score += mult;
        else if (!it.hit) mult = 1; // missed spark: multiplier resets
      }
    }
    items = items.filter((it) => angle - it.a < 1.2);
    updateParticles(dt);
  }
  function updateParticles(dt) {
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; }
    particles = particles.filter((p) => p.life > 0);
    shake *= 0.88; flash *= 0.9;
  }

  function arc(r, a0, a1, color, width) {
    ctx.beginPath(); ctx.arc(W / 2, H / 2, r, a0, a1); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }

  function draw(now) {
    ctx.save();
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(stars, 0, 0, W, H);
    if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    const cx = W / 2, cy = H / 2;

    // core
    const pulse = reduced ? 0 : Math.sin(now / 420) * 0.08;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R1 * 0.75);
    g.addColorStop(0, "rgba(214,255,63,0.95)"); g.addColorStop(0.35, "rgba(214,255,63,0.35)"); g.addColorStop(1, "rgba(214,255,63,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R1 * (0.75 + pulse), 0, TAU); ctx.fill();
    ctx.fillStyle = C.volt; ctx.beginPath(); ctx.arc(cx, cy, R1 * 0.16, 0, TAU); ctx.fill();

    // rings
    arc(R1, 0, TAU, ring === 0 && state === "play" ? C.ringOn : C.ring, 2.5);
    arc(R2, 0, TAU, ring === 1 && state === "play" ? C.ringOn : C.ring, 2.5);

    // items
    for (const it of items) {
      const r = radiusOf(it.ring);
      if (it.kind === "rock") {
        arc(r, it.a - it.w / 2, it.a + it.w / 2, it.passed ? C.rockDark : C.rock, 18);
      } else if (!it.hit) {
        const x = cx + Math.cos(it.a) * r, y = cy + Math.sin(it.a) * r, s = 9;
        ctx.save(); ctx.translate(x, y); ctx.rotate(now / 300);
        ctx.fillStyle = C.volt; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
      }
    }

    // ship + trail
    if (state !== "over") {
      const pr = radiusOf(ringT);
      for (let i = 10; i >= 1; i--) {
        const a = angle - i * 0.035, rr = radiusOf(ringT);
        ctx.fillStyle = `rgba(243,241,234,${0.05 * (10 - i) / 10 + 0.02})`;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 7 - i * 0.45, 0, TAU); ctx.fill();
      }
      const x = cx + Math.cos(angle) * pr, y = cy + Math.sin(angle) * pr;
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2);
      ctx.shadowColor = "rgba(243,241,234,0.7)"; ctx.shadowBlur = 14;
      ctx.fillStyle = C.paper; ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-10, 10); ctx.lineTo(-5, 0); ctx.lineTo(-10, -10); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    for (const p of particles) { ctx.globalAlpha = Math.max(0, p.life * 1.6); ctx.fillStyle = p.c; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (flash > 0.02) { ctx.fillStyle = `rgba(255,107,91,${flash * 0.25})`; ctx.fillRect(0, 0, W, H); }

    // HUD
    const pad = Math.max(16, W * 0.03);
    ctx.fillStyle = C.paper; ctx.font = `800 ${Math.round(Math.max(22, W * 0.028))}px system-ui, sans-serif`; ctx.textBaseline = "top";
    ctx.textAlign = "left"; ctx.fillText(String(score), pad, pad);
    ctx.font = `600 ${Math.round(Math.max(13, W * 0.013))}px system-ui, sans-serif`; ctx.fillStyle = mult > 1 ? C.volt : C.mute;
    ctx.fillText(`× ${mult}`, pad, pad + Math.max(28, W * 0.034));
    ctx.textAlign = "right"; ctx.fillStyle = C.mute; ctx.fillText(`Best ${best}`, W - pad, pad);

    if (state !== "play") {
      ctx.fillStyle = "rgba(8,9,12,0.55)"; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = C.paper;
      const big = Math.round(Math.max(28, Math.min(W, H) * 0.075));
      const small = Math.round(Math.max(14, Math.min(W, H) * 0.028));
      const title = state === "title" ? "Ring Shift" : state === "pause" ? "Paused" : `${score}`;
      ctx.font = `800 ${big}px system-ui, sans-serif`; ctx.fillText(title, W / 2, H / 2 - big * 0.4);
      ctx.font = `500 ${small}px system-ui, sans-serif`; ctx.fillStyle = C.mute;
      const sub = state === "title" ? "Tap, click or press Space to switch rings" : state === "pause" ? "Tap to resume" : score >= best && score > 0 ? "New best. Tap to go again" : "Tap to go again";
      ctx.fillText(sub, W / 2, H / 2 + big * 0.55);
      if (state === "title") { ctx.fillStyle = C.volt; ctx.fillText("Dodge the red. Catch the sparks.", W / 2, H / 2 + big * 0.55 + small * 1.8); }
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw(now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  canvas.focus();
})();
