/* =========================================================
   🛏️ 호수 뷰 2층 침대 방 (도미토리) — bunk.js  (v2.0)
   · 침실 전면 통창(큰 아치 창) 전체에 쏟아지는 비 · 흐르는 빗방울 · 마을 불빛
   · 손가락으로 유리창 김 닦기 (창살은 그대로!)
   · 💡 스탠드 끄기/켜기 · 🧸 이불 덮기(사라락~ + 포근한 노을빛) · 🌧️ 자장가
   ========================================================= */
(function(){
  'use strict';
  const LC = window.LC;
  const IMG_W = 756, IMG_H = 1344;

  const B = { level: 'lower', lampOn: true, cozy: false, lullaby: false };

  let stage, anchor, rainCanvas, rainCtx, fogCanvas, fogCtx, windowPath;
  let active = false, raf = 0, lastT = 0;
  let streaks = [], slideDrops = [], beads = [], ripples = [], sparks = [], lights = [];
  let view = { w: 0, h: 0, dpr: 1, scale: 1, offX: 0, offY: 0 };
  let starsBuilt = false, fogReady = false, fogCleared = 0, fogCheered = false;
  let wiping = false, lastWipePos = null, lastWipeSound = 0;

  function rnd(a, b){ return a + Math.random() * (b - a); }

  /* ---------- 전면 통창 모양 (room-bunk.webp 그림 좌표) ---------- */
  function addRect(p, x, y, w, h){ p.moveTo(x, y); p.lineTo(x + w, y); p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.closePath(); }
  function buildWindowPath(){
    windowPath = new Path2D();
    windowPath.moveTo(303, 432);
    windowPath.lineTo(466, 250);
    windowPath.lineTo(628, 395);
    windowPath.lineTo(628, 1022);
    windowPath.lineTo(303, 1022);
    windowPath.closePath();
    // 창살 3개는 비·김서림에서 빼요 (evenodd)
    addRect(windowPath, 364, 440, 18, 580);
    addRect(windowPath, 536, 400, 18, 620);
    addRect(windowPath, 305, 563, 320, 20);
  }
  function inWindow(x, y){
    if(x < 303 || x > 628 || y > 1022) return false;
    // 위쪽 슬랜트 삼각형
    if(y < 432){
      // 왼쪽 변 (303,432)-(466,250), 오른쪽 변 (466,250)-(628,395)
      const yl = 432 + (250 - 432) * (x - 303) / (466 - 303);
      const yr = 250 + (395 - 250) * (x - 466) / (628 - 466);
      if(x <= 466){ if(y < yl) return false; }
      else { if(y < yr) return false; }
    }
    // 창살 제외
    if(y >= 440 && x >= 364 && x <= 382) return false;
    if(y >= 400 && x >= 536 && x <= 554) return false;
    if(y >= 563 && y <= 583) return false;
    return true;
  }

  /* ---------- 비 · 물방울 · 불빛 ---------- */
  function newStreak(init){
    return {
      x: rnd(295, 640),
      y: init ? rnd(250, 1020) : rnd(-120, -10) + 250,
      len: rnd(28, 64),
      spd: rnd(520, 940),
      w: rnd(0.9, 2.0),
      a: rnd(0.18, 0.46),
      wind: rnd(12, 26)
    };
  }
  function newSlideDrop(init){
    return {
      x: rnd(315, 620),
      y: init ? rnd(280, 1000) : rnd(-40, 60) + 250,
      r: rnd(2.6, 5.2),
      vy: rnd(22, 58),
      hold: rnd(0, 1.5),
      wob: rnd(0, 6.28),
      trail: []
    };
  }
  function resetRain(){
    streaks = [];
    for(let i = 0; i < 82; i++) streaks.push(newStreak(true));
    slideDrops = [];
    for(let i = 0; i < 24; i++) slideDrops.push(newSlideDrop(true));
    beads = [];
    for(let i = 0; i < 44; i++) beads.push({ x: rnd(312, 622), y: rnd(260, 1010), r: rnd(1.2, 3.4), a: rnd(0.18, 0.5) });
    ripples = [];
    sparks = [];
    // 호수 건너 마을 불빛 (그림 좌표)
    lights = [];
    const clusters = [
      { x0: 314, x1: 430, y0: 748, y1: 798, n: 14 },
      { x0: 438, x1: 532, y0: 770, y1: 796, n: 8 },
      { x0: 550, x1: 626, y0: 766, y1: 798, n: 12 }
    ];
    clusters.forEach(cl => {
      for(let i = 0; i < cl.n; i++){
        lights.push({ x: rnd(cl.x0, cl.x1), y: rnd(cl.y0, cl.y1), r: rnd(1.3, 2.6), ph: rnd(0, 6.28), sp: rnd(0.7, 1.9) });
      }
    });
  }

  function resetFog(){
    if(!fogCanvas) return;
    const c = fogCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, IMG_W, IMG_H);
    c.save();
    c.clip(windowPath, 'evenodd');
    const g = c.createLinearGradient(0, 250, 0, 1020);
    g.addColorStop(0, 'rgba(206,222,244,.46)');
    g.addColorStop(0.55, 'rgba(196,214,236,.36)');
    g.addColorStop(1, 'rgba(186,206,230,.32)');
    c.fillStyle = g;
    c.fillRect(0, 0, IMG_W, IMG_H);
    for(let i = 0; i < 20; i++){
      const x = rnd(310, 624), y = rnd(280, 1010), r = rnd(40, 108);
      const rg = c.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(232,242,252,' + rnd(0.09, 0.19).toFixed(2) + ')');
      rg.addColorStop(1, 'rgba(232,242,252,0)');
      c.fillStyle = rg;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    fogReady = true;
    fogCleared = 0;
    fogCheered = false;
  }
  function wipeAt(x, y, radius){
    if(!fogCtx || !fogReady) return;
    if(!inWindow(x, y)) return;
    fogCtx.save();
    fogCtx.globalCompositeOperation = 'destination-out';
    const R = radius || 46;
    const g = fogCtx.createRadialGradient(x, y, R * 0.3, x, y, R);
    g.addColorStop(0, 'rgba(0,0,0,.96)');
    g.addColorStop(0.72, 'rgba(0,0,0,.7)');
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
    const hint = LC.$('bunk-hint');
    if(hint && !hint.classList.contains('gone')) hint.classList.add('gone');
  }
  function sampleCleared(){
    if(!fogCtx) return;
    try{
      const d = fogCtx.getImageData(310, 300, 310, 700).data;
      let clear = 0, total = 0;
      for(let i = 3; i < d.length; i += 4 * 37){
        total++;
        if(d[i] < 60) clear++;
      }
      fogCleared = clear / Math.max(1, total);
      if(fogCleared > 0.4 && !fogCheered){
        fogCheered = true;
        LC.toast('✨ 창밖 꼬모 호수가 환하게 보여! 🌙');
        try{ LC.sfx.sparkle(); LC.host.cheer('bunk'); }catch(e){}
      }
    }catch(e){}
  }

  /* ---------- 그리기 ---------- */
  function drawScene(now, dt){
    if(!rainCtx || !rainCanvas) return;
    const c = rainCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, rainCanvas.width, rainCanvas.height);
    if(!view.w || !view.h) return;
    const sc = view.scale, dpr = view.dpr;
    c.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * view.offX, dpr * view.offY);
    c.save();
    c.clip(windowPath, 'evenodd');

    // 1) 마을 불빛 반짝임 + 호수 반사
    for(const L of lights){
      const tw = 0.55 + 0.45 * Math.sin(now * 0.001 * L.sp + L.ph);
      const a = 0.6 + tw * 0.4;
      const g = c.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r * 6);
      g.addColorStop(0, 'rgba(255,208,120,' + (0.6 * a).toFixed(3) + ')');
      g.addColorStop(0.45, 'rgba(255,190,100,' + (0.22 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,190,100,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(L.x, L.y, L.r * 6, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,244,206,' + (0.85 * a).toFixed(3) + ')';
      c.beginPath(); c.arc(L.x, L.y, Math.max(1, L.r * 0.6), 0, Math.PI * 2); c.fill();
      // 호수 위 반사
      const rg = c.createLinearGradient(L.x, L.y + 4, L.x, L.y + 40);
      rg.addColorStop(0, 'rgba(255,205,120,' + (0.26 * a).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(255,205,120,0)');
      c.fillStyle = rg;
      c.fillRect(L.x - 1.4, L.y + 4, 2.8, 36);
    }

    // 2) 수면 파문
    if(Math.random() < dt * 9) ripples.push({ x: rnd(330, 610), y: rnd(830, 1005), r: 2, maxR: rnd(12, 30), a: rnd(0.25, 0.5) });
    for(let i = ripples.length - 1; i >= 0; i--){
      const rp = ripples[i];
      rp.r += dt * (20 + rp.maxR * 0.5); rp.a -= dt * 0.4;
      if(rp.a <= 0.02 || rp.r > rp.maxR){ ripples.splice(i, 1); continue; }
      c.strokeStyle = 'rgba(205,226,250,' + rp.a.toFixed(3) + ')';
      c.lineWidth = 1;
      c.beginPath(); c.ellipse(rp.x, rp.y, rp.r * 1.8, rp.r * 0.5, 0, 0, Math.PI * 2); c.stroke();
    }

    // 3) 유리창 김 (닦은 자리 비침)
    if(fogCtx && fogReady){
      c.save();
      c.globalAlpha = 0.9;
      c.drawImage(fogCanvas, 0, 0);
      c.restore();
    }

    // 4) 고인 물방울
    for(const b of beads){
      const tw = 0.72 + 0.28 * Math.sin(now * 0.002 + b.x);
      c.fillStyle = 'rgba(224,238,255,' + (b.a * tw).toFixed(3) + ')';
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,' + (b.a * 0.9 * tw).toFixed(3) + ')';
      c.beginPath(); c.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.34, 0, Math.PI * 2); c.fill();
    }

    // 5) 유리 위를 흐르는 물줄기
    for(const d of slideDrops){
      if(d.hold > 0){ d.hold -= dt; }
      else {
        d.y += d.vy * dt * 2.2;
        d.wob += dt * 2.2;
        d.trail.unshift({ x: d.x + Math.sin(d.wob) * 1.5, y: d.y });
        if(d.trail.length > 14) d.trail.pop();
        if(Math.random() < dt * 0.25) d.hold = rnd(0.2, 0.9);
        if(d.y > 1018) Object.assign(d, newSlideDrop(false));
      }
      if(d.trail.length > 1){
        c.save();
        c.strokeStyle = 'rgba(214,232,252,.28)';
        c.lineWidth = d.r * 0.8;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(d.trail[0].x, d.trail[0].y);
        for(let i = 1; i < d.trail.length; i += 2) c.lineTo(d.trail[i].x, d.trail[i].y);
        c.stroke();
        c.restore();
      }
      c.fillStyle = 'rgba(204,226,250,.74)';
      c.beginPath(); c.arc(d.x + Math.sin(d.wob) * 1.5, d.y, d.r, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,.84)';
      c.beginPath(); c.arc(d.x + Math.sin(d.wob) * 1.5 - d.r * 0.32, d.y - d.r * 0.34, d.r * 0.36, 0, Math.PI * 2); c.fill();
    }

    // 6) 쏟아지는 빗줄기 (부슬부슬 마구!)
    c.lineCap = 'round';
    for(const s of streaks){
      s.y += s.spd * dt;
      s.x += s.wind * dt;
      if(s.y > 1030 || s.x > 640) Object.assign(s, newStreak(false));
      c.strokeStyle = 'rgba(214,232,252,' + s.a.toFixed(3) + ')';
      c.lineWidth = s.w;
      c.beginPath();
      c.moveTo(s.x, s.y);
      c.lineTo(s.x - s.wind * 0.045, s.y - s.len);
      c.stroke();
    }
    c.restore();

    // 7) 유리엔 반사광 한 줄기
    c.save();
    c.clip(windowPath, 'evenodd');
    const ref = c.createLinearGradient(303, 250, 628, 760);
    ref.addColorStop(0, 'rgba(255,255,255,.05)');
    ref.addColorStop(0.4, 'rgba(255,255,255,0)');
    ref.addColorStop(0.75, 'rgba(200,225,255,.03)');
    ref.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = ref;
    c.fillRect(303, 250, 326, 772);
    c.restore();
  }

  function resizeCanvas(){
    if(!rainCanvas) return;
    const r = rainCanvas.getBoundingClientRect();
    if(!r.width || !r.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(r.width * dpr), ch = Math.round(r.height * dpr);
    if(rainCanvas.width !== cw || rainCanvas.height !== ch){ rainCanvas.width = cw; rainCanvas.height = ch; }
    const scale = Math.max(r.width / IMG_W, r.height / IMG_H);
    view = {
      w: r.width, h: r.height, dpr, scale,
      offX: (r.width - IMG_W * scale) / 2,
      offY: (r.height - IMG_H * scale) / 2
    };
  }
  function rainFrame(now){
    if(!active) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    if(!view.w) resizeCanvas();
    drawScene(now, dt);
    raf = requestAnimationFrame(rainFrame);
  }

  /* ---------- 포인터: 창문 김 닦기 ---------- */
  function toScene(e){
    const r = rainCanvas.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    return { x: (px - view.offX) / (view.scale || 1), y: (py - view.offY) / (view.scale || 1) };
  }
  function onDown(e){
    if(e.button != null && e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try{ rainCanvas.setPointerCapture(e.pointerId); }catch(err){}
    const p = toScene(e);
    wiping = true;
    lastWipePos = p;
    wipeAt(p.x, p.y, 46);
    const hint = LC.$('bunk-hint');
    if(hint) hint.classList.add('gone');
    try{ LC.sfx.wipe(); }catch(err){}
    lastWipeSound = performance.now();
  }
  function onMove(e){
    if(!wiping) return;
    e.preventDefault();
    const p = toScene(e);
    if(lastWipePos) wipeLine(lastWipePos.x, lastWipePos.y, p.x, p.y);
    lastWipePos = p;
    const t = performance.now();
    if(t - lastWipeSound > 180){
      lastWipeSound = t;
      try{ LC.sfx.wipe(); }catch(err){}
    }
  }
  function onUp(e){
    if(!wiping) return;
    wiping = false;
    try{ rainCanvas.releasePointerCapture(e.pointerId); }catch(err){}
    sampleCleared();
    lastWipePos = null;
  }

  /* ---------- 별빛 · 전구 반짝임 ---------- */
  function buildStars(){
    if(starsBuilt) return;
    const box = LC.$('bunk-stars');
    if(!box) return;
    let seed = 20270101;
    const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    let html = '';
    // 창밖 밤하늘 별 (차가운 별빛)
    for(let i = 0; i < 18; i++){
      const x = 44 + r() * 36, y = 20 + r() * 26;
      const s = 1.6 + r() * 2.2;
      html += '<span class="bstar cool" style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%;--s:' + s.toFixed(2) + 'px;--t:' + (2.4 + r() * 2.8).toFixed(2) + 's;--d:' + (r() * 3).toFixed(2) + 's"></span>';
    }
    // 먼 마을 불빛 (호수 건너)
    for(let i = 0; i < 16; i++){
      const x = 44 + r() * 38, y = 56.5 + r() * 4.2;
      const s = 1.8 + r() * 1.8;
      html += '<span class="bstar warm" style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%;--s:' + s.toFixed(2) + 'px;--t:' + (2.0 + r() * 2.4).toFixed(2) + 's;--d:' + (r() * 3).toFixed(2) + 's"></span>';
    }
    // 천장 전구 줄 (왼쪽 대각선 · 오른쪽 수직) — 스탠드 꺼도 반짝
    const leftFair = [[3,17],[7,20],[11,22],[15,24.5],[19,27],[23,29],[27,31],[31,33],[35,35],[39,36.5]];
    leftFair.forEach(([x, y], i) => {
      html += '<span class="bstar bulb" style="left:' + x + '%;top:' + y + '%;--t:' + (2.6 + (i % 3) * 0.5).toFixed(2) + 's;--d:' + (i * 0.3).toFixed(2) + 's"></span>';
    });
    const rightFair = [[91,7],[90.5,12],[90,17],[89.5,22],[89,27],[88.5,32],[88,37],[87.5,42]];
    rightFair.forEach(([x, y], i) => {
      html += '<span class="bstar bulb" style="left:' + x + '%;top:' + y + '%;--t:' + (2.5 + (i % 3) * 0.4).toFixed(2) + 's;--d:' + (i * 0.25).toFixed(2) + 's"></span>';
    });
    box.innerHTML = html;
    starsBuilt = true;
  }

  /* ---------- 앵커(그림 좌표계) 크기 맞추기 ---------- */
  function sizeAnchor(){
    if(!stage || !anchor) return;
    const cw = stage.clientWidth, ch = stage.clientHeight;
    if(!cw || !ch) return;
    const sc = Math.max(cw / IMG_W, ch / IMG_H);
    const w = IMG_W * sc, h = IMG_H * sc;
    anchor.style.width = w.toFixed(1) + 'px';
    anchor.style.height = h.toFixed(1) + 'px';
    anchor.style.left = ((cw - w) / 2).toFixed(1) + 'px';
    anchor.style.top = ((ch - h) / 2).toFixed(1) + 'px';
  }

  /* ---------- 조작 ---------- */
  function syncLampBtn(){
    const btn = LC.$('bunk-lamp');
    if(!btn) return;
    btn.textContent = B.lampOn ? '💡 스탠드 끄기' : '💡 스탠드 켜기';
    btn.setAttribute('aria-pressed', String(B.lampOn));
    btn.classList.toggle('off-btn', !B.lampOn);
  }
  function syncCozyBtn(){
    const btn = LC.$('bunk-cozy');
    if(!btn) return;
    btn.textContent = B.cozy ? '🧸 이불 치우기' : '🧸 이불 덮기';
    btn.setAttribute('aria-pressed', String(B.cozy));
    btn.classList.toggle('on', B.cozy);
  }
  function syncLullabyBtn(){
    const btn = LC.$('bunk-lullaby');
    if(!btn) return;
    btn.textContent = B.lullaby ? '⏹️ 멈추기' : '🌧️ 자장가';
    btn.setAttribute('aria-pressed', String(B.lullaby));
    btn.classList.toggle('on', B.lullaby);
  }
  function showCozyNote(text){
    const el = LC.$('bunk-cozy-note');
    if(!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(showCozyNote._t);
    showCozyNote._t = setTimeout(() => { el.hidden = true; }, 2300);
  }
  function setLevel(level){
    B.level = level === 'upper' ? 'upper' : 'lower';
    document.querySelectorAll('#bunk-level .seg-btn').forEach(b => b.classList.toggle('on', b.getAttribute('data-bunk') === B.level));
    if(stage) stage.classList.toggle('level-upper', B.level === 'upper');
    const tag = LC.$('bunk-tag');
    if(tag) tag.textContent = B.level === 'upper' ? '🪜 2층 침대' : '🛏️ 1층 침대';
    try{ LC.sfx.tick(); }catch(e){}
    LC.host.say('bunk', B.level === 'upper' ? '2층은 아늑하고 좋지 🪜' : '1층은 포근하고 좋아 🛏️', { ms: 1900 });
  }
  function toggleLamp(){
    B.lampOn = !B.lampOn;
    if(stage) stage.classList.toggle('lamp-off', !B.lampOn);
    syncLampBtn();
    try{
      LC.sfx.lampClick();
      if(B.lampOn){ LC.sfx.lampOnChime(); } else { LC.sfx.lampOffChime(); }
    }catch(e){}
    LC.toast(B.lampOn ? '💡 스탠드를 켰어요! 따뜻하다 ✨' : '💡 스탠드를 껐어요! 호수 별빛이 반짝여 ✨', 1700);
    LC.host.say('bunk', B.lampOn ? '따뜻한 불빛이 좋아 💡' : '와~ 별빛이 쏟아진다 ✨', { ms: 2100 });
  }
  function toggleCozy(){
    B.cozy = !B.cozy;
    if(stage) stage.classList.toggle('cozy', B.cozy);
    syncCozyBtn();
    try{
      if(B.cozy) LC.sfx.rustle(); else LC.sfx.fluff();
    }catch(e){}
    showCozyNote(B.cozy ? '🧸 사라락~ 포근한 이불을 살며시 덮어 줬어요 💤' : '🧸 이불을 걷어 냈어요');
    if(B.cozy){
      LC.host.say('bunk', '아늑하다아~ 꿀잠 오겠어 💤', { ms: 2000 });
      const fx = LC.$('bunk-fx');
      if(fx){
        const r = fx.getBoundingClientRect();
        LC.sparks(fx, r.width * 0.2, r.height * 0.72, 6, ['🧸','💤','🌟']);
        LC.sparks(fx, r.width * 0.8, r.height * 0.72, 6, ['🧸','💤','✨']);
      }
    }
  }
  function toggleLullaby(){
    B.lullaby = !B.lullaby;
    syncLullabyBtn();
    try{ LC.sound.setLullaby(B.lullaby); }catch(e){}
    try{ if(B.lullaby) LC.sfx.lullabyOn(); else LC.sfx.lullabyOff(); }catch(e){}
    LC.toast(B.lullaby ? '🌧️ 자장가 빗소리~ 스르르 잠이 와요 💤' : '자장가를 멈췄어요', 1700);
    if(B.lullaby) LC.host.say('bunk', '스르르~ 좋은 꿈 꿔 🌙', { ms: 2200 });
  }

  function init(){
    stage = LC.$('bunk-stage');
    anchor = LC.$('bunk-anchor');
    if(!stage || !anchor) return;
    rainCanvas = LC.$('bunk-rain');
    if(rainCanvas){
      rainCtx = rainCanvas.getContext('2d');
      rainCanvas.addEventListener('pointerdown', onDown);
      rainCanvas.addEventListener('pointermove', onMove);
      rainCanvas.addEventListener('pointerup', onUp);
      rainCanvas.addEventListener('pointercancel', onUp);
    }
    fogCanvas = document.createElement('canvas');
    fogCanvas.width = IMG_W; fogCanvas.height = IMG_H;
    fogCtx = fogCanvas.getContext('2d', { willReadFrequently: true });
    buildWindowPath();
    resetRain();
    resetFog();
    buildStars();
    sizeAnchor();
    window.addEventListener('resize', () => { sizeAnchor(); resizeCanvas(); });
    try{ new ResizeObserver(() => { sizeAnchor(); resizeCanvas(); }).observe(stage); }catch(e){}
    document.querySelectorAll('#bunk-level .seg-btn').forEach(b => LC.tap(b, () => setLevel(b.getAttribute('data-bunk'))));
    LC.tap(LC.$('bunk-lamp'), toggleLamp);
    LC.tap(LC.$('bunk-cozy'), toggleCozy);
    LC.tap(LC.$('bunk-lullaby'), toggleLullaby);
    syncLampBtn(); syncCozyBtn(); syncLullabyBtn();
    setLevel('lower');
  }

  LC.rooms.bunk = {
    enter(){
      active = true;
      sizeAnchor();
      resizeCanvas();
      resetFog();
      const hint = LC.$('bunk-hint');
      if(hint) hint.classList.remove('gone');
      clearTimeout(LC.rooms.bunk._hintT);
      LC.rooms.bunk._hintT = setTimeout(() => { const h = LC.$('bunk-hint'); if(h) h.classList.add('gone'); }, 11000);
      lastT = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(rainFrame);
      LC.host.say('bunk', '어서 와~ 비 오는 밤엔 이불 속이 최고지 🛏️', { ms: 2400 });
    },
    leave(){
      active = false;
      cancelAnimationFrame(raf);
      if(B.lullaby){
        B.lullaby = false;
        syncLullabyBtn();
        try{ LC.sound.setLullaby(false); }catch(e){}
      }
    },
    state: B,
    debug: { setLevel, toggleLamp, toggleCozy, toggleLullaby, sizeAnchor, resizeCanvas, wipeAt, resetFog, sampleCleared, inWindow, get view(){ return view; }, get streaks(){ return streaks; }, get fogCleared(){ return fogCleared; } }
  };

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
