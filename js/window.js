/* =========================================================
   🪟 통유리 응접실 (비멍) — window.js  (v2.0)
   화면 전체를 가득 채운 통유리 창(window-view) 위에
   쏟아지는 비 · 흐르는 물방울 · 반짝이는 호수 마을 불빛 · 손가락 김 닦기
   ※ 좌표계 = window-view.webp 그림 좌표(756×1344) 그대로
   ========================================================= */
(function(){
  'use strict';
  const LC = window.LC;
  const IMG_W = 756, IMG_H = 1344;
  const CROP_Y = 110;                   // (v1 크롭 기준) 김 닦기 판정 영역 계산용

  const LEVELS = {
    drizzle:  { name: '보슬비', count: 20, drops: 14, ripples: 5, wind: 16, spd: 0.65 },
    downpour: { name: '장대비', count: 74, drops: 26, ripples: 11, wind: 26, spd: 1.0 },
    storm:    { name: '폭우', count: 158, drops: 42, ripples: 20, wind: 48, spd: 1.35 }
  };

  const S = {
    level: LC.store.get('rainLevel', 'downpour'),
    fogReady: false,
    cleared: 0,
    clearedCheered: false,
    twinkleBoost: 0,
    wiping: false
  };

  let canvas, ctx, fogCanvas, fogCtx, glassPath;
  let active = false, raf = 0, lastT = 0;
  let streaks = [], beads = [], slideDrops = [], ripples = [], sparks = [];
  let lights = [], lastWipeSound = 0, lastWipePos = null, lastWipeAt = 0;
  let view = { w: 0, h: 0, dpr: 1, scale: 1, offX: 0, offY: 0 };

  function rnd(a, b){ return a + Math.random() * (b - a); }

  /* 유리창 모양 (window-view.webp 그림 좌표: 아치형 통유리) */
  function buildGlassPath(){
    glassPath = new Path2D();
    glassPath.moveTo(136, 1032 + CROP_Y);
    glassPath.lineTo(136, 152 + CROP_Y);
    glassPath.quadraticCurveTo(388, -72 + CROP_Y, 640, 152 + CROP_Y);
    glassPath.lineTo(640, 1032 + CROP_Y);
    glassPath.closePath();
  }

  function buildLights(){
    // 벨라지오 마을 불빛 (멀리 반대편 기슭) — 그림 좌표
    lights = [];
    for(let i = 0; i < 40; i++){
      const t = i / 39;
      const x = 386 + t * 252 + rnd(-6, 6);
      const baseY = 588 + CROP_Y + Math.sin(t * Math.PI) * 14 + rnd(-9, 9);
      lights.push({ x, y: baseY + rnd(0, 26), r: rnd(1.6, 3.4), ph: rnd(0, 6.28), sp: rnd(0.7, 1.9), warm: Math.random() > 0.22 });
    }
  }

  function resetRainObjects(){
    const Lv = LEVELS[S.level];
    streaks = [];
    for(let i = 0; i < Lv.count; i++) streaks.push(newStreak(true));
    slideDrops = [];
    for(let i = 0; i < Lv.drops; i++) slideDrops.push(newSlideDrop(true));
    beads = [];
    for(let i = 0; i < 46; i++){
      beads.push({ x: rnd(150, 626), y: rnd(170, 1120), r: rnd(1.2, 3.6), a: rnd(0.18, 0.5) });
    }
    ripples = [];
  }
  function newStreak(init){
    const Lv = LEVELS[S.level];
    return {
      x: rnd(120, 660),
      y: init ? rnd(120, 1140) : rnd(-120, -10) + 120,
      len: rnd(26, 64) * (S.level === 'storm' ? 1.3 : 1),
      spd: rnd(520, 980) * Lv.spd,
      w: rnd(0.9, 2.1),
      a: rnd(0.20, 0.52),
      wind: Lv.wind * rnd(0.7, 1.2)
    };
  }
  function newSlideDrop(init){
    return {
      x: rnd(158, 618),
      y: init ? rnd(170, 1100) : rnd(-40, 120) + 110,
      r: rnd(2.8, 5.6),
      vy: rnd(22, 62) * (S.level === 'storm' ? 1.5 : S.level === 'drizzle' ? 0.7 : 1),
      hold: rnd(0, 1.4),
      wob: rnd(0, 6.28),
      trail: []
    };
  }

  /* ---------- 유리창 김(서리) 레이어 ---------- */
  function resetFog(){
    if(!fogCanvas) return;
    const c = fogCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, IMG_W, IMG_H);
    c.save();
    c.clip(glassPath);
    const g = c.createLinearGradient(0, 130, 0, IMG_H);
    g.addColorStop(0, 'rgba(208,224,244,.50)');
    g.addColorStop(0.55, 'rgba(196,214,236,.40)');
    g.addColorStop(1, 'rgba(184,204,228,.36)');
    c.fillStyle = g;
    c.fillRect(0, 0, IMG_W, IMG_H);
    // 몽글몽글 김 덩어리
    for(let i = 0; i < 28; i++){
      const x = rnd(140, 640), y = rnd(160, 1130), r = rnd(50, 130);
      const rg = c.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(232,242,252,' + rnd(0.10, 0.22).toFixed(2) + ')');
      rg.addColorStop(1, 'rgba(232,242,252,0)');
      c.fillStyle = rg;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    S.fogReady = true;
    S.cleared = 0;
    S.clearedCheered = false;
  }

  /* 아치형 통유리 안쪽인지 (그림 좌표) — ctx 변환과 무관하게 계산 */
  function inGlass(x, y){
    if(x < 136 || x > 640) return false;
    const u = (x - 388) / 252;
    const yTop = 150 + 112 * u * u;   // quadraticCurveTo(388, 38, 640, 262) 꼭대기
    return y >= yTop && y <= 1032 + CROP_Y;
  }

  function wipeAt(x, y, radius){
    if(!fogCtx || !S.fogReady) return;
    if(!inGlass(x, y)) return;
    fogCtx.save();
    fogCtx.globalCompositeOperation = 'destination-out';
    const R = radius || 48;
    const g = fogCtx.createRadialGradient(x, y, R * 0.30, x, y, R);
    g.addColorStop(0, 'rgba(0,0,0,0.98)');
    g.addColorStop(0.72, 'rgba(0,0,0,0.72)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fogCtx.fillStyle = g;
    fogCtx.beginPath(); fogCtx.arc(x, y, R, 0, Math.PI * 2); fogCtx.fill();
    fogCtx.restore();
  }
  function wipeLine(x0, y0, x1, y1){
    const dx = x1 - x0, dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / 22));
    for(let i = 0; i <= steps; i++){
      const t = i / steps;
      wipeAt(x0 + dx * t, y0 + dy * t, 46);
    }
    S.cleared += dist / 4200;
    const hint = LC.$('glass-hint');
    if(hint && !hint.classList.contains('gone')) hint.classList.add('gone');
  }

  function sampleCleared(){
    if(!fogCtx) return;
    try{
      const d = fogCtx.getImageData(136, 152 + CROP_Y, 504, 880).data;
      let clear = 0, total = 0;
      for(let i = 3; i < d.length; i += 4 * 37){
        total++;
        if(d[i] < 60) clear++;
      }
      S.cleared = clear / Math.max(1, total);
      if(S.cleared > 0.42 && !S.clearedCheered){
        S.clearedCheered = true;
        LC.toast('✨ 유리창이 반짝반짝! 호수가 환하게 보여!');
        try{ LC.host.cheer('window'); }catch(e){}
        try{ LC.sfx.sparkle(); }catch(e){}
      }
    }catch(e){}
  }

  /* ---------- 호수 불빛 톡 ---------- */
  function sceneToFx(x, y){
    return { x: view.offX + x * view.scale, y: view.offY + y * view.scale };
  }
  function tapLights(){
    S.twinkleBoost = 1;
    for(let i = 0; i < 46; i++){
      const L = lights[Math.floor(Math.random() * lights.length)] || { x: 500, y: 730 };
      sparks.push({
        x: L.x + rnd(-14, 14), y: L.y + rnd(-10, 16),
        vx: rnd(-26, 26), vy: rnd(-42, -8),
        life: 1, max: rnd(0.9, 1.9), size: rnd(2.5, 5.2), gold: Math.random() > 0.25
      });
    }
    try{ LC.sfx.lightShimmer(); }catch(e){}
    LC.host.cheer('window');
    const box = LC.$('window-fx');
    if(box){
      const p = sceneToFx(520, 640 + CROP_Y);
      LC.sparks(box, p.x, p.y, 12, ['✨','🌟','💛','⭐']);
    }
  }

  /* ---------- 그리기 (그림 좌표계) ---------- */
  function drawGlassContent(c, now, dt){
    const Lv = LEVELS[S.level];
    // ---- 1) 먼 마을 불빛 & 호수 반짝임 ----
    const boost = S.twinkleBoost;
    c.save();
    for(const L of lights){
      const tw = 0.55 + 0.45 * Math.sin(now * 0.001 * L.sp + L.ph);
      const a = Math.min(1, (0.55 + tw * 0.45) * (1 + boost * 1.2));
      const r = L.r * (1 + boost * 0.6);
      const col = L.warm ? '255,205,120' : '220,235,255';
      const g = c.createRadialGradient(L.x, L.y, 0, L.x, L.y, r * 5.5);
      g.addColorStop(0, 'rgba(' + col + ',' + (0.55 * a).toFixed(3) + ')');
      g.addColorStop(0.45, 'rgba(' + col + ',' + (0.20 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + col + ',0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(L.x, L.y, r * 5.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,246,214,' + (0.85 * a).toFixed(3) + ')';
      c.beginPath(); c.arc(L.x, L.y, Math.max(1.1, r * 0.55), 0, Math.PI * 2); c.fill();
      // 호수에 비치는 불빛 물결
      const ry = L.y + 46 + (L.x - 386) * 0.10;
      const rg = c.createLinearGradient(L.x, ry, L.x, ry + 72);
      rg.addColorStop(0, 'rgba(' + col + ',' + (0.30 * a).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(' + col + ',0)');
      c.fillStyle = rg;
      c.fillRect(L.x - 1.6, ry, 3.2, 72);
    }
    c.restore();

    // ---- 2) 수면 동그라미 파문 ----
    const spawnN = Math.round(Lv.ripples * dt * 2.3);
    for(let i = 0; i < spawnN; i++){
      ripples.push({ x: rnd(150, 626), y: rnd(660 + CROP_Y, 1010 + CROP_Y), r: 2, maxR: rnd(14, 38), a: rnd(0.35, 0.62) });
    }
    for(let i = ripples.length - 1; i >= 0; i--){
      const rp = ripples[i];
      rp.r += dt * (22 + rp.maxR * 0.5);
      rp.a -= dt * 0.42;
      if(rp.a <= 0.02 || rp.r > rp.maxR){ ripples.splice(i, 1); continue; }
      c.save();
      c.strokeStyle = 'rgba(205,226,250,' + rp.a.toFixed(3) + ')';
      c.lineWidth = 1.1;
      c.beginPath(); c.ellipse(rp.x, rp.y, rp.r * 1.9, rp.r * 0.52, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    }

    // ---- 3) 유리창 김 (닦은 자리 비침) ----
    if(fogCtx && S.fogReady){
      c.save();
      c.globalAlpha = 0.92;
      c.drawImage(fogCanvas, 0, 0);
      c.restore();
    }

    // ---- 4) 유리 위 고여 있는 물방울 ----
    for(const b of beads){
      const tw = 0.72 + 0.28 * Math.sin(now * 0.002 + b.x);
      c.fillStyle = 'rgba(226,240,255,' + (b.a * tw).toFixed(3) + ')';
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,' + (b.a * 0.9 * tw).toFixed(3) + ')';
      c.beginPath(); c.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.34, 0, Math.PI * 2); c.fill();
    }

    // ---- 5) 유리 위를 흐르는 물줄기 (미끄러지는 빗방울) ----
    for(const d of slideDrops){
      if(d.hold > 0){
        d.hold -= dt;
      } else {
        d.y += d.vy * dt * 2.2;
        d.wob += dt * 2.2;
        d.trail.unshift({ x: d.x + Math.sin(d.wob) * 1.5, y: d.y });
        if(d.trail.length > 14) d.trail.pop();
        if(Math.random() < dt * 0.25) d.hold = rnd(0.2, 0.9);
        if(d.y > 1028 + CROP_Y){
          Object.assign(d, newSlideDrop(false));
        }
      }
      // 물줄기 꼬리
      if(d.trail.length > 1){
        c.save();
        c.strokeStyle = 'rgba(214,232,252,.30)';
        c.lineWidth = d.r * 0.8;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(d.trail[0].x, d.trail[0].y);
        for(let i = 1; i < d.trail.length; i += 2) c.lineTo(d.trail[i].x, d.trail[i].y);
        c.stroke();
        c.restore();
      }
      c.fillStyle = 'rgba(205,226,250,.76)';
      c.beginPath(); c.arc(d.x + Math.sin(d.wob) * 1.5, d.y, d.r, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,.85)';
      c.beginPath(); c.arc(d.x + Math.sin(d.wob) * 1.5 - d.r * 0.32, d.y - d.r * 0.34, d.r * 0.36, 0, Math.PI * 2); c.fill();
    }

    // ---- 6) 쏟아지는 빗줄기 ----
    c.save();
    c.lineCap = 'round';
    for(const s of streaks){
      s.y += s.spd * dt;
      s.x += s.wind * dt;
      if(s.y > 1050 + CROP_Y || s.x > 660){
        Object.assign(s, newStreak(false));
      }
      c.strokeStyle = 'rgba(214,232,252,' + s.a.toFixed(3) + ')';
      c.lineWidth = s.w;
      c.beginPath();
      c.moveTo(s.x, s.y);
      c.lineTo(s.x - s.wind * 0.045, s.y - s.len);
      c.stroke();
    }
    c.restore();

    // ---- 7) 반짝이 입자 ----
    for(let i = sparks.length - 1; i >= 0; i--){
      const p = sparks[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 12 * dt;
      p.life -= dt / p.max;
      if(p.life <= 0){ sparks.splice(i, 1); continue; }
      const col = p.gold ? '255,214,130' : '214,235,255';
      c.fillStyle = 'rgba(' + col + ',' + (p.life * 0.9).toFixed(3) + ')';
      c.beginPath(); c.arc(p.x, p.y, p.size * (0.5 + p.life * 0.7), 0, Math.PI * 2); c.fill();
    }

    // ---- 8) 유리창 반사광 ----
    c.save();
    const ref = c.createLinearGradient(136, 110, 640, 610);
    ref.addColorStop(0, 'rgba(255,255,255,.055)');
    ref.addColorStop(0.35, 'rgba(255,255,255,0)');
    ref.addColorStop(0.7, 'rgba(200,225,255,.035)');
    ref.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = ref;
    c.fillRect(136, 110, 504, 1032);
    c.restore();

    S.twinkleBoost = Math.max(0, S.twinkleBoost - dt * 0.45);
  }

  /* ---------- 화면 크기에 맞춘 통유리 매핑 (배경 img 와 똑같은 object-fit:cover!) ---------- */
  function resize(){
    const r = canvas.getBoundingClientRect();
    if(!r.width || !r.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(r.width * dpr), ch = Math.round(r.height * dpr);
    if(canvas.width !== cw || canvas.height !== ch){ canvas.width = cw; canvas.height = ch; }
    const scale = Math.max(r.width / IMG_W, r.height / IMG_H);
    view = {
      w: r.width, h: r.height, dpr,
      scale,
      offX: (r.width - IMG_W * scale) / 2,
      offY: (r.height - IMG_H * scale) / 2
    };
  }

  function frame(now){
    if(!active) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    if(!view.w || !view.h) resize();
    const dpr = view.dpr, sc = view.scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if(!sc) { raf = requestAnimationFrame(frame); return; }
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * view.offX, dpr * view.offY);
    ctx.save();
    ctx.clip(glassPath);
    drawGlassContent(ctx, now, dt);
    ctx.restore();
    raf = requestAnimationFrame(frame);
  }

  /* ---------- 포인터: 유리창 김 닦기 & 불빛 톡 ---------- */
  function toScene(e){
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    return {
      x: (px - view.offX) / (view.scale || 1),
      y: (py - view.offY) / (view.scale || 1)
    };
  }
  let downPos = null, movedFar = false;
  function onDown(e){
    if(e.button != null && e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
    const p = toScene(e);
    downPos = p; movedFar = false;
    S.wiping = true;
    lastWipePos = p;
    wipeAt(p.x, p.y, 46);
    const hint = LC.$('glass-hint');
    if(hint) hint.classList.add('gone');
    try{ LC.sfx.wipe(); }catch(err){}
    lastWipeSound = performance.now();
  }
  function onMove(e){
    if(!S.wiping) return;
    e.preventDefault();
    const p = toScene(e);
    if(downPos && Math.hypot(p.x - downPos.x, p.y - downPos.y) > 8) movedFar = true;
    if(lastWipePos) wipeLine(lastWipePos.x, lastWipePos.y, p.x, p.y);
    lastWipePos = p;
    const t = performance.now();
    if(t - lastWipeSound > 170){
      lastWipeSound = t;
      try{ LC.sfx.wipe(); }catch(err){}
    }
    if(t - lastWipeAt > 420){
      lastWipeAt = t;
      sampleCleared();
    }
  }
  function onUp(e){
    if(!S.wiping) return;
    S.wiping = false;
    try{ canvas.releasePointerCapture(e.pointerId); }catch(err){}
    sampleCleared();
    // 김 닦기 없이 마을 근처를 콕 눌렀다면 호수 불빛 톡!
    if(downPos && !movedFar && downPos.x > 380 && downPos.x < 650 && downPos.y > 560 + CROP_Y && downPos.y < 680 + CROP_Y){
      tapLights();
    }
    downPos = null; lastWipePos = null;
  }

  /* ---------- 컨트롤 ---------- */
  function syncLevelButtons(){
    document.querySelectorAll('#rain-level .seg-btn').forEach(b => {
      b.classList.toggle('on', b.getAttribute('data-rainlevel') === S.level);
    });
  }
  function setLevel(level){
    if(!LEVELS[level]) return;
    S.level = level;
    LC.store.set('rainLevel', level);
    resetRainObjects();
    syncLevelButtons();
    try{
      LC.sound.setRainLevel(level);
      LC.sfx.popSoft();
    }catch(e){}
    const msg = level === 'drizzle' ? '🌦️ 보슬비가 살랑살랑 내려요'
      : level === 'storm' ? '⛈️ 폭우가 쏟아져요! 우산 챙겨요 ☔'
      : '🌧️ 장대비가 주룩주룩 내려요';
    LC.toast(msg, 1700);
  }

  function init(){
    canvas = LC.$('window-canvas');
    if(!canvas) return;
    ctx = canvas.getContext('2d');
    buildGlassPath();
    buildLights();
    fogCanvas = document.createElement('canvas');
    fogCanvas.width = IMG_W; fogCanvas.height = IMG_H;
    fogCtx = fogCanvas.getContext('2d', { willReadFrequently: true });
    if(!LEVELS[S.level]) S.level = 'downpour';
    resetRainObjects();
    resetFog();

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', (e) => { if(S.wiping && e.pointerType === 'mouse') onUp(e); });

    document.querySelectorAll('#rain-level .seg-btn').forEach(b => LC.tap(b, () => setLevel(b.getAttribute('data-rainlevel'))));
    LC.tap(LC.$('lake-tap'), () => tapLights());
    LC.tap(LC.$('fog-reset'), () => {
      resetFog();
      const hint = LC.$('glass-hint');
      if(hint) hint.classList.remove('gone');
      try{ LC.sfx.wipe(); LC.sfx.popSoft(); }catch(e){}
      LC.toast('🌫️ 유리창에 김을 다시 끼웠어요!');
    });
    syncLevelButtons();
    if(LC.sound) LC.sound.rainLevel = S.level;
    window.addEventListener('resize', resize);
    try{ new ResizeObserver(resize).observe(canvas); }catch(e){}
  }

  LC.rooms.window = {
    enter(){
      active = true;
      resize();
      lastT = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    },
    leave(){
      active = false;
      cancelAnimationFrame(raf);
    },
    state: S,
    debug: { tapLights, resetFog, setLevel, wipeAt, sampleCleared, resize, toScene, get view(){ return view; }, get streaks(){ return streaks; } }
  };

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
