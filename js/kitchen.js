/* =========================================================
   🍝 통나무 주방 — kitchen.js  (v2.0)
   · 크게 키운 파스타 · 포카치아 · 토마토 수프 · 핫초코/에스프레소
   · 100% 통일 조작: 아래에서 재료를 고르고 → 그릇(접시·빵·수프·머그)을
     손가락으로 톡톡 누르면 그 자리에 재료가 생겨요!
   · 😋 냠냠: 접시·그릇·도마·머그는 그대로! 스마일과 함께 음식만
     차곡차곡 비워져요 (destination-out으로 접시를 뚫지 않아요)
   ========================================================= */
(function(){
  'use strict';
  const LC = window.LC;
  const W = 900, H = 720;
  const MAX_BITES = 4, MAX_SIPS = 3;

  const TOPPING_INFO = {
    shrimp:   { img: 'assets/top-shrimp.webp',    size: 88 },
    mushroom: { img: 'assets/top-mushroom.webp',  size: 82 },
    bacon:    { img: 'assets/top-bacon.webp',     size: 92 },
    basil:    { img: 'assets/top-basil.webp',     size: 74 },
    rosemary: { img: 'assets/rosemary.webp',      size: 98 },
    crouton:  { img: 'assets/crouton.webp',       size: 72 },
    marshmallow: { img: 'assets/marshmallow.webp', size: 56 }
  };

  const K = {
    dish: 'pasta',
    sel: { pasta: 'shrimp', focaccia: 'oil', soup: 'crouton', drink: 'marshmallow' },
    pasta: { sauce: 'cream', tops: [], bites: 0 },
    focaccia: { oil: [], rosemary: [], bites: 0 },
    soup: { crouton: [], basil: [], cream: [], bites: 0 },
    drink: { kind: 'hotchoco', marsh: [], sips: 0 },
    fx: [], crumbs: []
  };

  /* 음식 그림 좌표(스프라이트 기준) — food = 재료를 놓는 음식 표면 타원 */
  const GEOS = {
    pasta:    { cx: 450, cy: 356, size: 600, iw: 420, ih: 303, src: 'assets/pasta-plain.webp', empty: 'assets/empty-pasta.webp',
                food: { cx: 210, cy: 150, rx: 154, ry: 99 } },
    focaccia: { cx: 450, cy: 356, size: 560, iw: 420, ih: 304, src: 'assets/focaccia.webp', empty: 'assets/empty-focaccia.webp',
                food: { cx: 203, cy: 133, rx: 150, ry: 86 } },
    soup:     { cx: 450, cy: 382, size: 560, iw: 420, ih: 406, src: 'assets/soup-tomato.webp', empty: 'assets/empty-soup.webp',
                food: { cx: 210.5, cy: 135, rx: 158, ry: 80 } }
  };
  const DRINK_GEOS = {
    hotchoco: { cx: 450, cy: 362, size: 460, iw: 335, ih: 360, src: 'assets/hotchoco.webp', empty: 'assets/empty-hotchoco.webp',
                food: { cx: 162, cy: 150, rx: 84, ry: 30 } },
    espresso: { cx: 450, cy: 362, size: 440, iw: 340, ih: 289, src: 'assets/espresso.webp', empty: 'assets/empty-espresso.webp',
                food: { cx: 169, cy: 70.5, rx: 84, ry: 35 } }
  };
  function geoFor(){ return K.dish === 'drink' ? DRINK_GEOS[K.drink.kind] : GEOS[K.dish]; }
  function ellipseOf(g){
    const sc = g.size / Math.max(g.iw, g.ih);
    const left = g.cx - g.iw * sc / 2, top = g.cy - g.ih * sc / 2;
    return { x: left + g.food.cx * sc, y: top + g.food.cy * sc, rx: g.food.rx * sc, ry: g.food.ry * sc, sc: sc, left: left, top: top };
  }

  let canvas, ctx, dishCanvas, dishCtx, tableImg;
  let active = false, raf = 0, lastT = 0;

  function rnd(a, b){ return a + Math.random() * (b - a); }
  function curState(){
    if(K.dish === 'pasta') return K.pasta;
    if(K.dish === 'focaccia') return K.focaccia;
    if(K.dish === 'soup') return K.soup;
    return K.drink;
  }
  function isFull(st){ return K.dish === 'drink' ? st.sips >= MAX_SIPS : st.bites >= MAX_BITES; }
  function eatenCount(){ const st = curState(); return K.dish === 'drink' ? st.sips : st.bites; }
  function eatenMax(){ return K.dish === 'drink' ? MAX_SIPS : MAX_BITES; }

  /* ---------- 먹은 자리 (음식 표면 타원 안의 4입 / 음료 3모금) ---------- */
  function eatenEllipses(E){
    const n = eatenCount();
    const list = [];
    if(n <= 0) return list;
    if(K.dish === 'drink'){
      // 위(입술 쪽)부터 아래로 차곡차곡 비워져요
      if(n === 1) list.push({ x: E.x, y: E.y - E.ry * 0.55, rx: E.rx * 1.18, ry: E.ry * 1.05 });
      else if(n === 2) list.push({ x: E.x, y: E.y - E.ry * 0.35, rx: E.rx * 1.3, ry: E.ry * 1.95 });
      return list;
    }
    const spots = [[-0.46, -0.36], [0.48, -0.32], [-0.42, 0.4], [0.5, 0.42]];
    const r = E.ry * 0.72;
    for(let i = 0; i < Math.min(n, spots.length); i++){
      list.push({ x: E.x + E.rx * spots[i][0], y: E.y + E.ry * spots[i][1], rx: r * 1.12, ry: r });
    }
    return list;
  }

  /* ---------- 음식 그리기 (오프스크린) ---------- */
  function drawDishLayer(t){
    const c = dishCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    const g = geoFor();
    const E = ellipseOf(g);
    const st = curState();

    // 1) 접시·그릇·도마·머그는 항상 통째로 바닥에 깔려 있어요 (절대 사라지지 않음!)
    drawSpriteCentered(c, g.empty, g.cx, g.cy, g.size);
    if(isFull(st)) return;          // 다 먹으면 깨끗한 그릇만 남아요

    // 2) 음식: 먹은 자리는 evenodd 클립으로 비우고, 그 바깥에만 음식을 그려요
    c.save();
    if(K.dish !== 'drink') clipOutsideEaten(c, E);

    if(K.dish === 'pasta'){
      drawSpriteCentered(c, g.src, g.cx, g.cy, g.size);
      // 소스 (음식 표면 안쪽에만)
      c.save();
      clipEllipse(c, E, 1.0);
      c.globalAlpha = 0.94;
      drawSpriteCentered(c, st.sauce === 'cream' ? 'assets/sauce-cream.webp' : 'assets/sauce-tomato.webp', E.x, E.y - E.ry * 0.04, 356);
      c.restore();
      // 토핑 (누른 자리에 그대로!)
      st.tops.forEach(tp => {
        const info = TOPPING_INFO[tp.kind];
        if(!info) return;
        c.save();
        c.translate(tp.x, tp.y);
        c.rotate(tp.rot);
        const pop = tp.t0 ? Math.min(1, (t - tp.t0) / 200) : 1;
        const sc = (tp.sc || 1) * (0.45 + 0.55 * (1 - Math.pow(1 - pop, 3)));
        drawImg(c, info.img, -info.size * sc / 2, -info.size * sc / 2, info.size * sc, info.size * sc);
        c.restore();
      });
    } else if(K.dish === 'focaccia'){
      drawSpriteCentered(c, g.src, g.cx, g.cy, g.size);
      // 올리브 오일 — 누른 자리에 반짝이는 황금빛 방울 + 흐르는 오일 줄기
      st.oil.forEach(o => drawOil(c, o, t));
      // 로즈마리
      st.rosemary.forEach(tp => {
        const info = TOPPING_INFO.rosemary;
        c.save();
        c.translate(tp.x, tp.y); c.rotate(tp.rot);
        const pop = tp.t0 ? Math.min(1, (t - tp.t0) / 200) : 1;
        const sc = (tp.sc || 1) * (0.45 + 0.55 * (1 - Math.pow(1 - pop, 3)));
        drawImg(c, info.img, -info.size * sc / 2, -info.size * sc / 2, info.size * sc, info.size * sc);
        c.restore();
      });
    } else if(K.dish === 'soup'){
      drawSpriteCentered(c, g.src, g.cx, g.cy, g.size);
      // 크루통·바질·크림은 수프 표면 타원 안쪽으로 단단히 가둬요 (그릇 밖으로 절대 안 넘침!)
      c.save();
      clipEllipse(c, E, 0.985);
      // 크림 한 바퀴 (누른 자리에 소용돌이)
      st.cream.forEach(cr => {
        c.save();
        c.translate(cr.x, cr.y);
        c.rotate(cr.rot);
        c.strokeStyle = 'rgba(255,248,234,.9)';
        c.lineWidth = 9; c.lineCap = 'round';
        c.beginPath();
        const turns = 1.75, steps = 46, maxR = cr.r;
        for(let i = 0; i <= steps; i++){
          const a = i / steps * Math.PI * 2 * turns;
          const rr = maxR * (i / steps);
          const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.62;
          if(i === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
        c.restore();
      });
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
        drawImg(c, info.img, -info.size * 0.82 / 2, -info.size * 0.82 / 2, info.size * 0.82, info.size * 0.82);
        c.restore();
      });
      c.restore();
    } else {
      // 핫초코 / 에스프레소 — 마시는 동안 위에서부터 차곡차곡 비워져요 (머그는 그대로!)
      const sipping = eatenCount() > 0;
      c.save();
      if(sipping) drinkContentClip(c, E);
      drawSpriteCentered(c, g.src, g.cx, g.cy, g.size);
      if(sipping) drawMarshmallows(c, st);
      c.restore();
      if(!sipping){
        c.save();
        clipEllipse(c, E, 1.06);
        drawMarshmallows(c, st);
        c.restore();
      }
    }
    c.restore();
  }

  function drawMarshmallows(c, st){
    const info = TOPPING_INFO.marshmallow;
    st.marsh.forEach(tp => {
      c.save(); c.translate(tp.x, tp.y); c.rotate(tp.rot);
      drawImg(c, info.img, -info.size / 2, -info.size / 2, info.size, info.size);
      c.restore();
    });
  }

  /* 음료가 담긴 ‘안쪽’ 영역(입구 타원 + 핫초코 휘핑크림)만 남기고,
     마신 높이(lineY) 위쪽은 잘라내요 — 머그·컵 몸통은 절대 잘리지 않아요 */
  function drinkContentClip(c, E){
    const n = eatenCount();
    c.beginPath();
    c.ellipse(E.x, E.y, E.rx, E.ry, 0, 0, Math.PI * 2);
    if(K.dish === 'drink' && K.drink.kind === 'hotchoco'){
      c.moveTo(E.x + 8 + E.rx * 0.9, E.y - E.ry * 1.05);
      c.ellipse(E.x + 8, E.y - E.ry * 1.05, E.rx * 0.9, E.ry * 1.75, 0, 0, Math.PI * 2);
    }
    c.clip();
    const lineY = n === 1 ? E.y - E.ry * 0.5 : E.y + E.ry * 0.25;
    c.beginPath();
    c.rect(0, lineY, W, H - lineY);
    c.clip();
  }

  function clipEllipse(c, E, k){
    c.beginPath();
    c.ellipse(E.x, E.y, E.rx * (k || 1), E.ry * (k || 1), 0, 0, Math.PI * 2);
    c.clip();
  }
  /* 전체 사각형 + 먹은 타원들 → evenodd 로 '먹은 자리 바깥'만 클립 */
  function clipOutsideEaten(c, E){
    const list = eatenEllipses(E);
    c.beginPath();
    c.rect(0, 0, W, H);
    list.forEach(e => {
      c.moveTo(e.x + e.rx, e.y);
      c.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, Math.PI * 2);
    });
    c.clip('evenodd');
  }

  /* ---------- 올리브 오일 (반짝이는 황금빛 오일 웅덩이 + 흐르는 줄기) ---------- */
  function oilBlobPath(c, rx, ry, seed){
    const N = 26;
    c.beginPath();
    for(let i = 0; i <= N; i++){
      const a = i / N * Math.PI * 2;
      const wob = 1 + 0.13 * Math.sin(a * 3 + seed) + 0.08 * Math.sin(a * 5 + seed * 2.3) + 0.05 * Math.sin(a * 2 - seed);
      const x = Math.cos(a) * rx * wob, y = Math.sin(a) * ry * wob;
      if(i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }
  function drawOil(c, o, t){
    const pop = o.t0 ? Math.min(1, (t - o.t0) / 240) : 1;
    const sc = 0.45 + 0.55 * (1 - Math.pow(1 - pop, 3));
    const r = o.r * sc;
    const seed = (o.x * 0.013 + o.y * 0.021) % 6.28;
    c.save();
    c.translate(o.x, o.y);

    // 1) 흐르는 오일 줄기 (탭한 자리를 가로지르는 반짝이는 물줄기)
    c.save();
    c.rotate(o.stream);
    const L = r * 2.4;
    const lg = c.createLinearGradient(-L, 0, L, 0);
    lg.addColorStop(0, 'rgba(236,204,90,0)');
    lg.addColorStop(0.22, 'rgba(248,222,116,.9)');
    lg.addColorStop(0.78, 'rgba(250,228,124,.9)');
    lg.addColorStop(1, 'rgba(236,204,90,0)');
    c.strokeStyle = lg;
    c.lineWidth = Math.max(9, r * 0.42);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-L, -r * 0.22);
    c.quadraticCurveTo(0, r * 0.28, L, -r * 0.16);
    c.stroke();
    c.strokeStyle = 'rgba(255,254,232,.95)';
    c.lineWidth = Math.max(2.6, r * 0.1);
    c.beginPath();
    c.moveTo(-L * 0.7, -r * 0.32);
    c.quadraticCurveTo(0, r * 0.12, L * 0.7, -r * 0.26);
    c.stroke();
    c.restore();

    // 2) 황금빛 오일 웅덩이 (넓고 납작한 유광 웅덩이 — 위에 유광 하이라이트)
    c.rotate(o.rot);
    const RX = r * 1.62, RY = r * 0.72;
    const g = c.createRadialGradient(-RX * 0.3, -RY * 0.3, r * 0.05, 0, 0, RX * 1.05);
    g.addColorStop(0, 'rgba(255,248,196,.97)');
    g.addColorStop(0.42, 'rgba(250,220,108,.94)');
    g.addColorStop(0.8, 'rgba(216,170,52,.9)');
    g.addColorStop(1, 'rgba(156,114,26,.62)');
    c.save();
    c.shadowColor = 'rgba(255,206,96,.8)';
    c.shadowBlur = 14;
    c.fillStyle = g;
    oilBlobPath(c, RX, RY, seed);
    c.fill();
    c.restore();
    c.lineWidth = Math.max(1.6, r * 0.05);
    c.strokeStyle = 'rgba(132,92,20,.55)';
    oilBlobPath(c, RX, RY, seed);
    c.stroke();
    // 반짝 하이라이트 (윗면 유광)
    c.save();
    c.fillStyle = 'rgba(255,255,242,.96)';
    c.beginPath();
    c.ellipse(-RX * 0.34, -RY * 0.34, RX * 0.4, RY * 0.22, -0.16, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,246,.92)';
    c.beginPath();
    c.ellipse(RX * 0.34, RY * 0.1, RX * 0.12, RY * 0.14, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,240,.85)';
    c.beginPath();
    c.ellipse(RX * 0.02, RY * 0.42, RX * 0.22, RY * 0.1, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    // 옆에 튄 작은 기름방울
    c.fillStyle = 'rgba(250,220,104,.92)';
    c.beginPath(); c.ellipse(-RX * 1.12, RY * 0.95, r * 0.3, r * 0.18, 0.3, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(RX * 1.02, -RY * 1.0, r * 0.22, r * 0.14, -0.3, 0, Math.PI * 2); c.fill();
    c.restore();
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
    ['assets/table-wood.webp','assets/pasta-plain.webp','assets/empty-pasta.webp','assets/sauce-cream.webp','assets/sauce-tomato.webp',
     'assets/top-shrimp.webp','assets/top-mushroom.webp','assets/top-bacon.webp','assets/top-basil.webp',
     'assets/focaccia.webp','assets/empty-focaccia.webp','assets/rosemary.webp',
     'assets/soup-tomato.webp','assets/empty-soup.webp','assets/crouton.webp',
     'assets/hotchoco.webp','assets/empty-hotchoco.webp','assets/espresso.webp','assets/empty-espresso.webp','assets/marshmallow.webp'].forEach(src => {
      LC.loadImg(src).then(im => {
        imgCache[src] = im;
        if(src === 'assets/table-wood.webp') tableImg = im;
      }).catch(() => {});
    });
  }

  /* ---------- 김 모락모락 & 반짝이 & 부스러기 ---------- */
  function drawSteam(c, t){
    const st = curState();
    if(isFull(st)) return;
    if(K.dish === 'focaccia') return;              // 빵은 김 없음
    const g = geoFor();
    const E = ellipseOf(g);
    const top = E.y - E.ry - 26;
    const cx = E.x, half = E.rx * 0.36;
    for(let i = 0; i < 4; i++){
      const x0 = cx - half + i * (half * 2 / 3);
      const ph = t * 0.0012 + i * 1.7;
      c.save();
      c.strokeStyle = 'rgba(255,250,240,' + (0.20 + 0.08 * Math.sin(ph)).toFixed(3) + ')';
      c.lineWidth = 14;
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
      const gd = ctx.createLinearGradient(0, 0, 0, H);
      gd.addColorStop(0, '#7a5636'); gd.addColorStop(1, '#4b2f1c');
      ctx.fillStyle = gd; ctx.fillRect(0, 0, W, H);
    }
    // 따뜻한 등불 빛 + 비네트
    const warm = ctx.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.45, 560);
    warm.addColorStop(0, 'rgba(255,226,170,.20)');
    warm.addColorStop(0.62, 'rgba(255,214,150,.05)');
    warm.addColorStop(1, 'rgba(24,13,6,.42)');
    ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
    // 그릇 그림자
    const g = geoFor();
    const E = ellipseOf(g);
    const sh = ctx.createRadialGradient(E.x, E.y + E.ry * 0.95, 20, E.x, E.y + E.ry * 0.95, E.rx * 1.25);
    sh.addColorStop(0, 'rgba(20,10,4,.34)'); sh.addColorStop(1, 'rgba(20,10,4,0)');
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.ellipse(E.x, E.y + E.ry * 0.95, E.rx * 1.3, E.ry * 0.42, 0, 0, Math.PI * 2); ctx.fill();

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
    // 부스러기 (작은 빵가루 톡톡)
    for(let i = K.crumbs.length - 1; i >= 0; i--){
      const cr = K.crumbs[i];
      cr.x += cr.vx * dt; cr.y += cr.vy * dt; cr.vy += 260 * dt; cr.life -= dt / cr.max;
      if(cr.life <= 0 || cr.y > H + 10){ K.crumbs.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, cr.life));
      ctx.fillStyle = cr.color;
      ctx.beginPath(); ctx.arc(cr.x, cr.y, cr.r, 0, Math.PI * 2); ctx.fill();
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
  function addCrumbs(x, y, n){
    for(let i = 0; i < (n || 8); i++){
      K.crumbs.push({
        x: x + rnd(-26, 26), y: y + rnd(-14, 14),
        vx: rnd(-46, 46), vy: rnd(-96, -30),
        r: rnd(2, 4.4), life: 1, max: rnd(0.55, 0.95),
        color: LC.pick(['#e2b264', '#c98d42', '#f1d49a', '#a86e30'])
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
  function smile(){
    const el = LC.$('kitchen-smile');
    if(!el) return;
    el.textContent = LC.pick(['😋', '😊', '😄', '😋']);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  }

  /* 손가락으로 누른 자리에 재료 놓기 (모든 음식 공통 100% 통일!) */
  function placeAt(x, y){
    const st = curState();
    if(isFull(st)){ badge('다 먹었어요! 🧹 새로 차려요', 1300); return false; }
    const g = geoFor();
    const E = ellipseOf(g);
    // 누른 지점이 음식 표면 타원 안인지 → 밖이면 살짝 안쪽으로 당겨 놓기
    const dx = (x - E.x) / E.rx, dy = (y - E.y) / E.ry;
    const d = Math.hypot(dx, dy);
    if(d > 1.9){
      badge('👆 그릇 위를 톡톡 눌러 보세요!', 1200);
      try{ LC.sfx.tick(); }catch(e){}
      return false;
    }
    const k = d > 0.86 ? 0.86 / d : 1;
    const px = E.x + (x - E.x) * k, py = E.y + (y - E.y) * k;
    const now = performance.now();

    if(K.dish === 'pasta'){
      const kind = K.sel.pasta;
      st.tops.push({ kind: kind, x: px, y: py, rot: rnd(-0.6, 0.6), sc: rnd(0.9, 1.08), t0: now });
      if(st.tops.length > 70) st.tops.splice(0, 10);
      try{ LC.sfx.plop(); }catch(e){}
      addFx(px, py, ['✨', '🍃'], 2);
    } else if(K.dish === 'focaccia'){
      if(K.sel.focaccia === 'oil'){
        st.oil.push({
          x: px, y: py, r: rnd(40, 54), rot: rnd(-0.35, 0.35), stream: rnd(-0.5, 0.5), t0: now
        });
        if(st.oil.length > 60) st.oil.splice(0, 8);
        try{ LC.sfx.oilDrizzle(); }catch(e){}
        addFx(px, py, ['✨'], 1);
      } else {
        st.rosemary.push({ x: px, y: py, rot: rnd(-0.9, 0.9), sc: rnd(0.86, 1.04), t0: now });
        if(st.rosemary.length > 40) st.rosemary.splice(0, 10);
        try{ LC.sfx.plop(); }catch(e){}
      }
    } else if(K.dish === 'soup'){
      const kind = K.sel.soup;
      if(kind === 'cream'){
        st.cream.push({ x: px, y: py, rot: rnd(-0.5, 0.5), r: rnd(44, 58) });
        if(st.cream.length > 30) st.cream.splice(0, 6);
        try{ LC.sfx.sauceSpoon(); }catch(e){}
      } else {
        st[kind].push({ x: px, y: py, rot: rnd(-0.8, 0.8), t0: now });
        if(st[kind].length > 50) st[kind].splice(0, 10);
        try{ LC.sfx.plop(); }catch(e){}
      }
    } else {
      if(st.kind !== 'hotchoco'){ badge('에스프레소에는 마시멜로를 안 올려요 ☕', 1500); try{ LC.sfx.tick(); }catch(e){} return false; }
      st.marsh.push({ x: px, y: py, rot: rnd(-0.5, 0.5) });
      if(st.marsh.length > 40) st.marsh.splice(0, 8);
      try{ LC.sfx.plop(); }catch(e){}
    }
    return true;
  }

  function yum(){
    const st = curState();
    if(isFull(st)){ badge(K.dish === 'drink' ? '다 마셨어요! 🧹 새로 차려요' : '다 먹었어요! 🧹 새로 차려요', 1300); return; }
    const g = geoFor();
    const E = ellipseOf(g);
    const fullNow = (K.dish === 'drink') ? (st.sips + 1 >= MAX_SIPS) : (st.bites + 1 >= MAX_BITES);
    if(K.dish === 'drink'){
      st.sips += 1;
      try{
        LC.sfx.noise({ dur: .26, vol: .11, type: 'bandpass', f: 620, f2: 1500, q: 3.2, attack: .05 });
        LC.sfx.tone({ f: 380, f2: 700, type: 'sine', dur: .2, vol: .08, delay: .04 });
        LC.sfx.tone({ f: 220, f2: 100, type: 'triangle', dur: .14, vol: .10, delay: .27 });
      }catch(e){}
      addFx(E.x + rnd(-30, 30), E.y - E.ry, ['♨️', '😋'], 3);
    } else {
      st.bites += 1;
      try{ LC.sfx.bite(); if(st.bites === 1 || st.bites === 3) LC.sfx.nom(); }catch(e){}
      // 이번에 먹은 자리 (음식 표면 타원 안쪽)
      const n = st.bites;
      const spots = [[-0.46, -0.36], [0.48, -0.32], [-0.42, 0.4], [0.5, 0.42]];
      const sp = spots[(n - 1) % spots.length];
      const bx = E.x + E.rx * sp[0], by = E.y + E.ry * sp[1];
      addFx(bx, by, ['😋', '✨', '냠'], 3);
      addCrumbs(bx, by, 9);
    }
    smile();
    if(fullNow){
      badge(K.dish === 'drink' ? '슥— 다 마셨어요! 😋' : '냠냠! 다 먹었어요 😋', 2200);
      addFx(E.x, E.y, ['✨', '🌟', '😊'], 5);
      try{ LC.sfx.ding(); LC.host.cheer('kitchen'); }catch(e){}
    } else {
      badge(K.dish === 'drink' ? '홀짝~ 😋' : '냠냠~ 😋', 900);
    }
  }

  function resetDish(){
    if(K.dish === 'pasta') K.pasta = { sauce: K.pasta.sauce, tops: [], bites: 0 };
    else if(K.dish === 'focaccia') K.focaccia = { oil: [], rosemary: [], bites: 0 };
    else if(K.dish === 'soup') K.soup = { crouton: [], basil: [], cream: [], bites: 0 };
    else K.drink = { kind: K.drink.kind, marsh: [], sips: 0 };
    K.fx = []; K.crumbs = [];
    badge(null);
    try{ LC.sfx.sweep(); }catch(e){}
    LC.toast('🧹 식탁을 새로 차렸어요!', 1500);
  }

  function syncPanels(){
    document.querySelectorAll('#kitchen-tabs .tab').forEach(b => b.classList.toggle('on', b.getAttribute('data-kitchen-tab') === K.dish));
    const map = { pasta: 'kitchen-pasta-panel', focaccia: 'kitchen-focaccia-panel', soup: 'kitchen-soup-panel', drink: 'kitchen-drink-panel' };
    Object.keys(map).forEach(k => { const el = LC.$(map[k]); if(el) el.hidden = k !== K.dish; });
    syncSel();
  }
  function syncSel(){
    document.querySelectorAll('#pasta-toppings .chip').forEach(b => b.classList.toggle('on', b.getAttribute('data-topping') === K.sel.pasta));
    document.querySelectorAll('#kitchen-focaccia-panel .chip').forEach(b => b.classList.toggle('on', b.getAttribute('data-focaccia') === K.sel.focaccia));
    document.querySelectorAll('#soup-toppings .chip').forEach(b => b.classList.toggle('on', b.getAttribute('data-soup') === K.sel.soup));
    document.querySelectorAll('#drink-toppings .chip').forEach(b => b.classList.toggle('on', b.getAttribute('data-drinktop') === K.sel.drink));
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
    document.querySelectorAll('#pasta-toppings .chip').forEach(b => LC.tap(b, () => {
      K.sel.pasta = b.getAttribute('data-topping'); syncSel();
      try{ LC.sfx.tick(); }catch(e){}
    }));
    document.querySelectorAll('[data-focaccia]').forEach(b => LC.tap(b, () => {
      K.sel.focaccia = b.getAttribute('data-focaccia'); syncSel();
      try{ LC.sfx.tick(); }catch(e){}
    }));
    document.querySelectorAll('#soup-toppings .chip').forEach(b => LC.tap(b, () => {
      K.sel.soup = b.getAttribute('data-soup'); syncSel();
      try{ LC.sfx.tick(); }catch(e){}
    }));
    document.querySelectorAll('#drink-kind .seg-btn').forEach(b => LC.tap(b, () => {
      K.drink = { kind: b.getAttribute('data-drink'), marsh: [], sips: 0 };
      document.querySelectorAll('#drink-kind .seg-btn').forEach(x => x.classList.toggle('on', x === b));
      try{ LC.sfx.sauceSpoon(); }catch(e){}
      if(K.drink.kind === 'espresso') badge('☕ 따뜻한 에스프레소예요!', 1300);
    }));
    document.querySelectorAll('#drink-toppings .chip').forEach(b => LC.tap(b, () => {
      K.sel.drink = b.getAttribute('data-drinktop'); syncSel();
      try{ LC.sfx.tick(); }catch(e){}
    }));
    LC.tap(LC.$('kitchen-yum'), () => yum());
    LC.tap(LC.$('kitchen-reset'), () => resetDish());

    // 그릇을 손가락으로 톡톡 → 고른 재료가 그 자리에!
    canvas.addEventListener('pointerdown', (e) => {
      if(e.cancelable) e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * W;
      const y = (e.clientY - r.top) / r.height * H;
      placeAt(x, y);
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
    },
    state: K,
    debug: { setDish, yum, resetDish, placeAt, geoFor, ellipseOf, eatenEllipses, drawFrame, selectByChip: (kind) => { if(K.dish === 'pasta') K.sel.pasta = kind; else if(K.dish === 'focaccia') K.sel.focaccia = kind; else if(K.dish === 'soup') K.sel.soup = kind; else K.sel.drink = kind; syncSel(); } }
  };

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
