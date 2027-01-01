/* =========================================================
   🍝 통나무 주방 — kitchen.js
   크림/토마토 파스타 · 구운 포카치아 & 올리브 오일 · 따뜻한 토마토 수프 · 핫초코/에스프레소
   😋 냠냠 먹기 · 🧹 새로 차리기
   ========================================================= */
(function(){
  'use strict';
  const LC = window.LC;
  const W = 900, H = 720;

  const TOPPING_INFO = {
    shrimp:   { img: 'assets/top-shrimp.webp',   size: 66 },
    mushroom: { img: 'assets/top-mushroom.webp', size: 62 },
    bacon:    { img: 'assets/top-bacon.webp',    size: 72 },
    basil:    { img: 'assets/top-basil.webp',    size: 58 },
    rosemary: { img: 'assets/rosemary.webp',     size: 78 },
    crouton:  { img: 'assets/crouton.webp',      size: 58 },
    marshmallow: { img: 'assets/marshmallow.webp', size: 44 }
  };

  const K = {
    dish: 'pasta',
    pasta: { sauce: 'cream', tops: [], bites: 0 },
    focaccia: { oil: [], rosemary: [], bites: 0 },
    soup: { crouton: [], basil: [], cream: 0, bites: 0 },
    drink: { kind: 'hotchoco', marsh: [], sips: 0 },
    fx: []
  };

  // 먹은 자리 (음식별 4입)
  const BITE_POS = {
    pasta:    [[-78, -62], [62, -48], [-38, 44], [88, 40]],
    focaccia: [[-86, -42], [54, -58], [-30, 40], [90, 30]],
    soup:     [[-72, -56], [70, -44], [-26, 52], [82, 44]]
  };

  let canvas, ctx, dishCanvas, dishCtx, tableImg;
  let active = false, raf = 0, lastT = 0;
  let oilHold = null;

  function rnd(a, b){ return a + Math.random() * (b - a); }
  function curState(){
    if(K.dish === 'pasta') return K.pasta;
    if(K.dish === 'focaccia') return K.focaccia;
    if(K.dish === 'soup') return K.soup;
    return K.drink;
  }

  /* ---------- 음식 그리기 (오프스크린) ---------- */
  function drawDishLayer(t){
    const c = dishCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    const cx = 450, cy = 392;

    if(K.dish === 'pasta'){
      const st = K.pasta;
      const base = LC.ASSETS['pasta-plain'];
      drawSpriteCentered(c, 'assets/pasta-plain.webp', cx, cy, 440);
      // 소스
      const sw = st.sauce === 'cream' ? 250 : 236;
      c.save();
      c.globalAlpha = 0.94;
      drawSpriteCentered(c, st.sauce === 'cream' ? 'assets/sauce-cream.webp' : 'assets/sauce-tomato.webp', cx - 6, cy - 16, sw);
      c.restore();
      // 토핑
      st.tops.forEach(tp => {
        const info = TOPPING_INFO[tp.kind];
        if(!info) return;
        c.save();
        c.translate(tp.x, tp.y);
        c.rotate(tp.rot);
        const pop = tp.t0 ? Math.min(1, (t - tp.t0) / 200) : 1;
        const sc = (tp.sc || 1) * (0.5 + 0.5 * (1 - Math.pow(1 - pop, 3)));
        drawImg(c, info.img, -info.size * sc / 2, -info.size * sc / 2, info.size * sc, info.size * sc);
        c.restore();
      });
      // 베어 문 자리
      applyBites(c, BITE_POS.pasta, st.bites, cx, cy);
    } else if(K.dish === 'focaccia'){
      const st = K.focaccia;
      drawSpriteCentered(c, 'assets/focaccia.webp', cx, cy, 430);
      // 올리브 오일 윤기
      if(st.oil.length > 5){
        const a = Math.min(0.26, 0.05 + st.oil.length * 0.012);
        const g = c.createRadialGradient(cx - 10, cy - 10, 20, cx - 10, cy - 10, 185);
        g.addColorStop(0, 'rgba(255,224,130,' + a.toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,224,130,0)');
        c.fillStyle = g;
        c.beginPath(); c.ellipse(cx - 10, cy - 10, 175, 118, -0.12, 0, Math.PI * 2); c.fill();
      }
      // 오일 방울
      st.oil.forEach(o => {
        c.save();
        const g = c.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r);
        g.addColorStop(0, 'rgba(255,232,146,.92)');
        g.addColorStop(0.55, 'rgba(236,188,74,.72)');
        g.addColorStop(1, 'rgba(206,150,40,.22)');
        c.fillStyle = g;
        c.beginPath(); c.arc(o.x, o.y, o.r, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,252,226,.85)';
        c.beginPath(); c.arc(o.x - o.r * 0.3, o.y - o.r * 0.34, o.r * 0.28, 0, Math.PI * 2); c.fill();
        c.restore();
      });
      // 로즈마리
      st.rosemary.forEach(tp => {
        const info = TOPPING_INFO.rosemary;
        c.save();
        c.translate(tp.x, tp.y); c.rotate(tp.rot);
        const pop = tp.t0 ? Math.min(1, (t - tp.t0) / 200) : 1;
        const sc = (tp.sc || 1) * (0.5 + 0.5 * (1 - Math.pow(1 - pop, 3)));
        drawImg(c, info.img, -info.size * sc / 2, -info.size * sc / 2, info.size * sc, info.size * sc);
        c.restore();
      });
      applyBites(c, BITE_POS.focaccia, st.bites, cx, cy);
    } else if(K.dish === 'soup'){
      const st = K.soup;
      drawSpriteCentered(c, 'assets/soup-tomato.webp', cx, cy, 440);
      // 크림 한 바퀴 (소용돌이)
      if(st.cream > 0){
        c.save();
        c.translate(cx - 4, cy - 30);
        c.strokeStyle = 'rgba(255,248,234,.88)';
        c.lineWidth = 9; c.lineCap = 'round';
        c.beginPath();
        const turns = 2.1, steps = 60, maxR = 82;
        for(let i = 0; i <= steps; i++){
          const a = i / steps * Math.PI * 2 * turns;
          const r = maxR * (i / steps);
          const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.66;
          if(i === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
        c.restore();
      }
      // 크루통
      st.crouton.forEach(tp => {
        c.save(); c.translate(tp.x, tp.y); c.rotate(tp.rot);
        const info = TOPPING_INFO.crouton;
        drawImg(c, info.img, -info.size / 2, -info.size / 2, info.size, info.size);
        c.restore();
      });
      // 바질
      st.basil.forEach(tp => {
        c.save(); c.translate(tp.x, tp.y); c.rotate(tp.rot);
        const info = TOPPING_INFO.basil;
        drawImg(c, info.img, -info.size * 0.62 / 2, -info.size * 0.62 / 2, info.size * 0.62, info.size * 0.62);
        c.restore();
      });
      applyBites(c, BITE_POS.soup, st.bites, cx, cy);
    } else {
      const st = K.drink;
      const imgSrc = st.kind === 'hotchoco' ? 'assets/hotchoco.webp' : 'assets/espresso.webp';
      const size = st.kind === 'hotchoco' ? 370 : 360;
      if(st.sips >= 3) c.globalAlpha = 0.72;
      drawSpriteCentered(c, imgSrc, cx, cy + 6, size);
      c.globalAlpha = 1;
      // 마시멜로 (컵 위에 톡톡)
      const activeMarsh = Math.max(0, st.marsh.length - st.sips * 2);
      st.marsh.slice(0, activeMarsh).forEach(tp => {
        c.save(); c.translate(tp.x, tp.y); c.rotate(tp.rot);
        const info = TOPPING_INFO.marshmallow;
        drawImg(c, info.img, -info.size / 2, -info.size / 2, info.size, info.size);
        c.restore();
      });
    }
  }

  function drawSpriteCentered(c, src, cx, cy, size){
    const im = imgCache[src];
    if(!im) return;
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    const s = size / Math.max(iw, ih);
    const w = iw * s, h = ih * s;
    c.drawImage(im, cx - w / 2, cy - h / 2, w, h);
  }
  function drawImg(c, src, x, y, w, h){
    const im = imgCache[src];
    if(!im) return;
    c.drawImage(im, x, y, w, h);
  }
  const imgCache = {};
  function preloadKitchen(){
    ['assets/table-wood.webp','assets/pasta-plain.webp','assets/sauce-cream.webp','assets/sauce-tomato.webp',
     'assets/top-shrimp.webp','assets/top-mushroom.webp','assets/top-bacon.webp','assets/top-basil.webp',
     'assets/focaccia.webp','assets/rosemary.webp','assets/soup-tomato.webp','assets/crouton.webp',
     'assets/hotchoco.webp','assets/espresso.webp','assets/marshmallow.webp'].forEach(src => {
      LC.loadImg(src).then(im => {
        imgCache[src] = im;
        if(src === 'assets/table-wood.webp') tableImg = im;
      }).catch(() => {});
    });
  }

  function applyBites(c, posList, bites, cx, cy){
    if(!bites) return;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    for(let i = 0; i < Math.min(bites, posList.length); i++){
      const [dx, dy] = posList[i];
      const x = cx + dx, y = cy + dy;
      const R = 76 - i * 4;
      const g = c.createRadialGradient(x, y, R * 0.62, x, y, R);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.8, 'rgba(0,0,0,.95)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  /* ---------- 김 모락모락 & 반짝이 ---------- */
  function drawSteam(c, t){
    const hasSteam = (K.dish === 'soup' && K.soup.bites < 3) || (K.dish === 'drink' && K.drink.sips < 3) || (K.dish === 'pasta' && K.pasta.bites < 3);
    if(!hasSteam) return;
    const cx = 450, top = K.dish === 'drink' ? (K.drink.kind === 'hotchoco' ? 300 : 330) : 300;
    for(let i = 0; i < 4; i++){
      const x0 = cx - 60 + i * 40;
      const ph = t * 0.0012 + i * 1.7;
      c.save();
      c.strokeStyle = 'rgba(255,250,240,' + (0.20 + 0.08 * Math.sin(ph)).toFixed(3) + ')';
      c.lineWidth = 13;
      c.lineCap = 'round';
      c.filter = 'blur(4px)';
      c.beginPath();
      for(let k = 0; k <= 12; k++){
        const yy = top - k * 12;
        const xx = x0 + Math.sin(ph + k * 0.55) * 14 * (1 + k * 0.08);
        if(k === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy);
      }
      c.stroke();
      c.restore();
    }
  }

  function drawFrame(t, dt){
    if(!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // 탁자 (수채화 나무 결)
    if(tableImg){
      ctx.drawImage(tableImg, 50, 0, 800, 640, 0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#7a5636'); g.addColorStop(1, '#4b2f1c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // 따뜻한 등불 빛 + 비네트
    const warm = ctx.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.45, 560);
    warm.addColorStop(0, 'rgba(255,226,170,.20)');
    warm.addColorStop(0.62, 'rgba(255,214,150,.05)');
    warm.addColorStop(1, 'rgba(24,13,6,.42)');
    ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
    // 접시 그림자
    const sh = ctx.createRadialGradient(450, 520, 20, 450, 520, 260);
    sh.addColorStop(0, 'rgba(20,10,4,.34)'); sh.addColorStop(1, 'rgba(20,10,4,0)');
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.ellipse(450, 525, 245, 62, 0, 0, Math.PI * 2); ctx.fill();

    drawDishLayer(t);
    ctx.drawImage(dishCanvas, 0, 0);
    drawSteam(ctx, t);

    // 반짝이
    for(let i = K.fx.length - 1; i >= 0; i--){
      const p = K.fx[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.life -= dt / p.max;
      if(p.life <= 0){ K.fx.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = Math.round(p.size) + 'px "Apple SD Gothic Neo", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(p.emoji, p.x, p.y);
      ctx.restore();
    }
  }

  function addFx(x, y, emojis, n){
    for(let i = 0; i < (n || 4); i++){
      K.fx.push({
        x: x + rnd(-24, 24), y: y + rnd(-16, 16),
        vx: rnd(-26, 26), vy: rnd(-70, -24),
        life: 1, max: rnd(0.7, 1.25), size: rnd(22, 34),
        emoji: LC.pick(emojis)
      });
    }
  }

  /* ---------- 조작 ---------- */
  function badge(text, ms){
    const el = LC.$('kitchen-badge');
    if(!el) return;
    if(!text){ el.hidden = true; return; }
    el.textContent = text;
    el.hidden = false;
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    clearTimeout(badge._t);
    badge._t = setTimeout(() => { el.hidden = true; }, ms || 1900);
  }

  function addPastaTopping(kind){
    const st = K.pasta;
    if(st.bites >= 4){ badge('다 먹었어요! 🧹 새로 차려요', 1400); return; }
    const a = rnd(0, 6.28), r = Math.sqrt(Math.random());
    st.tops.push({
      kind,
      x: 450 + Math.cos(a) * r * 112,
      y: 386 + Math.sin(a) * r * 70,
      rot: rnd(-0.6, 0.6),
      sc: rnd(0.86, 1.08),
      t0: performance.now()
    });
    try{ LC.sfx.plop(); }catch(e){}
    addFx(450 + rnd(-60, 60), 370 + rnd(-30, 30), ['✨','🍃'], 2);
  }
  function addFocaccia(kind){
    const st = K.focaccia;
    if(st.bites >= 4){ badge('다 먹었어요! 🧹 새로 차려요', 1400); return; }
    const a = rnd(0, 6.28), r = Math.sqrt(Math.random());
    st[kind].push({
      x: 450 + Math.cos(a) * r * 128,
      y: 382 + Math.sin(a) * r * 78,
      rot: rnd(-0.9, 0.9),
      sc: rnd(0.86, 1.06),
      t0: performance.now()
    });
    try{ LC.sfx.plop(); }catch(e){}
  }
  function addOil(){
    const st = K.focaccia;
    if(st.bites >= 4) return;
    const a = rnd(0, 6.28), r = Math.sqrt(Math.random());
    st.oil.push({
      x: 450 + Math.cos(a) * r * 135,
      y: 384 + Math.sin(a) * r * 84,
      r: rnd(4.5, 8.5)
    });
    try{ LC.sfx.oilDrizzle(); }catch(e){}
    if(st.oil.length > 220) st.oil.splice(0, 40);
  }
  function addSoup(kind){
    const st = K.soup;
    if(st.bites >= 4){ badge('다 먹었어요! 🧹 새로 차려요', 1400); return; }
    if(kind === 'cream'){
      st.cream++;
      try{ LC.sfx.sauceSpoon(); }catch(e){}
      addFx(450, 360, ['🥛','✨'], 2);
      return;
    }
    const a = rnd(0, 6.28), r = Math.sqrt(Math.random());
    st[kind].push({
      x: 450 + Math.cos(a) * r * 98,
      y: 380 + Math.sin(a) * r * 62,
      rot: rnd(-0.8, 0.8),
      t0: performance.now()
    });
    try{ LC.sfx.plop(); }catch(e){}
  }
  function addDrinkTop(kind){
    const st = K.drink;
    if(st.kind !== 'hotchoco'){ badge('에스프레소에는 마시멜로를 안 올려요 ☕', 1500); return; }
    if(st.sips >= 3){ badge('다 마셨어요! 새로 차려요 🧹', 1400); return; }
    const a = rnd(0, 6.28), r = Math.sqrt(Math.random());
    st.marsh.push({
      x: 450 + Math.cos(a) * r * 62,
      y: 318 + Math.sin(a) * r * 26,
      rot: rnd(-0.5, 0.5)
    });
    try{ LC.sfx.plop(); }catch(e){}
  }

  function yum(){
    if(K.dish === 'drink'){
      const st = K.drink;
      if(st.sips >= 3){ badge('다 마셨어요! 🧹 새로 차려요', 1300); return; }
      st.sips++;
      try{
        LC.sfx.noise({ dur: .26, vol: .11, type: 'bandpass', f: 620, f2: 1500, q: 3.2, attack: .05 });
        LC.sfx.tone({ f: 380, f2: 700, type: 'sine', dur: .2, vol: .08, delay: .04 });
        LC.sfx.tone({ f: 220, f2: 100, type: 'triangle', dur: .14, vol: .10, delay: .27 });
      }catch(e){}
      addFx(450 + rnd(-30, 30), 300, ['♨️','😋'], 3);
      if(st.sips >= 3){
        badge('슥— 다 마셨어요! 😋', 1900);
        try{ LC.sfx.ding(); LC.host.cheer('kitchen', '후아~ 따뜻하다! 😋'); }catch(e){}
      } else badge('홀짝~ 😋', 900);
      return;
    }
    const st = curState();
    if(st.bites >= 4){ badge('다 먹었어요! 🧹 새로 차려요', 1300); return; }
    st.bites++;
    try{ LC.sfx.bite(); if(st.bites === 1 || st.bites === 3) LC.sfx.nom(); }catch(e){}
    const pos = BITE_POS[K.dish][st.bites - 1] || [0, 0];
    addFx(450 + pos[0], 392 + pos[1], ['😋','냠','✨'], 3);
    if(st.bites >= 4){
      badge('냠냠! 다 먹었어요 😋', 2200);
      try{ LC.sfx.ding(); LC.host.cheer('kitchen'); }catch(e){}
    } else badge('냠냠~ 😋', 900);
  }

  function resetDish(){
    if(K.dish === 'pasta') K.pasta = { sauce: K.pasta.sauce, tops: [], bites: 0 };
    else if(K.dish === 'focaccia') K.focaccia = { oil: [], rosemary: [], bites: 0 };
    else if(K.dish === 'soup') K.soup = { crouton: [], basil: [], cream: 0, bites: 0 };
    else K.drink = { kind: K.drink.kind, marsh: [], sips: 0 };
    K.fx = [];
    badge(null);
    try{ LC.sfx.sweep(); }catch(e){}
    LC.toast('🧹 식탁을 새로 차렸어요!', 1500);
  }

  function syncPanels(){
    document.querySelectorAll('#kitchen-tabs .tab').forEach(b => b.classList.toggle('on', b.getAttribute('data-kitchen-tab') === K.dish));
    const map = { pasta: 'kitchen-pasta-panel', focaccia: 'kitchen-focaccia-panel', soup: 'kitchen-soup-panel', drink: 'kitchen-drink-panel' };
    Object.keys(map).forEach(k => { const el = LC.$(map[k]); if(el) el.hidden = k !== K.dish; });
  }
  function setDish(d){
    K.dish = d;
    syncPanels();
    badge(null);
    try{ LC.sfx.popSoft(); }catch(e){}
  }

  function init(){
    canvas = LC.$('kitchen-canvas');
    if(!canvas) return;
    ctx = canvas.getContext('2d');
    dishCanvas = document.createElement('canvas');
    dishCanvas.width = W; dishCanvas.height = H;
    dishCtx = dishCanvas.getContext('2d');
    preloadKitchen();

    document.querySelectorAll('#kitchen-tabs .tab').forEach(b => LC.tap(b, () => setDish(b.getAttribute('data-kitchen-tab'))));
    document.querySelectorAll('#pasta-sauce .seg-btn').forEach(b => LC.tap(b, () => {
      K.pasta.sauce = b.getAttribute('data-sauce');
      document.querySelectorAll('#pasta-sauce .seg-btn').forEach(x => x.classList.toggle('on', x === b));
      try{ LC.sfx.sauceSpoon(); }catch(e){}
    }));
    document.querySelectorAll('#pasta-toppings .chip').forEach(b => LC.tap(b, () => addPastaTopping(b.getAttribute('data-topping'))));
    const oilBtn = LC.$('focaccia-oil');
    if(oilBtn){
      const startOil = (e) => {
        if(e.cancelable) e.preventDefault();
        if(K.dish !== 'focaccia') return;
        addOil();
        clearInterval(oilHold);
        oilHold = setInterval(addOil, 170);
        oilBtn.classList.add('holding');
      };
      const stopOil = () => { clearInterval(oilHold); oilHold = null; oilBtn.classList.remove('holding'); };
      oilBtn.addEventListener('pointerdown', startOil);
      oilBtn.addEventListener('pointerup', stopOil);
      oilBtn.addEventListener('pointercancel', stopOil);
      oilBtn.addEventListener('pointerleave', stopOil);
      oilBtn.addEventListener('keydown', (e) => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); addOil(); } });
    }
    document.querySelectorAll('[data-focaccia]').forEach(b => LC.tap(b, () => addFocaccia(b.getAttribute('data-focaccia'))));
    document.querySelectorAll('#soup-toppings .chip').forEach(b => LC.tap(b, () => addSoup(b.getAttribute('data-soup'))));
    document.querySelectorAll('#drink-kind .seg-btn').forEach(b => LC.tap(b, () => {
      K.drink.kind = b.getAttribute('data-drink');
      K.drink.sips = 0;
      document.querySelectorAll('#drink-kind .seg-btn').forEach(x => x.classList.toggle('on', x === b));
      try{ LC.sfx.sauceSpoon(); }catch(e){}
    }));
    document.querySelectorAll('#drink-toppings .chip').forEach(b => LC.tap(b, () => addDrinkTop(b.getAttribute('data-drinktop'))));
    LC.tap(LC.$('kitchen-yum'), () => yum());
    LC.tap(LC.$('kitchen-reset'), () => resetDish());

    // 음식을 콕 눌러도 한 입!
    canvas.addEventListener('pointerdown', (e) => {
      if(e.cancelable) e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * W;
      const y = (e.clientY - r.top) / r.height * H;
      if(Math.hypot(x - 450, (y - 392) * 1.25) < 230) yum();
    });
    syncPanels();
  }

  function frame(now){
    if(!active) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    drawFrame(now, dt);
    raf = requestAnimationFrame(frame);
  }

  LC.rooms.kitchen = {
    enter(){
      active = true;
      lastT = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    },
    leave(){
      active = false;
      cancelAnimationFrame(raf);
      clearInterval(oilHold); oilHold = null;
      const ob = LC.$('focaccia-oil');
      if(ob) ob.classList.remove('holding');
    },
    state: K,
    debug: { setDish, yum, resetDish, addPastaTopping, addOil, addFocaccia, addSoup, addDrinkTop, drawFrame }
  };

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
