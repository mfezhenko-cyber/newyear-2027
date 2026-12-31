/* Личная карточка «2026 Margo’s Wrapped» в конце раунда с итогами года.
   Одна и та же для телевизора (Card.mount(el, d, "tv")) и телефона ("ph"): сама подстраивает шрифт
   под длину ответов и раскладку под число фотографий, пропуски не оставляют дыр. */
window.Card = (function () {
  const DIR = "/static/card/";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const px = (o) => Object.keys(o).map((k) => `${k}:${typeof o[k] === "number" ? Math.round(o[k] * 10) / 10 + "px" : o[k]};`).join("");
  const pic = (f, x, y, w, r, cls) => `<img class="cw-i ${cls || ""}" src="${DIR}${f}" alt="" style="${px({ left: x, top: y, width: w })}--r:${r || 0}deg">`;
  const lab = (s) => `<span class="cw-lab">${esc(s)}</span>`;
  let uid = 0;

  /* папка с язычком: tx — где начинается язычок (-1 — от края), tw — его ширина, th — высота */
  function folder(w, h, tx, tw, th, c) {
    const r = 22, k = 34, i = ++uid;
    const p = (tx <= 0 ? `M0 ${h}V${r}Q0 0 ${r} 0` : `M0 ${h}V${th + 10}Q0 ${th} 10 ${th}H${tx - k}C${tx - k / 3} ${th} ${tx - k / 3} 0 ${tx + r * 0.6} 0`) +
      `H${tx + tw - r * 0.6}C${tx + tw + k / 3} 0 ${tx + tw + k / 3} ${th} ${tx + tw + k} ${th}` + (tx + tw + k >= w - 4 ? `H${w}` : `H${w - 10}Q${w} ${th} ${w} ${th + 10}`) + `V${h}Z`;
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="left:0;top:0"><defs><linearGradient id="cwf${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".12" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient><pattern id="cwp${i}" width="240" height="240" patternUnits="userSpaceOnUse"><image href="${DIR}noise.png" width="240" height="240"/></pattern></defs><path d="${p}" fill="${c}"/><path d="${p}" fill="url(#cwf${i})"/><path d="${p}" fill="url(#cwp${i})" opacity=".3"/><path d="${p}" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.6"/></svg>`;
  }

  /* раскладки фотографий: место [x, y, ширина, высота, наклон, слой], big — главное, с бантом */
  const T = {
    1: { w: 460, h: 440, big: 0, s: [[80, 24, 300, 396, -3, 1]] },
    2: { w: 460, h: 440, big: 0, s: [[20, 34, 236, 330, -5, 1], [236, 88, 206, 290, 4, 2]] },
    3: { w: 460, h: 440, big: 0, s: [[22, 54, 226, 312, -5, 1], [232, 16, 176, 262, 3, 3], [308, 198, 142, 236, 5, 2]] },
    4: { w: 460, h: 480, big: 0, s: [[16, 22, 222, 290, -4, 3], [252, 14, 186, 238, 4, 1], [28, 290, 194, 184, 3, 2], [226, 254, 212, 216, -3, 4]] },
    5: { w: 490, h: 480, big: 1, s: [[12, 4, 166, 226, -4, 1], [152, 8, 206, 326, 1, 3], [20, 220, 160, 238, 3, 2], [330, 12, 144, 240, 4, 1], [232, 310, 240, 164, -3, 4]] },
    life3: { w: 460, h: 510, big: 2, s: [[22, 12, 194, 252, -5, 2], [36, 244, 200, 258, 3, 3], [204, 36, 226, 376, 4, 1]] },
    phCult3: { w: 476, h: 440, big: 0, s: [[6, 22, 250, 320, -4, 1], [258, 10, 196, 272, 5, 2], [266, 246, 176, 250, -3, 3]] },
    phPers5: { w: 520, h: 430, big: 1, s: [[252, 0, 140, 192, 5, 1], [4, 14, 226, 330, -3, 1], [370, 34, 142, 214, -4, 2], [258, 196, 136, 214, -4, 3], [352, 262, 164, 136, 5, 4]] },
    phLife1: { w: 580, h: 310, big: 0, s: [[180, 4, 222, 300, -3, 1]] },
    phLife2: { w: 580, h: 310, big: 0, s: [[74, 4, 216, 294, -4, 1], [300, 12, 212, 288, 4, 2]] },
    phLife3: { w: 580, h: 310, big: 2, s: [[16, -4, 196, 266, -5, 1], [198, 30, 196, 262, 3, 2], [378, 8, 190, 294, -3, 3]] }
  };

  /* папка без подписей: телевизор — фотографии во всю высоту, телефон — в ряд во всю ширину */
  const TALL = {
    1: { w: 460, h: 640, big: 0, s: [[50, 60, 360, 480, -3, 1]] },
    2: { w: 460, h: 800, big: 0, s: [[14, 26, 282, 372, -4, 1], [164, 412, 282, 372, 4, 2]] },
    3: { w: 460, h: 810, big: 0, s: [[10, 26, 254, 334, -4, 1], [202, 244, 248, 326, 4, 2], [16, 480, 246, 322, -3, 3]] },
    4: { w: 460, h: 800, big: 0, s: [[8, 26, 230, 304, -4, 1], [222, 92, 230, 304, 4, 2], [12, 398, 230, 304, 3, 3], [222, 478, 230, 304, -3, 4]] },
    5: { w: 460, h: 810, big: 1, s: [[8, 60, 190, 250, -4, 1], [190, 26, 262, 392, 2, 3], [6, 318, 190, 250, 3, 2], [22, 550, 200, 254, -3, 4], [236, 432, 214, 290, 4, 2]] }
  };
  function row(n, W, H, big) {
    const step = W / n, w = Math.min(step * 1.02, H * 0.78, 290), h = Math.min(H - 20, w * 1.34);
    return { w: W, h: H, big: Math.min(big, n - 1), s: Array.from({ length: n }, (_, i) => [step * (i + 0.5) - w / 2, (H - h) / 2 + (i % 2 ? 8 : -8), w, h, [-4, 3, -3, 4, -2][i], i % 2 ? 2 : 1]) };
  }

  function photos(items, tpl, zone, kmax, l) {
    const list = items.filter((x) => x.photo).slice(0, tpl.s.length), order = list.slice();
    const main = order.findIndex((x) => x.main);
    if (main >= 0 && main !== tpl.big) order.splice(tpl.big, 0, order.splice(main, 1)[0]);
    const wide = tpl.s.findIndex((s) => s[2] > s[3] * 1.15); /* горизонтальное место отдаём горизонтальному снимку */
    if (wide >= 0 && order[wide] && (order[wide].r || 1) < 1.15) {
      const j = order.findIndex((x, i) => i !== tpl.big && x.r > 1.15);
      if (j >= 0) [order[wide], order[j]] = [order[j], order[wide]];
    }
    const k = Math.min(zone.h / tpl.h, zone.w / tpl.w, kmax), ox = zone.x + (zone.w - tpl.w * k) / 2, oy = zone.y + (zone.h - tpl.h * k) / 2;
    return order.map((x, i) => {
      let [sx, sy, w, h, r, z] = tpl.s[i];
      const cx = sx + w / 2, cy = sy + h / 2, ra = x.r || 0.75;
      if (ra > 1.15 && w < h * 1.15) { w = Math.min(w * 1.12, tpl.w - 24); h = w / 1.35; } else if (ra < 0.9 && w > h * 1.15) { h *= 1.3; w = h * 0.76; }
      return photo(x, ox + (cx - w / 2) * k, oy + (cy - h / 2) * k, w * k, h * k, r, z, i, i === tpl.big, l);
    }).join("");
  }

  function photo(x, X, Y, w, h, r, z, i, bowed, l) {
    const p = Math.round(w * 0.055), a = r * Math.PI / 180, bw = Math.max(84, Math.min(124, w * 0.52));
    const bow = bowed ? pic("bow.svg", X + w / 2 + Math.sin(a) * h / 2 - bw / 2, Y + h / 2 - Math.cos(a) * h / 2 - bw * (l < 19 ? 0.4 : 0.33), bw, r, "bow") : "";
    return `<div class="cw-p" style="${px({ left: X, top: Y, width: w, height: h, padding: p, "z-index": String(z) })}--r:${r}deg;--k:${i};--l:${l}px"><img src="/${esc(x.photo)}" alt=""${x.focus ? ` style="object-position:${esc(x.focus)}"` : ""}>${!x.text && !x.main ? lab(x.label) : ""}</div>${bow}`;
  }

  const rows = (items) => items.filter((x) => x.text).map((x) => `<div class="cw-row">${lab(x.label)}<div class="cw-ans"><span>${esc(x.text)}</span></div></div>`).join("");

  /* самый крупный шрифт, при котором блок не выше H; если и мелкий не влез — длинные ответы обрезаются многоточием */
  function fit(el, H, max, min, clamp) {
    let a = max;
    el.style.setProperty("--a", a + "px");
    while (a > min && el.offsetHeight > H) el.style.setProperty("--a", --a + "px");
    if (clamp && el.offsetHeight > H) {
      const all = [...el.querySelectorAll(".cw-ans")], cut = (x, n) => { x.style.cssText = `display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${n};overflow:hidden`; };
      let n = 7;
      do { n--; all.forEach((x) => cut(x, n)); } while (n > 1 && el.offsetHeight > H);
      all.forEach((x) => { cut(x, n + 1); if (el.offsetHeight > H) cut(x, n); });
    }
    return a;
  }
  const add = (el, html) => el.insertAdjacentHTML("beforeend", html);
  const lastWide = (list) => { const s = list.querySelectorAll(".cw-ans span"); return s.length ? s[s.length - 1].offsetWidth : 0; };

  /* ---------- телевизор: четыре папки рядом */
  const TV = [
    { x: 0, w: 520, tx: -1, tw: 330, lx: 34, lw: 410, zx: 6, zw: 464, c: "#a62c2d", cap: [46, 46, 42, 38, 32, 30], star: "starw" },
    { x: 476, w: 520, tx: 60, tw: 250, lx: 36, lw: 400, zx: 8, zw: 460, c: "#f4e2d0", cap: [46, 46, 44, 39, 32, 30], star: "star", listTop: true },
    { x: 952, w: 568, tx: 60, tw: 300, lx: 34, lw: 458, zx: 20, zw: 490, c: "#2f5540", cap: [44, 44, 40, 34, 29, 26], star: "starw" },
    { x: 1476, w: 452, tx: 40, tw: 340, c: "#fdfaf3" }];

  /* dy — на сколько экран выше обычного, sx — на сколько шире каждая папка */
  function tvFolder(f, items, s, i, dy, sx) {
    const n = items.filter((x) => x.photo).length, m = items.filter((x) => x.text).length, top = 74, bot = 892 + dy, st = s.star, mid = sx / 2;
    add(f, m ? `<div class="cw-list" style="${px({ left: s.lx, width: s.lw })}--l:16px">${rows(items)}</div>` : "");
    const list = f.querySelector(".cw-list");
    let h = 0;
    if (list) {
      const need = n ? [0, 330, 340, 380, 430, 440][Math.min(n, 5)] : 0, cap = n ? s.cap[Math.min(m, 5)] : [0, 64, 60, 56, 50, 42][Math.min(m, 5)];
      if (!n) list.style.setProperty("--l", "20px");
      [[1, 28], [0.85, 25], [0.7, 21]].some(([k, min], j) => { const H = bot - top - need * k; fit(list, H, cap, min, j === 2); return list.offsetHeight <= H; });
      h = list.offsetHeight;
      list.style.top = (s.listTop || !n ? top : bot - h) + "px";
    }
    if (n) {
      const zone = s.listTop ? { y: h ? top + h + 18 : top + 20, b: 900 + dy } : { y: top + 4, b: h ? bot - h - 14 : 880 + dy };
      Object.assign(zone, { x: s.zx, w: s.zw, h: zone.b - zone.y });
      add(f, photos(items, !h ? TALL[Math.min(n, 5)] : s.listTop && n === 3 ? T.life3 : T[Math.min(n, 5)], zone, sx || dy ? 1.4 : 1.12, h ? 16 : 18));
      if (!h && n > 2) return;
      if (n <= 2) add(f, pic(st + "1.png", s.zx + s.zw - 84, zone.y + (n === 1 ? zone.h - 90 : 0), 62, 10) + pic(st + "2.png", s.zx + 18, n === 1 ? zone.y + 20 : zone.b - 54, 46));
      else if (s.listTop && n === 3) add(f, pic("star4.png", 262 + mid, zone.b - 102, 84) + pic("star5.png", 366 + mid, zone.b - 62, 48));
      else if (n === 3) add(f, pic(st + "1.png", s.zx + 256 + mid, zone.b - 110, 60) + pic(st + "2.png", s.zx + 22 + mid, zone.b - 48, 44));
    } else {
      const y = h ? top + h : 250, free = bot - y;
      if (free > 190) add(f, pic(st === "star" ? "ribbon.png" : "ribbonw.png", s.lx + s.lw / 2 - 70, y + free / 2 - 88, 140) + pic(st + "1.png", s.lx + 20, y + free / 2 - 60, 76) + pic(st + "2.png", s.lx + s.lw - 90, y + free / 2 + 10, 60));
    }
    if (list && n && !s.listTop && lastWide(list) < s.lw - 70) add(f, pic(st + "3.png", s.lx + s.lw - 58, bot - 62, 50));
  }

  const ring = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M78 12C40-4 6 22 6 54C8 90 50 102 76 90C104 74 100 26 66 10" fill="none" stroke="#a32b2b" stroke-width="6" stroke-linecap="round"/></svg>';
  function scale(sc, x, y, w, s) {
    const lo = sc.min == null ? 1 : sc.min, hi = sc.max == null ? 10 : sc.max, v = Math.round(sc.v);
    return `<div class="cw-scale" style="${px({ left: x, top: y, width: w, height: s * 2, "font-size": s })}">${Array.from({ length: hi - lo + 1 }, (_, i) => `<span class="${lo + i === v ? "on" : ""}">${lo + i === v ? ring : ""}${lo + i}</span>`).join("")}</div>`;
  }
  /* слова висят на ёлке; одно слово — посередине */
  function words(f, d, cx, ys, sizes, max) {
    const w = ((d.words || {}).items || []).slice(0, 3);
    const at = w.length === 1 ? [1] : [0, 1, 2], tilt = [-7, 4, -5], dx = [-16, 0, -8];
    add(f, w.map((q, i) => `<div class="cw-word" style="--cx:${cx + dx[at[i]]}px;top:${ys[at[i]]}px;font-size:${sizes[at[i]]}px;--r:${tilt[at[i]]}deg;--k:${i}">${esc(q)}</div>`).join(""));
    f.querySelectorAll(".cw-word").forEach((el) => {
      const k = max / el.offsetWidth;
      if (k < 1) el.style.fontSize = Math.max(16, Math.floor(parseFloat(el.style.fontSize) * k)) + "px";
      el.style.setProperty("--r", (parseFloat(el.style.getPropertyValue("--r")) * Math.min(1, 210 / el.offsetWidth)).toFixed(1) + "deg");
    });
    return w.length;
  }
  function waitBox(f, w, x, y, wd, H, max, min, l, whole) {
    add(f, `<div class="cw-wait" style="${px({ left: x, top: y, width: wd })}--l:${l}px">${lab(w.label)}<div class="cw-ans"><span>${esc(w.text)}</span></div></div>`);
    const el = f.querySelector(".cw-wait"), span = el.querySelector("span");
    /* слово целиком в строку: пока самое длинное слово шире блока, шрифт уменьшается */
    let a = fit(el, H, max, min, !whole);
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap";
    span.parentNode.appendChild(probe);
    const words = w.text.split(/\s+/), longest = () => Math.max(...words.map((q) => { probe.textContent = q; return probe.offsetWidth; }));
    while (a > min && longest() > wd - 4) el.style.setProperty("--a", --a + "px");
    probe.remove();
    return { el, a, h: el.offsetHeight, lines: Math.round(span.offsetHeight / (a * 1.05)) };
  }

  function tvFinal(f, d) {
    add(f, pic("tree.png", 30, 52, 388, 0, "tree"));
    if (words(f, d, 224, [184, 264, 346], [40, 44, 44], 400)) add(f, `<div class="cw-at mid" style="left:224px;top:432px;--l:16px">${lab(d.words.label)}</div>`);
    add(f, pic("star1.png", 34, 94, 64) + pic("star2.png", 352, 108, 58) + pic("star3.png", 20, 262, 44));
    if (d.score) add(f, `<div class="cw-at" style="left:34px;top:484px;--l:16px">${lab(d.score.label)}</div>` + scale(d.score, 34, 502, 384, 30));
    const w = d.wait;
    if (w && w.photo) {
      const wide = w.r > 1.15, big = !w.text;
      add(f, big ? photo(w, wide ? 80 : 112, wide ? 640 : 604, wide ? 296 : 220, wide ? 214 : 284, 3, 1, 3, true, 16) : photo(w, wide ? 184 : 186, wide ? 652 : 608, wide ? 220 : 206, wide ? 168 : 270, 4, 1, 3, true, 16));
      if (w.text) {
        const b = waitBox(f, w, 34, 640, 146, 250, 50, 17, 16), y = Math.max(620, Math.min(712, 770 - b.h / 2));
        b.el.style.top = y + "px";
        if (y > 700) add(f, pic("star6.png", 54, 608, 74));
      } else add(f, pic("star6.png", 26, 640, 66));
    } else if (w && w.text) {
      const b = waitBox(f, w, 34, 614, 384, 272, 66, 22, 16);
      if (b.h < 170) add(f, pic("ribbon.png", 290, 742, 110, 6) + pic("star6.png", 40, 800, 70) + pic("star2.png", 170, 780, 54));
    } else add(f, pic("ribbon.png", 156, 640, 140) + pic("star6.png", 60, 690, 76) + pic("star2.png", 330, 730, 60));
  }

  /* ---------- телефон: четыре папки одна под другой, вся карточка на одном экране */
  const Y = [250, 690, 1054, 1540];
  const PH = [
    { tx: -1, tw: 420, h: 560, lx: 44, lw: 500, y: 58, H: 424, free: 372, zone: { x: 584, y: 56, w: 476, h: 440 }, cap: [50, 50, 48, 42, 35, 32], c: "#a62c2d", star: "starw" },
    { tx: 560, tw: 420, h: 460, lx: 630, lw: 404, y: 60, H: 352, free: 296, zone: { x: 20, y: 56, w: 580, h: 310 }, cap: [48, 48, 46, 42, 35, 32], c: "#f4e2d0", star: "star" },
    { tx: -1, tw: 330, h: 560, lx: 44, lw: 480, y: 58, H: 470, free: 418, zone: { x: 548, y: 56, w: 520, h: 430 }, cap: [50, 50, 46, 42, 36, 32], c: "#2f5540", star: "starw" },
    { tx: 610, tw: 420, h: 1400, c: "#fdfaf3" }];

  function phFolder(f, items, s, i) {
    const n = items.filter((x) => x.photo).length, m = items.filter((x) => x.text).length, st = s.star;
    if (m) add(f, `<div class="cw-list" style="${px({ left: s.lx, top: s.y, width: s.lw })}--l:${m > 4 ? 19 : 21}px">${rows(items)}</div>`);
    const list = f.querySelector(".cw-list"), cap = s.cap[Math.min(m, 5)];
    let full = false; /* фотографий нет, а ответы длинные — список во всю ширину папки */
    if (list && fit(list, s.H, cap, n ? 23 : 32, !!n) && !n && list.offsetHeight > s.H) {
      full = true;
      list.style.left = "44px";
      list.style.width = "992px";
      fit(list, s.free, cap, 23, true);
    }
    if (n) {
      if (!m) {
        const H = [366, 296, 400][i];
        return add(f, photos(items, row(Math.min(n, 5), 1010, H, i === 1 ? 0 : 1), { x: 35, y: 66, w: 1010, h: H }, 1, 21) + (n < 3 ? pic(st + "1.png", 70, 170, 84) + pic(st + "2.png", 940, 210, 66) : ""));
      }
      const zone = Object.assign({}, s.zone);
      const tpl = i === 1 ? T["phLife" + Math.min(n, 3)] : i === 0 && n === 3 ? T.phCult3 : n === 5 ? T.phPers5 : T[n];
      if (tpl === T[n]) zone.h -= 24;
      add(f, photos(items, tpl, zone, 1, 19));
      if (i === 1) add(f, pic("star4.png", 20, 322, 54) + (!list || lastWide(list) < 330 ? pic("star2.png", 986, 282, 58) : ""));
      if (i === 2 && n === 5) add(f, pic("starw1.png", 580, 402, 72) + pic("starw2.png", 690, 426, 50));
      if (i !== 1 && n <= 2 && m) add(f, pic(st + "1.png", 990, zone.y + (n === 1 ? 330 : 6), 60, 8) + pic(st + "2.png", 580, zone.y + (n === 1 ? 30 : 360), 46));
    } else if (!full) {
      const z = s.zone, cx = z.x + z.w / 2, y = z.y + z.h / 2 - 130;
      add(f, pic(st === "star" ? "ribbon.png" : "ribbonw.png", cx - 95, y, 190, 4) + pic(st + "1.png", cx - 205, y + 110, 84) + pic(st + "2.png", cx + 130, y + 160, 64));
    }
  }

  function phFinal(f, d) {
    const w = d.wait, text = w && w.text;
    add(f, pic("tree.png", 18, 16, 361, 0, "tree"));
    if (words(f, d, 199, [148, 228, 306], [42, 46, 46], 350)) add(f, `<div class="cw-at mid" style="left:199px;top:394px;--l:22px">${lab(d.words.label)}</div>`);
    add(f, pic("star1.png", 34, 62, 58) + pic("star2.png", 318, 78, 50));
    if (d.score) add(f, `<div class="cw-at" style="left:404px;top:270px;--l:22px">${lab(d.score.label)}</div>` + scale(d.score, 402, 300, 350, 31));
    let mid = true; /* в середине свободно: туда встаёт лента, если текст не занял место */
    if (w && w.photo) {
      const wide = w.r > 1.15;
      let under = !text;
      if (text) {
        const b = waitBox(f, w, 800, 336, 264, 92, 50, 34, 22, true);
        under = b.lines === 1 && b.h <= 92 && b.el.querySelector("span").offsetWidth <= 264;
        if (!under) { b.el.remove(); waitBox(f, w, 404, 76, 366, 184, 46, 21, 22); mid = false; }
      }
      const h = under && text ? 228 : 280;
      add(f, wide ? photo(w, 788, under && text ? 120 : 140, 268, 200, 3, 1, 0, true, 20) : photo(w, 800, 102, h * 0.9, h, 4, 1, 0, true, 20));
    } else if (text) {
      waitBox(f, w, 404, 78, 630, 180, 66, 24, 22); mid = false;
      add(f, pic("ribbon.png", 868, 262, 110, 5) + pic("star6.png", 990, 330, 56));
    } else add(f, pic("star6.png", 840, 130, 90) + pic("star3.png", 950, 240, 66));
    if (mid) add(f, pic("ribbon.png", 492, 82, 140) + pic("star3.png", 420, 116, 54) + pic("star2.png", 660, 166, 64));
  }

  /* ---------- сборка */
  function mount(host, d, kind, view) {
    const V = view || { W: 1920, H: 1080, bx: 0 }, sx = (V.W - 1920) / 4, dy = V.H - 1080, far = (x, w) => x + V.bx * (x + w / 2) / 960;
    const tv = kind !== "ph", S = tv ? TV.map((s, i) => Object.assign({}, s, { x: s.x + i * sx, w: s.w + sx, lw: s.lw + sx, zw: s.zw + sx })) : PH, title = `2026 ${esc(d.name)}’s Wrapped`, tabs = d.tabs || [];
    const deco = tv
      ? [["star1", 250, 22, 92], ["star2", 120, 74, 56], ["star3", 366, 108, 48], ["star4", 1580, 24, 92], ["star5", 1742, 80, 54], ["star6", 1508, 108, 46]].map(([f, x, y, w]) => pic(f + ".png", far(x, w), y, w)).join("") + pic("ribbon.png", 24, -6, 110, -8) + pic("ribbon.png", V.W - 126, -8, 112, 8)
      : [["star3", 500, 188, 58], ["star4", 950, 184, 66], ["star5", 870, 210, 34]].map(([f, x, y, w]) => pic(f + ".png", x, y, w)).join("") + pic("ribbon.png", 8, -6, 74, -8, "top") + pic("ribbon.png", 998, -6, 74, 8, "top");
    const fold = S.map((s, i) => {
      const h = tv ? 920 + dy : s.h, box = tv ? { left: s.x, top: 168, width: s.w, height: h } : { left: 0, top: Y[i] - 56, width: 1080, height: h };
      return `<div class="cw-f f${i}" style="${px(box)}--i:${i};z-index:${i + 1}">${folder(tv ? s.w : 1080, h, s.tx, s.tw, tv ? 52 : 56, s.c)}<div class="cw-tab" style="${px({ left: Math.max(0, s.tx), top: 14, width: s.tw, "font-size": tv ? 33 : 42 })}">${esc(tabs[i])}</div></div>`;
    }).join("");
    host.innerHTML = `<div class="cw ${tv ? "tv" : "ph"}"><div class="cw-title" style="top:${tv ? 38 : 72}px"><b style="font-size:${tv ? 116 : 104}px">${title}</b></div>${deco}${fold}</div>`;
    const el = host.firstChild, b = el.querySelector(".cw-title b"), room = tv ? 1060 : 930, over = (b.offsetWidth * 0.8) / room;
    if (over > 1) b.style.fontSize = Math.floor((tv ? 116 : 104) / over) + "px";
    const F = el.querySelectorAll(".cw-f");
    (d.folders || []).slice(0, 3).forEach((items, i) => (tv ? tvFolder : phFolder)(F[i], items, S[i], i, dy, sx));
    if (tv) {
      /* последняя папка — цельная картинка с ёлкой: увеличивается целиком и стоит по центру */
      add(F[3], `<div class="cw-in" style="left:${sx / 2}px;transform:scale(${Math.min(1.04 + sx / 400, 1 + dy / 900).toFixed(3)})"></div>`);
      tvFinal(F[3].lastChild, d);
    } else phFinal(F[3], d);
    /* снимок не загрузился — убираем рамку, а не показываем битую картинку */
    el.querySelectorAll(".cw-p img").forEach((x) => x.addEventListener("error", () => {
      if (!x.dataset.again) { x.dataset.again = "1"; setTimeout(() => { x.src = x.getAttribute("src") + "?2"; }, 900); return; } /* wi-fi моргнул — пробуем ещё раз */
      const p = x.parentNode, b = p.nextElementSibling;
      if (b && b.classList.contains("bow")) b.remove();
      p.remove();
    }));
    return el;
  }

  /* телефон: вписать карточку в видимую часть экрана */
  function place(host) {
    const el = host && host.querySelector(".cw.ph");
    if (!el) return;
    /* на низком экране сначала уходит пустое поле над заголовком, и только потом карточка уменьшается */
    const w = host.clientWidth, h = host.clientHeight, cut = Math.max(0, Math.min(54, 1920 - (h * 1080) / w)), H = 1920 - cut, k = Math.min(w / 1080, h / H);
    el.classList.toggle("low", cut > 10);
    el.style.transform = `translate(${(w - 1080 * k) / 2}px, ${(h - H * k) / 2 - cut * k}px) scale(${k})`;
  }

  /* картинки карточки подгружаются заранее, чтобы ёлка и банты не появлялись с опозданием */
  const FILES = ["tree.png", "bow.svg", "ribbon.png", "ribbonw.png", "noise.png"].concat([1, 2, 3, 4, 5, 6].map((i) => `star${i}.png`), [1, 2, 3].map((i) => `starw${i}.png`));
  const ready = [];
  function preload() { if (!ready.length) FILES.forEach((f) => { const i = new Image(); i.src = DIR + f; ready.push(i); }); }

  return { mount, place, preload, folder, photos, pic, T, TALL };
})();
