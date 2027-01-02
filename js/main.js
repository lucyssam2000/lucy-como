/* =========================================================
   🇮🇹 루시의 꼬모 별장 — main.js
   시작 · 입장/허브 빗줄기 오버레이
   ========================================================= */
(function(){
  'use strict';
  const LC = window.LC;

  function makeSceneRain(canvasId, density, opts){
    opts = opts || {};
    const canvas = LC.$(canvasId);
    if(!canvas) return { start(){}, stop(){} };
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, dpr = 1, raf = 0, active = false, last = 0;
    let drops = [], splashes = [];

    function resize(){
      const r = canvas.getBoundingClientRect();
      if(!r.width || !r.height) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    }
    function newDrop(init){
      const near = Math.random() > 0.55;
      return {
        x: Math.random() * (w + 120) - 60,
        y: init ? Math.random() * h : -40 - Math.random() * 120,
        len: (near ? 22 : 12) + Math.random() * (near ? 26 : 16),
        spd: (near ? 780 : 520) + Math.random() * 380,
        alpha: near ? 0.16 + Math.random() * 0.20 : 0.07 + Math.random() * 0.10,
        wd: near ? 1.4 : 0.9,
        wind: (opts.wind == null ? 90 : opts.wind) + Math.random() * 40
      };
    }
    function build(){
      const count = Math.round(density * Math.max(0.6, Math.min(1.6, w / 390)));
      drops = [];
      for(let i = 0; i < count; i++) drops.push(newDrop(true));
      splashes = [];
    }
    function frame(now){
      if(!active) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      for(const d of drops){
        d.y += d.spd * dt;
        d.x += d.wind * dt;
        if(d.y - d.len > h || d.x > w + 70){
          Object.assign(d, newDrop(false));
        }
        ctx.strokeStyle = 'rgba(220,236,255,' + d.alpha.toFixed(3) + ')';
        ctx.lineWidth = d.wd;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.wind * (d.len / d.spd), d.y - d.len);
        ctx.stroke();
        // 바닥에 톡 튀는 물방울
        if(d.y > h - 6 && Math.random() < 0.25 && splashes.length < 26){
          splashes.push({ x: d.x, y: h - 3 - Math.random() * 12, r: 1.5, max: 12 + Math.random() * 12, a: 0.32 });
        }
      }
      for(let i = splashes.length - 1; i >= 0; i--){
        const s = splashes[i];
        s.r += dt * 44; s.a -= dt * 1.1;
        if(s.a <= 0.02 || s.r > s.max){ splashes.splice(i, 1); continue; }
        ctx.strokeStyle = 'rgba(220,236,255,' + s.a.toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
      }
      raf = requestAnimationFrame(frame);
    }
    function start(){
      active = true;
      resize();
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }
    function stop(){
      active = false;
      cancelAnimationFrame(raf);
    }
    window.addEventListener('resize', () => { if(active) resize(); });
    return { start, stop };
  }

  const entryRain = makeSceneRain('entry-rain', 104, { wind: 105 });
  const hubRain = makeSceneRain('hub-rain', 66, { wind: 85 });

  LC.rooms.entry = {
    enter(){ entryRain.start(); },
    leave(){ entryRain.stop(); }
  };
  LC.rooms.hub = {
    enter(){ hubRain.start(); },
    leave(){ hubRain.stop(); }
  };

  function boot(){
    LC.init();
    // 첫 화면이 입장이면 빗줄기 시작 (해시로 다른 방에 바로 들어온 경우 제외)
    if(LC.current === 'entry') entryRain.start();
    else if(LC.current === 'hub') hubRain.start();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

/* 📵 롱프레스(길게 누르기) 이미지 저장·복사 메뉴 방지 — 모든 요소·모든 방 (입력칸만 예외) */
(function(){
  'use strict';
  window.addEventListener('contextmenu', function(e){
    var t = e.target;
    if(!t || (t.tagName !== 'INPUT' && t.tagName !== 'TEXTAREA' && !t.isContentEditable)) e.preventDefault();
  }, { capture: true });
  window.addEventListener('dragstart', function(e){
    var t = e.target;
    if(t && t.tagName === 'IMG' && !t.hasAttribute('draggable')) e.preventDefault();
  }, { capture: true });
})();
