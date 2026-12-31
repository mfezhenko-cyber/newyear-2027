/* Полночь: отсчёт 10 секунд → заставка с Дедом Морозом → в 00:05 карточка-кнопка → шесть карточек с предсказаниями.
   Время — в times.js, тексты предсказаний — "fortune" у каждого гостя в content.json. Телефон берёт отсюда свою карточку */
window.Midnight = (function () {
  "use strict";
  const W = window.W, T = window.TIMES || {}, DIR = "/static/card/ny/", e = W.esc;
  const LET = [{n:"H",g:"happy",x:-15,y:-13,w:345,h:433}, {n:"Acap",g:"happy",x:228,y:28,w:287,h:350}, {n:"p1",g:"happy",x:474,y:30,w:272,h:337}, {n:"y1",g:"happy",x:832,y:40,w:284,h:384}, {n:"p2",g:"happy",x:647,y:101,w:279,h:322}, {n:"n",g:"new",x:-13,y:-10,w:443,h:432}, {n:"e1",g:"new",x:380,y:104,w:247,h:304}, {n:"w",g:"new",x:559,y:208,w:220,h:212}, {n:"y2",g:"year",x:-16,y:-16,w:383,h:468}, {n:"a",g:"year",x:480,y:82,w:250,h:298}, {n:"e2",g:"year",x:235,y:66,w:296,h:308}, {n:"r",g:"year",x:689,y:35,w:354,h:419}, {n:"d2a",g:"num",x:0,y:0,w:368,h:476}, {n:"d0",g:"num",x:0,y:0,w:364,h:476}, {n:"d2b",g:"num",x:0,y:0,w:342,h:476}, {n:"d7",g:"num",x:0,y:0,w:376,h:476}, {n:"ex",g:"ex",x:0,y:0,w:208,h:476}];
  /* гирлянда: где лампочки и какого они цвета (0 золотая, 1 красная, 2 зелёная) */
  const BULBS = [[509,66,0],[704,65,2],[351,71,0],[462,141,0],[714,195,0],[659,255,1],[318,296,1],[761,323,1],[653,376,1],[438,401,1],[516,475,0],[667,515,2],[346,607,0],[532,638,0],[715,670,1],[563,690,1],[459,841,1],[633,910,1],[736,949,2],[807,1076,1],[676,1149,2],[493,1194,0],[643,1246,0],[656,1280,1],[488,1388,0],[610,1550,1],[305,1638,0],[437,1647,0],[489,1830,0],[611,1913,1],[484,1994,1]], GLOW = ["255,196,92", "255,74,58", "88,232,150"];
  const pic = (n, css, cls) => `<img class="${cls || ""}" src="${DIR}${n}.png" alt="" style="${css}">`;
  const rnd = (a, b) => a + Math.random() * (b - a), pickOf = (a) => a[(Math.random() * a.length) | 0];

  /* ---------- надпись из вырезок. Слово собирается в натуральную величину, а место и размер задаёт раскладка */
  const TILT = [-4, 3, -2, 5], DY = [0, 16, -6, 12];
  const word = (g) => {
    let nx = 0;
    return LET.filter((l) => l.g === g).map((l, i) => {
      const n = g === "num", q = { n: l.n, x: n ? nx : l.x, y: n ? DY[i] : l.y, w: l.w, h: l.h, t: n ? TILT[i] : 0 };
      nx += l.w - 34;
      return q;
    });
  };
  const wordHTML = (g, css, delay) => `<div class="mn-wd" data-w="${g}" style="${css || ""}">${word(g).map((l, i) => `<img class="mn-lt" src="${DIR}L-${l.n}.png" alt="" style="left:${l.x}px;top:${l.y}px;width:${l.w}px;--t:${l.t}deg;--d:${delay ? delay(g, i) : 0}s">`).join("")}</div>`;

  /* ---------- рука с карточкой: (x, y) — середина края, за который держит; dir: R рука справа, D рука сверху; grip — как глубоко держит */
  function hand(dir, o) {
    const s = o.s, p = dir === "R" ? [-o.w, -o.h / 2] : [-o.w / 2, 0], m = (o.mir ? "scaleX(-1) " : "") + (dir === "D" ? "rotate(-90deg)" : "");
    return `<${o.tag || "div"} class="mn-hand ${o.cls || ""}" ${o.attr || ""} style="left:${o.x}px;top:${o.y}px;--r:${o.r || 0}deg;--i:${o.i || 0}"><span class="mn-hc" style="left:${p[0]}px;top:${p[1]}px;width:${o.w}px;height:${o.h}px">${o.html}</span><span class="mn-hh" style="transform:${m || "none"}">${pic("hand", `left:${-(o.grip || 125) * s}px;top:${-145.5 * s}px;width:${511 * s}px`)}</span></${o.tag || "div"}>`;
  }
  const photo = (g) => `<img src="/${e(g.avatar)}" alt="" onerror="this.style.visibility='hidden'">`;
  const small = (g) => `<span class="mn-cd">${photo(g)}<b>${e(g.name)}</b></span>`;
  const big = (g, text) => `<span class="mn-cd mn-big">${photo(g)}<span class="mn-tx"><b>${e(g.name)}</b><span>${W.t(text || "")}</span></span></span>`;

  /* свечение лампочек: три очереди, мигают по кругу */
  let glowSrc = null;
  function glows() {
    if (glowSrc) return glowSrc;
    return (glowSrc = [0, 1, 2].map((k) => {
      const c = document.createElement("canvas"), x = c.getContext("2d");
      c.width = 562; c.height = 1000; x.globalCompositeOperation = "lighter";
      BULBS.forEach(([bx, by, col], i) => {
        if (i % 3 !== k) return;
        for (const [r, a] of [[50, 0.5], [22, 0.75]]) {
          const g = x.createRadialGradient(bx / 2, by / 2, 0, bx / 2, by / 2, r);
          g.addColorStop(0, `rgba(${GLOW[col]},${a})`); g.addColorStop(0.35, `rgba(${GLOW[col]},${a * 0.42})`); g.addColorStop(1, `rgba(${GLOW[col]},0)`);
          x.fillStyle = g; x.fillRect(bx / 2 - r, by / 2 - r, r * 2, r * 2);
        }
      });
      return c.toDataURL();
    }));
  }
  const lights = (css, k) => `<div class="mn-lights" style="${css}">${pic("lights", "")}${glows().map((g, i) => `<img class="on" src="${g}" alt="" style="--p:${((i + (k || 0)) % 3) * 0.6}s">`).join("")}</div>`;
  const STAR = '<svg viewBox="0 0 100 100"><path d="M50 0C53 36 64 47 100 50C64 53 53 64 50 100C47 64 36 53 0 50C36 47 47 36 50 0Z" fill="#fffdf2"/></svg>';
  const glint = (x, y, s, d, p) => `<i class="mn-glint" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px;--d:${d}s;--p:${p || 4}s">${STAR}</i>`;
  /* блики на стразах очков, на шапке и на броши; координаты — в пикселях самой картинки 687×760 */
  const santa = (w) => { const k = w / 687; return pic("santa-sticker", `width:${w}px`) + [[243, 252, 92, 0, 4.6], [394, 196, 74, 1.5, 5.2], [424, 40, 54, 2.6, 6], [508, 92, 46, 0.8, 5.6], [462, 655, 96, 2.1, 5], [300, 232, 40, 3.2, 6.4]].map(([x, y, s, d, p]) => glint(x * k, y * k, s * k, d, p)).join(""); };

  /* ---------- карточка-подарок на телефоне: H — высота экрана при ширине 390 */
  function phone(g, text, H) {
    const top = Math.max(84, Math.min(126, H * 0.145)), ch = Math.min(566, H - top - 146), ph = Math.max(150, ch - 262);
    return `<div class="mn-ph" style="height:${H}px;--ph:${ph}px"><div class="mn-bg"></div>
      ${lights("left:-70px;top:-10px;width:250px", 0)}${lights("right:-70px;top:-10px;width:250px;transform:scaleX(-1)", 1)}
      <div class="mn-dots">${Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 137) % 384}px;top:${(i * 211 + 40) % (H - 20)}px;--s:${3 + (i % 4) * 1.6}px"></i>`).join("")}</div>
      <div class="mn-santa">${santa(184)}</div>
      ${wordHTML("num", `left:14px;top:${H - 112}px;transform:rotate(-3deg) scale(.17)`)}
      ${hand("D", { s: 1.5, x: 195, y: top, r: -1.5, w: 306, h: ch, grip: 92, html: big(g, text) })}</div>`;
  }
  const TV = {};
  /* длинный текст: шрифт уменьшается, пока не поместится */
  function fitBig(box, min) { const c = box.querySelector(".mn-tx"), p = c && c.lastElementChild; if (!p) return; let f = parseFloat(getComputedStyle(p).fontSize); while (f > min && c.scrollHeight > c.clientHeight + 1) p.style.fontSize = --f + "px"; }
  TV.phone = phone;
  TV.fit = fitBig;
  if (!window.Gifts) return TV;

  /* ================================================================== телевизор */
  const GF = window.Gifts, HOLD = (T.hold == null ? 5 : +T.hold) * 60000, NAMES = ["happy", "new", "num", "year", "ex"];
  /* раскладка надписи: [x, y, масштаб, поворот] — на заставке и на экране с карточками */
  const LAY = {
    splash: { happy: [84, 178, 0.6, -2], new: [748, 168, 0.6, 2], num: [84, 404, 0.7, 0], year: [92, 742, 0.52, -2], ex: [628, 730, 0.5, 8] },
    cards: { happy: [60, 624, 0.52, -2], new: [640, 614, 0.52, 2], num: [150, 814, 0.52, 0], year: [806, 822, 0.46, -2], ex: [1262, 808, 0.46, 8] },
  };
  const COL = ["255,206,110", "255,236,190", "255,96,84", "120,236,170", "150,214,255"];

  TV.create = function (o) { /* o = { stage, G, control, quiet } */
    const G = o.G, root = document.createElement("div"), S = { st: "off", v: null, off: null, last: null, open: null, sel: -1, ready: false, t0: 0 };
    root.id = "show";
    o.stage.appendChild(root);
    const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
    const X = (x, w) => x + G.bx + (G.bx * (x + (w || 0) / 2 - 960)) / 960, Y = (y) => y + G.by + (G.by * (y - 540)) / 540;
    const TX = (x) => x + X(60, 1140) - 60; /* надпись сдвигается целиком, слова не разъезжаются */

    /* репетиция: свои часы, чтобы полночь наступила через 10 секунд */
    const fake = () => S.off != null || GF.shifted;
    const now = () => GF.now() + (S.off || 0);
    const key = () => "show:" + ((S.v || {}).session || "");
    const load = () => { try { return localStorage.getItem(key()) || ""; } catch (err) { return ""; } };
    const save = (x) => { if (!fake()) try { localStorage.setItem(key(), x); } catch (err) { /* не сохранилось — не страшно */ } };
    const gift = () => (S.v && S.v.gift) || { on: false, open: [] };

    /* ---------- песня после отсчёта: играет сама и до конца, кнопка внизу слева её останавливает */
    const song = (function () {
      let buf = null, src = null, amp = null, main = null, pos = 0, t0 = 0, st = "none", mode = "", down = "", dead = !T.song;
      const LABEL = { stop: "Стоп", play: "Играть", sound: "Включить звук" };
      const ICON = { stop: '<rect x="5" y="5" width="22" height="22" rx="3"/>', play: '<path d="M8 3.5v25L28 16z"/>', sound: '<path d="M3 11h6l8-7v24l-8-7H3zM21 10q5 6 0 12M25 6q9 10 0 20" />' };
      const ctx = () => W.audio();
      if (!dead) fetch(T.song).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => ctx().decodeAudioData(b)).then((b) => { buf = b; if (st === "play" && !src) start(); }).catch(() => { dead = true; });
      /* браузер не даёт звука, пока на странице ничего не нажали: ловим самый первый щелчок или клавишу */
      const unlock = () => { try { if (ctx().state !== "running") ctx().resume(); } catch (err) { /* звука нет */ } };
      ["pointerdown", "keydown"].forEach((n) => document.addEventListener(n, unlock, true));
      function start() {
        const c = ctx(), s = c.createBufferSource();
        if (!main) { main = c.createGain(); main.connect(c.destination); }
        main.gain.value = W.sound.on ? 0.85 : 0;
        amp = c.createGain(); s.buffer = buf; s.connect(amp).connect(main);
        s.onended = () => { if (src === s) { src = null; pos = 0; st = "end"; ui(); } };
        src = s; s.start(0, pos); t0 = c.currentTime - pos;
      }
      function halt(fade) {
        if (!src) return;
        const c = ctx(), s = src; pos = Math.max(0, c.currentTime - t0); src = null;
        amp.gain.setValueAtTime(1, c.currentTime); amp.gain.linearRampToValueAtTime(0, c.currentTime + fade); s.stop(c.currentTime + fade + 0.05);
      }
      const play = () => { if (dead) return; st = "play"; unlock(); if (buf && !src) start(); ui(); };
      const pause = () => { st = "pause"; halt(0.25); ui(); };
      function ui() {
        const el = $(".mn-song"), mute = !W.sound.on || ctx().state !== "running", on = !dead && (st === "play" || st === "pause" || (S.st === "count" && mute)), m = mute && st !== "pause" ? "sound" : st === "pause" ? "play" : "stop";
        if (!el) return;
        el.classList.toggle("show", on);
        if (el.dataset.m === m) return;
        mode = el.dataset.m = m; el.setAttribute("aria-label", LABEL[m]);
        el.innerHTML = `<svg viewBox="0 0 32 32">${ICON[m]}</svg><b>${LABEL[m]}</b>`;
      }
      return {
        get has() { return !dead; }, get state() { return { st, pos: src ? ctx().currentTime - t0 : pos, len: buf && buf.duration, ctx: ctx().state, gain: main && main.gain.value }; },
        begin() { halt(0.05); pos = 0; play(); },
        offer() { if (!dead && st === "none") { st = "pause"; pos = 0; } ui(); }, /* страницу открыли уже после полуночи: песню можно включить самим */
        off() { halt(0.8); st = "none"; pos = 0; },
        tick() { if (dead) return; if (main) main.gain.value = W.sound.on ? 0.85 : 0; ui(); },
        press() { down = mode; },
        click(key) { const m = key ? mode : down || mode; down = ""; if (!$(".mn-song.show")) return; if (m === "sound") { W.sound.on = true; unlock(); } else if (m === "stop") pause(); else play(); },
      };
    })();
    root.addEventListener("pointerdown", (ev) => { if (ev.target.closest(".mn-song")) song.press(); });

    /* ---------- сцена строится один раз, дальше меняются классы */
    function place() {
      const L = LAY[S.st === "cards" ? "cards" : "splash"];
      NAMES.forEach((n) => { const q = L[n], el = $(`[data-w="${n}"]`); if (el) el.style.transform = `translate(${TX(q[0])}px,${Y(q[1])}px) rotate(${q[3]}deg) scale(${q[2]})`; });
    }
    /* когда комета долетает до буквы */
    const order = NAMES.flatMap((g) => word(g).map((l, i) => g + i)), LEAD = 0.9, STEP = 0.19;
    const when = (g, i) => LEAD + order.indexOf(g + i) * STEP;
    function build() {
      const H = Math.max(1104, G.H);
      root.innerHTML = `<div class="mn-bg"></div><div class="mn-wall" style="background-size:${(693 * H) / 1104}px ${H}px"></div><div class="mn-rays" style="left:${X(620)}px;top:${Y(480)}px"></div><div class="mn-aura"></div><div class="mn-day" style="--cx:${G.W - 886}px;--cy:${G.H - 128}px;background-size:${(693 * H) / 1104}px ${H}px"></div><canvas class="mn-sky"></canvas>
        ${lights(`left:-170px;top:-30px;width:${640 * Math.max(1, G.H / 1080)}px`, 0)}${lights(`right:-170px;top:-30px;width:${640 * Math.max(1, G.H / 1080)}px;transform:scaleX(-1)`, 1)}
        <div class="mn-toys">${[["toy1", 330, 150, 372, 0], ["toy2", 690, 186, 330, 1], ["toy3", 1052, 196, 296, 2], ["toy1", 1420, 140, 366, 3]].map(([n, x, w, up, i]) => `<div class="mn-toy" style="left:${X(x, w)}px;--i:${i};--up:${-up}px">${pic(n, `width:${w}px`)}${glint(w * 0.34, up + (i === 2 ? 90 : 70), 40, i * 1.3, 5)}</div>`).join("")}</div>
        <div class="mn-star" style="left:${X(1112, 165)}px;--y:${Y(362)}px"><div class="mn-toy2"><i></i>${pic("toy2", "width:165px")}</div></div>
        <div class="mn-santa">${santa(730)}</div>
        <div class="mn-title">${NAMES.map((n) => wordHTML(n, "", when)).join("")}</div>
        ${hand("R", { tag: "button", cls: "mn-btn", attr: 'type="button" tabindex="-1"', s: 1.02, x: G.W - 606, y: G.H - 128, r: -2, w: 560, h: 206, grip: 118, html: '<span class="mn-ask">Что нас ждёт<br>в 2027</span>' })}
        <div class="mn-hands"></div><div class="mn-open"></div><canvas class="mn-dust"></canvas>
        <div class="mn-count"><div class="mn-ring">${Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36}deg">${STAR}</i>`).join("")}</div><div class="mn-num"></div></div><div class="mn-flash"></div><button type="button" class="mn-song" tabindex="-1"></button>`;
      place();
      FX.size();
      song.tick();
    }

    /* ---------- карточки: руки спускаются сверху */
    const POS = [[186, 214, 4], [496, 262, -3], [806, 226, 3], [1116, 226, -3], [1426, 262, 3], [1736, 214, -4]];
    const list = () => (S.v ? S.v.guests : []).slice(0, 6);
    function hands() {
      $(".mn-hands").innerHTML = list().map((g, i) => hand("D", { tag: "button", cls: "mn-one" + (gift().open.includes(g.id) ? " seen" : ""), attr: `type="button" tabindex="-1" data-g="${e(g.id)}" aria-label="${e(g.name)}"`, s: 1.1, x: X(POS[i][0]), y: POS[i][1] + G.by * 0.35, r: POS[i][2], i, mir: i < 3, w: 221, h: 318, html: small(g) + `<span class="mn-seen">${STAR}</span>` })).join("");
      mark();
    }
    function mark() { $$(".mn-one").forEach((el, i) => { el.classList.toggle("sel", i === S.sel); el.classList.toggle("seen", gift().open.includes(el.dataset.g) || !!(S.seen || {})[el.dataset.g]); }); }
    function show(id) {
      const g = list().find((q) => q.id === id), box = $(".mn-open"), next = !!S.open;
      if (!g) return;
      S.open = id; S.sel = list().indexOf(g); (S.seen = S.seen || {})[id] = 1;
      box.innerHTML = `<div class="mn-veil"></div><div class="mn-halo" style="left:${G.W / 2}px;top:${G.H / 2}px"></div>${hand("D", { cls: "mn-bigh", s: 3, x: G.W / 2, y: 128 + G.by, r: -1.5, w: 640, h: 892, grip: 84, html: big(g, (S.v.fortunes || {})[id]) })}`;
      box.className = "mn-open on" + (next ? " next" : "");
      fitBig(box, 26);
      mark();
      FX.burst(G.W / 2, G.by + 574, 190, 1.2, [320, 446]);
      W.chime([1046.5, 1318.5, 1568, 2093, 2637], { gap: 0.07, vol: 0.1, len: 1.4 });
      o.control({ action: "gift", guest: id });
    }
    function hide() { S.open = null; $(".mn-open").className = "mn-open"; mark(); }

    /* ---------- смена состояний */
    function go(st) {
      if (S.st === st) return;
      const was = S.st;
      S.st = st;
      if (was === "off") S.calm = st !== "count";
      if (st === "off") { song.off(); root.className = ""; root.innerHTML = ""; FX.stop(); return; }
      if (was === "off") { build(); o.quiet(); FX.start(); }
      root.className = "on " + st + (S.calm ? " calm" : "");
      if (st === "splash") {
        S.t0 = performance.now(); S.ready = false;
        if (was === "count") { FX.comet(titlePath(), LEAD, STEP); FX.party(45); magic(); song.begin(); } else { FX.party(0); song.offer(); }
      }
      if (st === "cards") {
        S.sel = -1; S.open = null; S.seen = {};
        hands(); place(); save("cards"); FX.clear(); FX.party(5);
        if (was !== "off") W.chime([523.25, 659.25, 783.99, 1046.5, 1318.5, 1568], { gap: 0.13, vol: 0.12 });
        o.control({ action: "gift", on: true });
      }
    }
    /* путь кометы: из левого нижнего угла через каждую букву к очкам Деда Мороза */
    function titlePath() {
      const P = [[-80, G.H * 0.8], [G.W * 0.12, G.H * 0.55]];
      NAMES.forEach((g) => { const q = LAY.splash[g], a = (q[3] * Math.PI) / 180; word(g).forEach((l) => { const u = (l.x + l.w / 2) * q[2], v = (l.y + l.h / 2) * q[2]; P.push([TX(q[0]) + u * Math.cos(a) - v * Math.sin(a), Y(q[1]) + u * Math.sin(a) + v * Math.cos(a)]); }); });
      P.push([G.W - 560, G.H - 330], [G.W - 370, G.H - 566]);
      return P;
    }
    function magic() { /* волшебный перелив и колокольчики */
      const scale = [523.25, 587.33, 659.25, 783.99, 880];
      W.chime(Array.from({ length: 22 }, (_, i) => scale[i % 5] * Math.pow(2, Math.floor(i / 5) * 0.5 + (i > 14 ? 0.5 : 0))), { gap: 0.06, vol: 0.08, len: 1.8 });
      if (!song.has) setTimeout(W.SFX.bells, 1500);
    }
    function ready() {
      if (S.ready || S.st !== "splash") return;
      S.ready = true;
      root.classList.add("ready");
      W.chime([783.99, 1046.5, 1318.5, 1568], { gap: 0.1, vol: 0.12 });
      setTimeout(() => S.st === "splash" && FX.burst(G.W - 886, G.H - 128, 90, 1, [280, 103]), 700);
    }

    /* ---------- часы: десять раз в секунду смотрим, не пора ли */
    function tick() {
      if (!S.v || !GF.NY) return;
      if (S.st !== "off") song.tick();
      const real = GF.NY - GF.now();
      if (S.off != null && real > 0 && real <= 10000) { S.off = null; go("off"); } /* забытая репетиция уступает настоящему отсчёту */
      const left = (GF.NY - now()) / 1000, n = Math.ceil(left);
      if (S.st === "off") {
        if (S.shut || left > 10 || left < -3 * 3600) return;
        if (left > 0) { wipe(); S.last = null; go("count"); } else if (load() !== "closed") return go(load() === "cards" ? "cards" : "splash");
        else return;
      }
      if (S.st === "count") {
        if (left <= 0) return go("splash");
        if (n !== S.last) {
          S.last = n;
          $(".mn-num").innerHTML = `<div class="${n > 9 ? "two" : ""}">${String(n).split("").map((d) => pic("C-" + d, "")).join("")}</div>`;
          $$(".mn-ring i").forEach((el, i) => el.classList.toggle("lit", i < 11 - n));
          root.style.setProperty("--glow", ((11 - n) / 10).toFixed(2));
          FX.burst(G.W / 2, G.H / 2, 40, 1.5, n > 9 ? [340, 230] : [225, 290]);
          W.chime(n > 3 ? [880] : [1046.5 + (3 - n) * 270, 2093], { gap: 0.04, vol: 0.12, len: 0.9 });
        }
      }
      if (S.st === "splash" && -left * 1000 >= (S.off != null ? 15000 : HOLD)) ready();
    }
    function wipe() { save(""); S.seen = {}; if (gift().on || gift().open.length) o.control({ action: "gift", reset: true }); }
    function close() {
      const test = fake();
      if (!test && S.st === "count") return; /* настоящий отсчёт случайной клавишей не сбить */
      if (!test) save("closed");
      go("off");
      if (S.off != null) S.off = null; else S.shut = test;
      if (test) o.control({ action: "gift", reset: true }); else if (gift().on) o.control({ action: "gift", on: false });
    }

    root.addEventListener("click", (ev) => {
      if (ev.target.closest(".mn-song")) return song.click();
      if (S.st === "splash") return ev.target.closest(".mn-btn") ? go("cards") : undefined;
      if (S.st !== "cards") return;
      if (S.open) return hide();
      const el = ev.target.closest("[data-g]");
      if (el) show(el.dataset.g);
    });

    /* ---------- волшебная пыль, снег, комета и салют */
    const FX = (function () {
      let sky, dust, a, b, parts = [], rockets = [], paper = [], flakes = [], stars = [], com = null, until = 0, next = 0, raf = 0, last = 0, wild = 0;
      const sprite = (s, draw) => { const c = document.createElement("canvas"); c.width = c.height = s; draw(c.getContext("2d"), s / 2); return c; };
      const glowS = (c) => sprite(64, (x, r) => { const g = x.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.16, `rgba(${c},.95)`); g.addColorStop(0.42, `rgba(${c},.28)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
      const starS = (c, fill) => sprite(96, (x, r) => { const g = x.createRadialGradient(r, r, 0, r, r, r * 0.6); g.addColorStop(0, `rgba(${c},.7)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, 96, 96); x.fillStyle = fill || "#fffdf2"; x.beginPath(); x.moveTo(r, 0); x.quadraticCurveTo(r + 4, r - 4, r * 2, r); x.quadraticCurveTo(r + 4, r + 4, r, r * 2); x.quadraticCurveTo(r - 4, r + 4, 0, r); x.quadraticCurveTo(r - 4, r - 4, r, 0); x.fill(); });
      const SP = COL.map(glowS), ST = [starS("255,206,110"), starS("255,240,205"), starS("214,150,40", "#cf952c")], FL = sprite(32, (x, r) => { const g = x.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.5, "rgba(255,255,255,.6)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); }), GD = glowS("207,149,44");
      function size() {
        sky = $(".mn-sky"); dust = $(".mn-dust");
        if (!sky) return;
        for (const c of [sky, dust]) { c.width = G.W; c.height = G.H; }
        a = sky.getContext("2d"); b = dust.getContext("2d");
        flakes = Array.from({ length: Math.round(G.W / 17) }, () => ({ x: rnd(0, G.W), y: rnd(0, G.H), z: Math.pow(Math.random(), 2), p: rnd(0, 6) }));
      }
      const spark = (x, y, vx, vy, life, s, k) => stars.push({ x, y, vx, vy, life, max: life, s, k, p: rnd(0, 6) });
      function burst(x, y, n, force, box) { /* box — половина ширины и высоты карточки: искры летят от её краёв */
        for (let i = 0; i < n; i++) { const q = rnd(0, 6.283), v = rnd(60, 420) * (force || 1), k = box ? Math.min(box[0] / Math.abs(Math.cos(q)), box[1] / Math.abs(Math.sin(q))) : 40; spark(x + Math.cos(q) * k, y + Math.sin(q) * k, Math.cos(q) * v, Math.sin(q) * v, rnd(0.8, 2), rnd(10, 34), Math.random() < 0.6 ? 1 : 0); } }
      /* залп: пион, ива с золотыми хвостами или снежинка */
      function boom(x, y, c) {
        const kind = pickOf(["peony", "peony", "willow", "flake"]), col = c == null ? pickOf([0, 0, 1, 2, 3, 4]) : c, R = rnd(330, 560);
        const add = (q, v, k, life, s) => parts.push({ x, y, px: x, py: y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, life, max: life, k, s, g: kind === "willow" ? 95 : 60 });
        if (kind === "flake") for (let i = 0; i < 6; i++) { const q = (i * Math.PI) / 3 - Math.PI / 2; for (let j = 1; j <= 9; j++) add(q, (R * j) / 9, 4, 1.9, 3.4); for (const u of [0.45, 0.72]) for (const d of [-1, 1]) for (let j = 1; j <= 3; j++) { const px = Math.cos(q) * u + Math.cos(q + d * 1.05) * 0.1 * j, py = Math.sin(q) * u + Math.sin(q + d * 1.05) * 0.1 * j; add(Math.atan2(py, px), Math.hypot(px, py) * R, 1, 1.9, 2.8); } }
        else for (let i = 0, n = kind === "willow" ? 90 : 120; i < n; i++) add((i / n) * 6.283 + rnd(-0.04, 0.04), R * (i % 3 ? rnd(0.82, 1.05) : 0.5), kind === "willow" ? 0 : i % 3 ? col : 1, kind === "willow" ? rnd(2.2, 3) : rnd(1.4, 2), kind === "willow" ? 2.6 : 3.2);
        parts.push({ x, y, px: x, py: y, vx: 0, vy: 0, life: 0.5, max: 0.5, k: col, s: 60, g: 0, flash: 1 });
      }
      /* на светлом экране салют — вырезанный из бумаги, как в эскизе: лучи с точками и белой каймой */
      const INK = ["#a3141e", "#1f5a3a", "#c48c28"];
      function cutout(p) {
        const q = p.t / 2.6, k = 1 - Math.exp(-2.4 * p.t), L = [];
        for (let i = 0; i < 26; i++) { const an = (i / 26) * 6.283, R = p.R * (i % 2 ? 0.62 : 1) * k, c = Math.cos(an), n = Math.sin(an), u = i % 2 ? 0.5 : 0.42; L.push([p.x + c * R * u, p.y + n * R * u, p.x + c * R, p.y + n * R, i % 2]); }
        a.globalAlpha = Math.min(1, Math.max(0, 1 - q * q * q) * 1.6); a.lineCap = "round";
        for (const [col, w] of [["#fffdf8", 7], [p.c, 0]]) { a.strokeStyle = a.fillStyle = col; a.lineWidth = 7 + w * 1.7; a.beginPath(); for (const l of L) { a.moveTo(l[0], l[1]); a.lineTo(l[2], l[3]); } a.stroke(); a.beginPath(); for (const l of L) if (!l[4]) { a.moveTo(l[2], l[3]); a.arc(l[2], l[3], 9 + w * 0.85, 0, 7); } a.fill(); }
      }
      function daySky(dt, t) {
        a.globalCompositeOperation = "source-over"; a.clearRect(0, 0, G.W, G.H);
        if (t > next) { paper.push({ x: rnd(0.08, 0.82) * G.W, y: rnd(0.16, 0.66) * G.H, R: rnd(150, 235), c: INK[(launch.n = (launch.n || 0) + 1) % 3], t: 0 }); next = t + (t < until ? rnd(0.3, 0.6) : rnd(1.1, 2.4)); }
        paper = paper.filter((p) => { p.t += dt; if (p.t < 2.6) cutout(p); return p.t < 2.6; });
        a.globalAlpha = 1;
      }
      function launch() { const x = rnd(0.06, 0.94) * G.W, y = rnd(0.08, 0.42) * G.H; rockets.push({ x: x + rnd(-120, 120), y: G.H + 20, tx: x, ty: y, t: 0, d: rnd(0.75, 1.05) }); }
      const spline = (P, t) => { const i = Math.min(P.length - 2, Math.max(0, Math.floor(t))), f = t - i, p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)], c = (k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f * f * f); return [c(0), c(1)]; };
      function step(dt) {
        const t = (last += dt), D = S.st === "cards";
        if (D) daySky(dt, t); else nightSky(dt, t);
        front(dt, t, D);
      }
      function nightSky(dt, t) {
        /* небо: след остаётся за счёт медленного стирания */
        a.globalCompositeOperation = "destination-out"; a.fillStyle = `rgba(0,0,0,${1 - Math.pow(0.0025, dt)})`; a.fillRect(0, 0, G.W, G.H);
        if (!parts.length && !rockets.length && wild) { a.clearRect(0, 0, G.W, G.H); wild = 0; }
        a.globalCompositeOperation = "lighter";
        if (S.st !== "count" && t > next) { const hot = t < until; launch(); if (hot && Math.random() < 0.5) launch(); next = t + (hot ? rnd(0.35, 0.95) : rnd(2.6, 5)); }
        rockets = rockets.filter((r) => { r.t += dt / r.d; const q = 1 - Math.pow(1 - Math.min(1, r.t), 2), x = r.x + (r.tx - r.x) * q, y = r.y + (r.ty - r.y) * q; a.globalAlpha = 0.9; a.drawImage(SP[0], x - 9, y - 9, 18, 18); wild = 1; if (r.t >= 1) boom(r.tx, r.ty); return r.t < 1; });
        parts = parts.filter((p) => {
          p.life -= dt; if (p.life <= 0) return false;
          const f = p.life / p.max, dr = Math.pow(0.22, dt); p.px = p.x; p.py = p.y; p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.x += p.vx * dt * 1.5; p.y += p.vy * dt * 1.5; wild = 1;
          if (p.flash) { a.globalAlpha = f * 0.5; a.drawImage(SP[p.k], p.x - 260, p.y - 260, 520, 520); return true; }
          a.globalAlpha = Math.min(1, f * 1.5) * (f < 0.4 ? 0.55 + 0.45 * Math.sin(p.life * 46 + p.x) : 1);
          a.strokeStyle = `rgba(${COL[p.k]},.85)`; a.lineWidth = p.s * 0.8; a.beginPath(); a.moveTo(p.px, p.py); a.lineTo(p.x, p.y); a.stroke();
          a.drawImage(SP[p.k], p.x - p.s * 2.6, p.y - p.s * 2.6, p.s * 5.2, p.s * 5.2); return true;
        });
      }
      /* передний план: снег (на светлом — золотая пыль), искры, комета */
      function front(dt, t, D) {
        b.globalCompositeOperation = "source-over"; b.clearRect(0, 0, G.W, G.H);
        for (const f of flakes) { f.y += (26 + f.z * 74) * dt; f.x += Math.sin(t * 0.7 + f.p) * 16 * dt; if (f.y > G.H + 12) { f.y = -12; f.x = rnd(0, G.W); } const s = 4 + f.z * 15; b.globalAlpha = 0.28 + f.z * 0.5; b.drawImage(D ? GD : FL, f.x - s / 2, f.y - s / 2, s, s); }
        b.globalCompositeOperation = D ? "source-over" : "lighter";
        if (com) {
          com.t += dt; const n = com.P.length, e0 = com.lead, u = com.t < e0 ? (com.t / e0) * 2 : 2 + (com.t - e0) / com.step;
          if (u >= n - 1) { burst(com.P[n - 1][0], com.P[n - 1][1], com.big ? 90 : 0); com = null; } else {
            const [x, y] = spline(com.P, u), k = com.big ? 1 : 0.7;
            for (let i = 0; i < (com.big ? 7 : 4); i++) spark(x + rnd(-9, 9), y + rnd(-9, 9), rnd(-70, 70), rnd(-50, 90), rnd(0.5, 1.6), rnd(7, 26) * k, Math.random() < 0.5 ? 1 : 0);
            if (com.big && Math.floor(u) !== com.u && u > 2) { com.u = Math.floor(u); burst(com.P[com.u][0], com.P[com.u][1], 16, 0.7); }
            b.globalAlpha = 1; b.drawImage(SP[0], x - 90 * k, y - 90 * k, 180 * k, 180 * k); b.drawImage(ST[D ? 2 : 1], x - 56 * k, y - 56 * k, 112 * k, 112 * k);
          }
        } else if (S.st !== "count" && !S.open && t > (FX.nextComet || 0)) { FX.nextComet = t + rnd(13, 20); if (t > 8) { const L = Math.random() < 0.5, y0 = rnd(0.15, 0.5) * G.H; com = { P: [0, 1, 2, 3, 4, 5].map((i) => [(L ? i / 5 : 1 - i / 5) * (G.W + 300) - 150, y0 + Math.sin(i * 1.25) * 150 - i * 12]), t: 0, lead: 1, step: 0.55, big: 0 }; } }
        if (Math.random() < dt * 9) { const m = root.querySelectorAll(".mn-lt, .mn-cd"), el = m[(Math.random() * m.length) | 0]; if (el && S.st !== "count") { const r = el.getBoundingClientRect(), q = root.getBoundingClientRect(), k = G.W / q.width; if (t > 5) spark((r.left - q.left + Math.random() * r.width) * k, (r.top - q.top + Math.random() * r.height) * k, 0, 6, rnd(0.6, 1.3), rnd(16, 40), 1); } }
        if (stars.length < 260 && Math.random() < dt * 14) spark(rnd(0, G.W), rnd(0, G.H), rnd(-8, 8), rnd(4, 22), rnd(1.2, 2.8), rnd(8, 24), 0);
        stars = stars.filter((s) => { s.life -= dt; if (s.life <= 0) return false; const dr = Math.pow(0.12, dt); s.vx *= dr; s.vy = s.vy * dr + 36 * dt; s.x += s.vx * dt; s.y += s.vy * dt; const f = s.life / s.max, z = s.s * Math.sin(Math.PI * Math.min(1, f * 1.02)) * (0.72 + 0.28 * Math.sin(s.p + s.life * 13)); b.globalAlpha = Math.min(1, f * 2); b.drawImage(ST[D && !S.open ? 2 : s.k], s.x - z, s.y - z, z * 2, z * 2); return true; });
      }
      function loop(ts) { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (ts - (loop.p || ts)) / 1000); loop.p = ts; if (sky) step(dt); }
      return {
        size, burst,
        clear() { parts = []; rockets = []; paper = []; com = null; },
        start() { cancelAnimationFrame(raf); parts = []; rockets = []; paper = []; stars = []; com = null; last = 0; next = 0; until = 0; this.nextComet = 14; loop.p = 0; raf = requestAnimationFrame(loop); },
        stop() { cancelAnimationFrame(raf); sky = dust = null; },
        party(sec) { until = last + sec; next = last; if (sec) for (let i = 0; i < 4 && sec > 9; i++) boom(G.W * (0.14 + i * 0.24), G.H * (0.2 + (i % 2) * 0.12), [0, 2, 3, 1][i]); },
        comet(P, lead, st) { com = { P, t: 0, lead, step: st, big: 1, u: 0 }; this.nextComet = last + 18; },
        run(sec) { for (let i = 0; i < sec * 50; i++) step(0.02); }, /* для снимков экрана */
      };
    })();

    setInterval(tick, 100);
    ["C-0", "C-1", "C-2", "C-3", "C-4", "C-5", "C-6", "C-7", "C-8", "C-9", "goldbows", "hand", "lights", "santa-sticker", "toy1", "toy2", "toy3"].concat(LET.map((l) => "L-" + l.n)).forEach((n) => { new Image().src = DIR + n + ".png"; });
    new Image().src = DIR + "bows.jpg";

    return (TV.show = {
      get on() { return S.st !== "off"; },
      view(v) { S.v = v; if (S.st === "cards") mark(); },
      relayout() { if (S.st === "off") return; const st = S.st, op = S.open, rd = S.ready; build(); S.calm = true; root.className = "on calm " + st + (rd ? " ready" : ""); if (st === "count") S.last = null; if (st === "cards") { hands(); if (op) show(op); } },
      rehearse() { /* после настоящей полуночи репетиции нет: она стёрла бы карточки в телефонах */
        if (S.st === "off" && GF.now() >= GF.NY) return this.toggle();
        if (S.st !== "off" && !fake()) return;
        if (S.st !== "off") go("off"); S.shut = false; S.off = GF.NY - 9990 - GF.now(); tick(); },
      toggle() { if (S.st !== "off") return close(); if (GF.now() < GF.NY) return this.rehearse(); save(load() === "closed" && gift().open.length ? "cards" : ""); S.shut = false; go(load() === "cards" ? "cards" : "splash"); },
      /* true — клавиша обработана */
      key(k) {
        if (/^[mMьЬ]$/.test(k)) { song.click(true); return true; }
        if (k === "Escape") { if (S.open) hide(); else close(); return true; }
        const go1 = k === "Enter" || k === " " || k === "ArrowRight" || k === "PageDown", back = k === "ArrowLeft" || k === "PageUp" || k === "Backspace", L = list(), n = L.length;
        if (S.st === "splash" && go1) { if (S.ready) go("cards"); else if (performance.now() - S.t0 > 5000) ready(); }
        if (S.st === "cards") {
          if (/^[1-6]$/.test(k) && L[k - 1]) show(L[k - 1].id);
          else if (S.open) { if (k === "Enter" || k === " " || k === "Backspace") hide(); else if (go1 || back) show(L[(S.sel + (back ? n - 1 : 1)) % n].id); }
          else if (k === "Enter" || k === " ") { if (S.sel >= 0) show(L[S.sel].id); }
          else if (go1 || back) { S.sel = (S.sel + (back ? (S.sel < 0 ? n : n - 1) : 1)) % n; mark(); }
        }
        return true;
      },
      _: { S, FX, go, show, ready, song },
    });
  };
  return TV;
})();
