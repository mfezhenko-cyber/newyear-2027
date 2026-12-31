/* Главный экран: раунды-подарки с обратным отсчётом и часы до Нового года. Время — в times.js */
window.Gifts = (function () {
  const T = window.TIMES || {}, R = T.rounds || {}, DIR = "/static/card/";
  /* репетиция: /host?now=2026-12-31T19:59:50 — часы игры пойдут с этого времени (CET) */
  const want = new URLSearchParams(location.search).get("now");
  const shift = want ? (Date.parse(/[+Z]/.test(want.slice(10)) ? want : want + "+01:00") || Date.now()) - Date.now() : 0;
  const now = () => (shift ? Date.now() + shift : window.W.serverNow() * 1000);
  const at = (id) => Date.parse(R[id] || "") || 0;
  const time = (id) => (at(id) ? R[id].slice(11, 16) : "");
  const due = (id) => now() >= at(id);
  const NY = Date.parse(T.newYear || "") || 0;

  let uid = 0;
  const px = (o) => Object.entries(o).map(([k, v]) => `${k}:${typeof v === "number" ? v + "px" : v}`).join(";");
  const RED = ["#d8323c", "#9d0f1c", "#5e0610"], GOLD = ["#f3d68f", "#bf9240", "#8c6420"], GREEN = ["#4f8a66", "#2b5a42", "#163527"];

  /* ---------- атласный бант */
  function bow(x, y, w, c, z) {
    const i = ++uid;
    return `<svg class="g-bow" viewBox="0 0 220 200" style="${px({ left: x, top: y, width: w, "z-index": String(z) })}"><defs><linearGradient id="gq${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset=".5" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient><linearGradient id="gt${i}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c[1]}"/><stop offset=".45" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient></defs>
      <path d="M104 56C92 96 70 130 46 168L72 162L84 188C100 146 114 104 118 60Z" fill="url(#gt${i})"/><path d="M116 56C128 96 150 126 178 160L152 160L144 188C124 146 106 104 102 60Z" fill="url(#gt${i})"/>
      <path d="M108 54C84 10 26 -8 10 20C-6 52 30 96 62 88C86 82 100 68 108 60Z" fill="url(#gq${i})"/><path d="M112 54C136 10 194 -8 210 20C226 52 190 96 158 88C134 82 120 68 112 60Z" fill="url(#gq${i})"/>
      <path d="M104 54C82 34 52 28 34 40C52 50 78 58 104 60Z" fill="${c[2]}" opacity=".75"/><path d="M116 54C138 34 168 28 186 40C168 50 142 58 116 60Z" fill="${c[2]}" opacity=".75"/>
      <path d="M20 22C40 6 76 26 98 48M200 22C180 6 144 26 122 48" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="4" stroke-linecap="round"/>
      <rect x="92" y="38" width="36" height="38" rx="12" fill="url(#gt${i})"/><path d="M101 42V72M112 41V73" stroke="${c[2]}" stroke-width="2.5" opacity=".6"/></svg>`;
  }

  /* ---------- обёрточная бумага: звёзды мелком, шотландка, полоска */
  function stars(w, h) {
    let s = "";
    for (let r = 0; r * 112 < h; r++) for (let c = 0; c * 104 < w + 60; c++) {
      const x = c * 104 - (r % 2) * 52 + 6, y = r * 112 + 40;
      s += `<image href="${DIR}starw${((r + c) % 3) + 1}.png" x="${x}" y="${y}" width="58" height="58" opacity=".3" transform="rotate(${((r * 37 + c * 53) % 40) - 20} ${x + 29} ${y + 29})"/>`;
    }
    return s;
  }
  function plaid(w, h) {
    const line = (k, a, b) => { /* a, b — путь по горизонтали или по вертикали */
      const p = (d) => a + (k + d) + b;
      return `<path d="${p(0)}${p(34)}" stroke="#16382a" stroke-width="22" opacity=".5"/><path d="${p(17)}" stroke="#e9c987" stroke-width="2.4" opacity=".7"/><path d="${p(76)}" stroke="#b5383a" stroke-width="5" opacity=".75"/>`;
    };
    let s = "";
    for (let y = 26; y < h; y += 118) s += line(y, "M0 ", `H${w}`);
    for (let x = 20; x < w; x += 118) s += line(x, "M", ` 0V${h}`);
    return s;
  }
  function stripe(w, h) {
    let s = "";
    for (let x = 6; x < w; x += 40) s += `<path d="M${x} 0V${h}" stroke="#a62c2d" stroke-width="13" opacity=".8"/><path d="M${x + 18} 0V${h}" stroke="#a62c2d" stroke-width="2" opacity=".6"/>`;
    return s;
  }
  const WRAP = { red: [stars, GOLD], green: [plaid, RED], cream: [stripe, GREEN], white: [stripe, RED] };
  const satin = (c, dir) => `linear-gradient(${dir},${c[2]} 0,${c[1]} 12%,${c[0]} 34%,${c[1]} 62%,${c[0]} 84%,${c[2]} 100%)`;

  /* упаковка поверх папки: o = { tone, w, h, vis — сколько ширины видно, fill — цвет папки } */
  const Y = (o) => 236 + Math.max(0, o.h - 920) * 0.3;
  function seal(o) {
    const [paper, c] = WRAP[o.tone] || WRAP.red, cx = o.vis / 2 + 2, y = Y(o), h = o.h + 40 - 52;
    return `<svg class="g-paper" width="${o.w}" height="${h}" viewBox="0 0 ${o.w} ${h}"><rect width="${o.w}" height="${h}" fill="${o.fill}"/>${paper(o.w, h)}</svg>
      <i class="g-rv" style="left:${cx - 34}px;background:${satin(c, "90deg")}"></i><i class="g-rh" style="top:${y}px;background:${satin(c, "180deg")}"></i>${bow(cx - 165, y - 78, 330, c, 20)}`;
  }
  const digits = (id, cls) => `<span class="g-cd ${cls || ""}" data-cd="${id}"></span>`;
  function tag(o, id, i) {
    const cx = o.vis / 2 + 2, y = Y(o);
    return `<svg class="g-cord" viewBox="0 0 200 170" style="left:${cx - 100}px;top:${y + 34}px"><path d="M100 0C70 60 78 110 92 156M100 0C130 60 118 110 104 156" fill="none" stroke="#e8d3a2" stroke-width="3.4"/></svg>
      <span class="g-tag" style="left:${cx - 178}px;top:${y + 152}px;--r:${[-3, 2.4, -2][i % 3]}deg"><span class="g-tg"><u></u><small>до открытия</small><small data-days="${id}"></small>${digits(id)}</span></span>`;
  }

  /* ---------- венок из еловых веток (рисуется один раз) */
  const rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  let ringSrc = "";
  function ring() {
    if (ringSrc) return ringSrc;
    const S = 320, th = 52, K = 2, cv = document.createElement("canvas"), r = rnd(23), rad = S / 2 - th * 1.02, len = 2 * Math.PI * rad;
    const FP = [["#0d2114", "#13301b", "#183a21"], ["#1c4527", "#265732", "#1f4d2b"], ["#336a3b", "#437d47", "#5b9459", "#2d6136"]];
    cv.width = cv.height = S * K;
    const x = cv.getContext("2d");
    x.scale(K, K); x.lineCap = "round";
    const pos = (d) => { const a = d / rad - Math.PI / 2; return [S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad, a + Math.PI / 2]; };
    const twig = (cx, cy, a, L, nl, lay, lw) => {
      const P = FP[lay], n = Math.max(7, L / (lw * 1.5)), b = (r() - 0.5) * 0.7;
      for (let i = 0; i < n; i++) {
        const k = i / n; a += b / n; cx += Math.cos(a) * L / n; cy += Math.sin(a) * L / n;
        for (const s of [-1, 1]) {
          const q = a + s * (0.45 + r() * 0.5), l = nl * (1 - 0.5 * k * k) * (0.7 + r() * 0.55);
          x.strokeStyle = P[(r() * P.length) | 0]; x.lineWidth = lw * (0.65 + r() * 0.6);
          x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(q) * l, cy + Math.sin(q) * l); x.stroke();
        }
      }
    };
    const dot = (a, b, s, stops) => { const g = x.createRadialGradient(a[0], a[1], a[2], b[0], b[1], s); stops.forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.beginPath(); x.arc(b[0], b[1], s, 0, 7); x.fill(); };
    for (let lay = 0; lay < 3; lay++) for (let i = 0; i < len; i += th * (lay ? 0.2 : 0.13)) {
      const [px0, py0, ta] = pos(i), sd = r() < 0.5 ? -1 : 1;
      twig(px0 + (r() - 0.5) * th * 0.3, py0 + (r() - 0.5) * th * 0.3, ta + sd * (0.25 + r()), th * (0.62 + r() * 0.38) * (1 - lay * 0.12), th * 0.27, lay, th / 42);
    }
    for (let i = th * 0.4; i < len; i += th * 0.62) {
      const [a, b] = pos(i), lx = a + (r() - 0.5) * th * 0.75, ly = b + (r() - 0.5) * th * 0.75, s = th / 26;
      dot([lx, ly, 0], [lx, ly], s * 4.6, [[0, "rgba(255,205,110,.85)"], [0.3, "rgba(255,205,110,.32)"], [1, "rgba(255,205,110,0)"]]);
      x.fillStyle = "#fff6d8"; x.beginPath(); x.arc(lx, ly, s, 0, 7); x.fill();
    }
    for (let i = th; i < len; i += S * 0.42) {
      const [a, b] = pos(i), s = th * 0.085;
      for (const [u, w] of [[0, 0], [0.15, 0.05], [0.05, 0.15]]) dot([a + u * th - s * 0.35, b + w * th - s * 0.4, s * 0.1], [a + u * th, b + w * th], s, [[0, "#ff9a8c"], [0.35, "#c8202a"], [1, "#6d0710"]]);
    }
    return (ringSrc = cv.toDataURL());
  }

  /* ---------- циферблат: стрелки идут по-настоящему, по CET */
  const ROM = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  function dial(x, y, s) {
    const i = ++uid, P = (a, r) => [100 + Math.sin(a) * r, 100 - Math.cos(a) * r];
    const ticks = Array.from({ length: 60 }, (_, k) => { const a = k * Math.PI / 30; return `<path d="M${P(a, 88)}L${P(a, k % 5 ? 85 : 82)}" stroke="#5d1716" stroke-width="${k % 5 ? 0.8 : 2.2}"/>`; }).join("");
    const nums = ROM.map((n, k) => { const a = k * 30, q = P(a * Math.PI / 180, 69); return `<text x="${q[0]}" y="${q[1]}" transform="rotate(${a > 90 && a < 270 ? a + 180 : a} ${q[0]} ${q[1]})" text-anchor="middle" dominant-baseline="central" font-size="19" letter-spacing="-.8" fill="#8d2324" font-family="Georgia,serif">${n}</text>`; }).join("");
    return `<svg class="g-dial" viewBox="0 0 200 200" style="${px({ left: x, top: y, width: s, height: s })}"><defs><linearGradient id="gdr${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e2a4"/><stop offset=".5" stop-color="#bf9240"/><stop offset="1" stop-color="#8c6420"/></linearGradient><radialGradient id="gdf${i}" cy=".4"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#f6ead2"/></radialGradient></defs>
      <circle cx="100" cy="100" r="99" fill="url(#gdr${i})"/><circle cx="100" cy="100" r="91" fill="url(#gdf${i})" stroke="#8c6420"/>${ticks}${nums}
      <g data-h="h"><path d="M97 108L98 66C93 60 95 53 100 46C105 53 107 60 102 66L103 108Z" fill="#3c0f0f"/></g><g data-h="m"><path d="M98 112L98.8 38C96 32 98 26 100 19C102 26 104 32 101.2 38L102 112Z" fill="#3c0f0f"/></g><g data-h="s"><path d="M99.4 118L99.7 24H100.3L100.6 118Z" fill="#c8202a"/></g><circle cx="100" cy="100" r="5" fill="url(#gdr${i})" stroke="#5e3d0c" stroke-width=".8"/></svg>`;
  }
  /* венок с часами, под ним — сколько осталось до Нового года */
  const clock = () => `<div class="g-clock"><img class="g-ring" src="${ring()}" alt="">${dial(71, 71, 178)}${bow(106, -40, 108, RED, 5)}</div>
    <div class="g-ny"><small data-ny="label"></small>${digits("ny", "big")}</div>`;

  /* ---------- отсчёт */
  const p2 = (n) => String(n).padStart(2, "0");
  function left(ts) {
    const s = Math.max(0, Math.ceil((ts - now()) / 1000)), d = Math.floor(s / 86400);
    return { s, days: d ? d + " " + window.W.plural(d, "день", "дня", "дней") : "", hms: `${Math.floor(s / 3600) % 24}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}` };
  }
  const put = (el, s) => { if (el._s !== s) { el._s = s; el.innerHTML = [...s].map((q) => `<i${q === ":" ? ' class="c"' : ""}>${q}</i>`).join(""); } };
  const word = (el, s) => { if (el && el.textContent !== s) el.textContent = s; };
  function tick(root) {
    root.querySelectorAll("[data-cd]").forEach((el) => {
      const ny = el.dataset.cd === "ny", l = left(ny ? NY : at(el.dataset.cd));
      if (ny) {
        const box = el.parentNode;
        box.classList.toggle("done", !l.s);
        word(box.querySelector("[data-ny]"), l.s ? "до Нового года" + (l.days ? " " + l.days : "") : "С Новым");
        if (!l.s) return void (el._s = null, word(el, "2027 годом!"));
      } else word(el.parentNode.querySelector("[data-days]"), l.days);
      put(el, l.hms);
    });
    const t = new Date(now() + 3600e3), h = t.getUTCHours(), m = t.getUTCMinutes(), s = t.getUTCSeconds();
    root.querySelectorAll("[data-h]").forEach((el) => { el.style.transform = `rotate(${el.dataset.h === "h" ? (h % 12) * 30 + m / 2 : el.dataset.h === "m" ? m * 6 + s / 10 : s * 6}deg)`; });
  }

  return { now, at, time, due, seal, tag, clock, tick, NY, shifted: !!shift };
})();
