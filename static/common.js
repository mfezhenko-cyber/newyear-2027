/* Общие помощники для телевизора и телефонов */
(function () {
  "use strict";
  const W = (window.W = {});
  /* кружки гостей — в цветах папок: [фон, буква] */
  const AVA_COLORS = [["#8d2324", "#fff8ec"], ["#3f6b52", "#fff8ec"], ["#f4e2d0", "#8d2324"], ["#c25a4e", "#fff8ec"], ["#24443a", "#f4e2d0"], ["#fffdf8", "#2f5540"], ["#b98a5e", "#fff8ec"], ["#6d8f7b", "#fff8ec"]];
  W.MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  W.MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

  W.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /* текст с подсветкой незаполненного [в квадратных скобках] и переносами строк */
  W.t = (s) => W.esc(s).replace(/\[([^\]]+)\]/g, '<span class="todo">[$1]</span>').replace(/\n/g, "<br>");
  /* «нашёл(ла)», «смешил(а)», «первым(ой)» → по роду человека ("m"/"f"); без рода оставляем как есть */
  W.gform = (s, g) => {
    if (g !== "m" && g !== "f") return s;
    return String(s == null ? "" : s).replace(/([А-Яа-яЁё-]+)\(([а-яё]+)\)/g, (all, stem, suf) => {
      if (g === "m") return stem;
      if (suf === "ой" && /ым$/.test(stem)) return stem.slice(0, -2) + "ой";
      if (suf === "ла" && /ёл$/.test(stem)) return stem.slice(0, -2) + "ла";
      if (suf === "ла" && /л$/.test(stem)) return stem + "а";
      return stem + suf;
    });
  };
  W.gOf = (view, ids) => (ids && ids.length === 1 ? W.guest(view, ids[0]).g : null);
  W.plural = (n, one, few, many) => {
    n = Math.abs(Math.round(n));
    if (n % 10 === 1 && n % 100 !== 11) return one;
    if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) return few;
    return many;
  };
  W.num = (n) => {
    if (n == null || isNaN(n)) return "—";
    const r = Math.round(n * 10) / 10;
    return r.toLocaleString("ru-RU").replace(/ /g, " ");
  };

  W.post = async (url, body) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    let j = {};
    try { j = await r.json(); } catch (e) { /* пусто */ }
    if (!r.ok) throw new Error(j.error || "Ошибка " + r.status);
    return j;
  };

  /* длинный опрос сервера: onView вызывается на каждое изменение */
  W.poll = (role, getKey, onView, onStatus) => {
    let since = 0, session = null, alive = true, fails = 0;
    W.clockOffset = 0;
    async function loop() {
      while (alive) {
        try {
          const key = getKey ? getKey() : "";
          const url = "/api/state?role=" + role + "&since=" + since + "&wait=25" + (key ? "&key=" + encodeURIComponent(key) : "");
          const r = await fetch(url, { cache: "no-store" });
          const v = await r.json();
          if (session && v.session !== session) since = 0;
          session = v.session;
          W.clockOffset = v.now - Date.now() / 1000;
          if (v.v !== since) { since = v.v; onView(v); }
          fails = 0;
          onStatus && onStatus(true);
        } catch (e) {
          fails++;
          onStatus && onStatus(false);
          await new Promise((res) => setTimeout(res, Math.min(4000, 500 * fails)));
        }
      }
    }
    loop();
    return { stop: () => (alive = false), refresh: () => (since = 0) };
  };
  W.serverNow = () => Date.now() / 1000 + (W.clockOffset || 0);

  W.guestIndex = (view, id) => view.guests.findIndex((g) => g.id === id);
  W.guest = (view, id) => view.guests.find((g) => g.id === id) || { id, name: id, monogram: "?", symbol: "" };
  W.couple = (view, id) => (view.couples || []).find((c) => c.id === id);
  W.name = (view, id) => { const c = W.couple(view, id); return c ? c.name : W.guest(view, id).name; };

  /* аватар: фото, а если его нет — монограмма с символом */
  W.ava = (view, id, size, extra) => {
    const i = Math.max(0, W.guestIndex(view, id));
    const g = W.guest(view, id);
    const [bg, fg] = AVA_COLORS[i % AVA_COLORS.length];
    const img = g.avatar ? `<img src="/${W.esc(g.avatar)}" alt="" onerror="this.remove()">` : "";
    return `<span class="ava ${extra || ""}" style="--s:${size || 64}px;--ac:${bg};--am:${fg}" title="${W.esc(g.name)}"><span class="mono">${W.esc(g.monogram || (g.name || "?")[0])}</span>${img}<span class="sym">${W.esc(g.symbol || "")}</span></span>`;
  };
  W.coupleAva = (view, cid, size) => {
    const c = W.couple(view, cid);
    if (!c) return "";
    return `<span class="couple-ava">${(c.members || []).map((m) => W.ava(view, m, size)).join("")}</span>`;
  };

  /* картинка или золотая рамка «место для фото» */
  /* «Раунд 1» для коробок с "lang": "ru", иначе «BOX 01» */
  W.boxLabel = (b) => {
    b = b || {};
    return b.lang === "ru" ? "Раунд " + (Number(b.num) || b.num || "") : "BOX " + (b.num || "");
  };

  /* фото в белой рамке: показываем целиком, размер подбирается под стороны снимка */
  W.photo = (path, w, h, label) =>
    `<div class="photo-frame" data-photo="${w}x${h}">${W.media(path, label || "фото")}</div>`;
  W.fitPhotos = (root) => {
    root.querySelectorAll("[data-photo]").forEach((box) => {
      const [mw, mh] = box.dataset.photo.split("x").map(Number);
      const img = box.querySelector("img");
      const set = (r) => {
        const k = Math.min(mw / r, mh);
        box.style.width = Math.round(k * r) + "px";
        box.style.height = Math.round(k) + "px";
      };
      set(3 / 4);
      if (!img) return;
      const ok = () => img.naturalWidth && set(img.naturalWidth / img.naturalHeight);
      if (img.complete) ok(); else img.addEventListener("load", ok);
    });
  };

  W.media = (path, label, cls) => {
    const ph = `<div class="ph-media ${cls || ""}"><b>${W.esc(label || "место для фото")}</b>${path ? `<code>${W.esc(path)}</code>` : ""}</div>`;
    if (!path) return ph;
    const enc = encodeURIComponent(ph);
    return `<div class="media-wrap ${cls || ""}"><img class="media-img" src="/${W.esc(path)}" alt="" onerror="this.parentNode.outerHTML=decodeURIComponent('${enc}')"></div>`;
  };

  /* ---------- снег */
  W.snow = (canvas, opts) => {
    opts = opts || {};
    const ctx = canvas.getContext("2d");
    let flakes = [], w = 0, h = 0, on = true;
    const density = opts.density || 0.00011;
    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width; h = r.height;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.round(w * h * density);
      while (flakes.length < target) flakes.push(make(true));
      flakes.length = target;
    }
    function make(any) {
      const z = Math.random();
      return { x: Math.random() * w, y: any ? Math.random() * h : -10, r: 0.8 + z * 2.8, s: 0.25 + z * 0.9, a: Math.random() * 6.28, z };
    }
    function tick() {
      if (!on) return;
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.a += 0.01 + f.z * 0.01;
        f.y += f.s;
        f.x += Math.sin(f.a) * 0.4;
        if (f.y > h + 10) Object.assign(f, make(false));
        ctx.globalAlpha = 0.35 + f.z * 0.55;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.283);
        ctx.fillStyle = "#fffaf0";
        ctx.fill();
      }
      requestAnimationFrame(tick);
    }
    window.addEventListener("resize", resize);
    resize();
    tick();
    return {
      set(v) { const was = on; on = v; canvas.style.display = v ? "" : "none"; if (v && !was) tick(); },
      get on() { return on; },
    };
  };

  /* ---------- салют */
  W.fireworks = (canvas) => {
    const ctx = canvas.getContext("2d");
    let parts = [], w = 0, h = 0, running = false, until = 0;
    const COLORS = ["#ffd166", "#ff4d6d", "#7bdff2", "#b9fbc0", "#f5d98a", "#ffffff", "#ff9f1c"];
    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width; h = r.height;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function burst(x, y) {
      const c = COLORS[Math.floor(Math.random() * COLORS.length)];
      const n = 70 + Math.floor(Math.random() * 50);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283, sp = 2 + Math.random() * 4.5;
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c, r: 1.6 + Math.random() * 1.6 });
      }
    }
    function tick() {
      if (!running) return;
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      if (Date.now() < until && Math.random() < 0.06) burst(w * (0.15 + Math.random() * 0.7), h * (0.12 + Math.random() * 0.4));
      parts = parts.filter((p) => p.life > 0);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.vx *= 0.985; p.vy *= 0.985; p.life -= 0.012;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fillStyle = p.c; ctx.fill();
      }
      if (parts.length || Date.now() < until) requestAnimationFrame(tick);
      else { running = false; ctx.clearRect(0, 0, w, h); }
    }
    window.addEventListener("resize", resize);
    resize();
    return {
      start(seconds) {
        resize();
        until = Date.now() + (seconds || 8) * 1000;
        for (let i = 0; i < 3; i++) burst(w * (0.2 + 0.3 * i), h * (0.25 + 0.1 * (i % 2)));
        if (!running) { running = true; tick(); }
      },
      stop() { until = 0; },
    };
  };

  /* ---------- плавный счётчик */
  W.countUp = (root) => {
    (root || document).querySelectorAll("[data-count]").forEach((el) => {
      const to = parseFloat(el.dataset.count);
      if (isNaN(to)) return;
      const dur = parseFloat(el.dataset.dur || "1400");
      const t0 = performance.now();
      const dec = to % 1 !== 0 ? 1 : 0;
      function step(t) {
        const k = Math.min(1, (t - t0) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        el.textContent = (to * e).toLocaleString("ru-RU", { maximumFractionDigits: dec, minimumFractionDigits: dec }).replace(/ /g, " ") + (el.dataset.suffix || "");
        if (k < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  };

  /* ---------- колокольчики (WebAudio, без файлов) */
  let actx = null;
  W.sound = { on: true };
  W.audio = () => (actx = actx || new (window.AudioContext || window.webkitAudioContext)());
  W.chime = (notes, opts) => {
    if (!W.sound.on) return;
    try {
      W.audio();
      if (actx.state === "suspended") actx.resume();
      opts = opts || {};
      const gap = opts.gap == null ? 0.12 : opts.gap, vol = opts.vol || 0.18;
      notes.forEach((f, i) => {
        const t = actx.currentTime + i * gap;
        [1, 2.76, 5.4].forEach((m, j) => {
          const o = actx.createOscillator(), g = actx.createGain();
          o.type = "sine";
          o.frequency.value = f * m;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(vol / (j * 2.2 + 1), t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + (opts.len || 1.6) / (j + 1));
          o.connect(g).connect(actx.destination);
          o.start(t);
          o.stop(t + 2);
        });
      });
    } catch (e) { /* звук не обязателен */ }
  };
  W.SFX = {
    tick: () => W.chime([1318.5], { vol: 0.06, len: 0.5 }),
    open: () => W.chime([523.25, 659.25, 783.99, 1046.5, 1318.5], { gap: 0.09 }),
    reveal: () => W.chime([783.99, 987.77, 1174.66], { gap: 0.05, vol: 0.16 }),
    done: () => W.chime([1046.5, 1318.5], { gap: 0.1, vol: 0.1 }),
    bells: () => W.chime([659.25, 659.25, 659.25, 0, 659.25, 659.25, 659.25, 0, 659.25, 783.99, 523.25, 587.33, 659.25].map((f) => f || 1e-3), { gap: 0.22, vol: 0.14 }),
  };
})();
