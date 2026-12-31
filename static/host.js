/* Экран телевизора: папки раундов с ёлкой, вопросы, результаты, итоги, личные карточки */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const e = W.esc, t = W.t, L = window.Look, GF = window.Gifts;
  const stage = $("#stage"), viewEl = $("#view"), overlayEl = $("#overlay"), barEl = $("#bar");
  const S = { v: null, key: "", sel: 0, typed: "", typedTimer: null, help: false, online: true, testMidnight: null, midTimer: null, happyShown: false, timerInt: null, homeInt: null, wrapped: {} };

  const KICKER = { majority: "Majority Report", quiz: "Викторина", vote: "Голосование", scale: "Шкала", text: "Пишем на телефонах", month: "Угадай месяц",
    number: "Назовите число", task: "Поиск в телефоне", duo: "Вопрос для пар", allocate: "Распределите очки", choice: "Выбираем",
    truth: "Правда или ложь?", guess: "Впишите ответ", recap: "Итоги года" };
  const KICKER_RU = { majority: "Да или нет?" };
  const kicker = (v, st) => (st.kicker || ((v.boxMeta || {}).lang === "ru" && KICKER_RU[st.type]) || KICKER[st.type] || "");
  const DIR = { PAST: "PAST · кем мы были", WORLD: "WORLD · каким был мир", US: "US · какими были мы", FUTURE: "FUTURE · куда мы идём" };

  /* ---------- сцена занимает всё окно. Середина 1920×1080 видна всегда, а если окно шире или выше,
     вокруг неё остаётся запас: bx — слева и справа, by — сверху и снизу. Папки и фон тянутся на весь запас */
  const G = { bx: 0, by: 0, W: 1920, H: 1080 };
  function fit() {
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1;
    G.W = Math.ceil(window.innerWidth / s); G.H = Math.ceil(window.innerHeight / s);
    G.bx = Math.max(0, (G.W - 1920) / 2); G.by = Math.max(0, (G.H - 1080) / 2);
    stage.style.width = G.W + "px"; stage.style.height = G.H + "px";
    stage.style.transform = `scale(${s})`;
    stage.style.setProperty("--bx", G.bx + "px"); stage.style.setProperty("--by", G.by + "px");
  }
  fit();
  let fitT;
  window.addEventListener("resize", () => { fit(); clearTimeout(fitT); fitT = setTimeout(relayout, 120); });
  /* окно поменяло форму: папки перерисовываются под новую ширину, вопрос и видео не перезапускаются */
  function relayout() {
    if (!S.v) return;
    show.relayout();
    const folds = viewEl.querySelector(".fr-folds");
    if (!S.v.box || onCard(S.v) || viewEl.querySelector(".stairs, .pwall")) {
      render(S.v, S.v, true);
      viewEl.getAnimations({ subtree: true }).forEach((a) => { try { a.finish(); } catch (err) { /* бесконечная — пусть идёт */ } });
    } else if (folds && S.folds) folds.innerHTML = S.folds();
  }

  const snow = W.snow($("#snow"));
  const fx = W.fireworks($("#fx"));
  /* полночь поверх любого экрана: включается сама за 10 секунд до Нового года */
  const show = window.Midnight.create({ stage, G, control, quiet: () => { if (S.help) { S.help = false; overlayEl.dataset.o = ""; overlay(S.v, null); } if (V.el) vidStop(); } });

  /* ---------- данные */
  W.poll("host", null, onView, (ok) => { S.online = ok; bar(); });

  function onView(v) {
    const prev = S.v;
    S.v = v;
    show.view(v);
    const key = sceneKey(v);
    if (key !== S.key) {
      S.key = key;
      render(v, prev);
    } else {
      live(v, prev);
    }
    overlay(v, prev);
    bar();
    if (v.error) toast(v.error, 6000);
  }

  function sceneKey(v) {
    if (!v.box) return "tree";
    let k = [v.box, v.step, v.phase].join("|");
    if (v.box === "wrapped") k += "|" + (v.ai && v.ai.status);
    return k;
  }

  function cur() { return S.v && S.v.cur; }
  const posterBox = (v) => !!(v.box && (v.boxMeta || {}).poster);
  const onCard = (v) => !!(v.box && v.card && v.cur && v.cur.part === "card");
  function kindOf(v) {
    if (!v.box) return "tree";
    const bm = v.boxMeta || {};
    return bm.kind || "game";
  }

  /* ---------- главный рендер */
  function render(v, prev, quiet) {
    if ((v.boxMeta || {}).cards) window.Card.preload();
    clearInterval(S.timerInt);
    clearInterval(S.homeInt);
    vidReset();
    const clean = v.cur && (v.cur.type === "summary" || (v.cur.type === "intro" && (((v.boxMeta || {}).images || []).length || (v.boxMeta || {}).poster)));
    stage.className = "scene k-" + kindOf(v) + (clean ? " clean" : "") + (onCard(v) ? " cards" : posterBox(v) ? (v.cur && v.cur.type === "intro" ? " poster-first" : " poster") : "");
    let html = "";
    const st = v.cur;
    if (!v.box) html = treeScene(v);
    else if (!st) html = `<div class="sl-scene"><div class="slcard paper"><div class="l"><h2>Пустой раунд</h2><div class="tx">В content.json у этого раунда нет шагов.</div></div></div></div>`;
    else if (st.type === "intro") html = introScene(v, giftSpot(v.box));
    else if (st.type === "fin") html = finScene(v);
    else if (st.type === "personal") html = personalScene(v);
    else if (st.type === "awards") html = awardsScene(v);
    else if (onCard(v)) html = "<div data-card></div>";
    else if (st.type === "summary") html = st.part === "score" ? sumScore(v) : st.part === "people" ? sumPeople(v) : sumWall(v);
    else if (st.type === "slide") html = slideScene(v);
    else if (st.type === "midnight") html = midnightStepScene(v);
    else if (posterBox(v) && (st.type === "recap" || st.type === "scale")) html = v.phase === "reveal" ? posterReveal(v) : posterAsk(v);
    else if (v.phase === "reveal") html = scored(st) ? answerScene(v) : revealScene(v);
    else html = askScene(v);
    viewEl.innerHTML = html;
    after(v, prev, quiet);
  }

  function after(v, prev, quiet) {
    if (onCard(v)) window.Card.mount(viewEl.querySelector("[data-card]"), v.card, "tv", G);
    fitLeft();
    W.countUp(viewEl);
    W.fitPhotos(viewEl);
    preload(v);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      viewEl.querySelectorAll("[data-w]").forEach((el) => (el.style.width = el.dataset.w));
      viewEl.querySelectorAll("[data-left]").forEach((el) => (el.style.left = el.dataset.left));
    }));
    viewEl.querySelectorAll("[data-qr]").forEach((el) => qrInto(el, el.dataset.qr));
    const st = v.cur;
    if (st && viewEl.querySelector(".vid")) vidInit(v.phase === "reveal" ? st.answerVideo : st.video);
    if (!v.box) {
      markSel();
      S.nyWas = null;
      homeTick();
      S.homeInt = setInterval(homeTick, 250);
    }
    if (st && st.type === "intro") setTimeout(W.SFX.open, stage.classList.contains("clean") ? 1100 : 0);
    if (!quiet && st && (v.phase === "reveal" || st.type === "summary")) W.SFX.reveal();
    if (st && st.timer && v.phase === "ask") startTimer(st);
    if (st && st.type === "midnight") startMidnight();
    if (st && st.type === "fin" && st.kind === "outro") { fx.start(14); W.SFX.bells(); }
  }

  /* ответ с длинным пояснением: надписи уменьшаются, пока всё не поместится на экран */
  function fitLeft() {
    const box = viewEl.querySelector(".duo2 .lft");
    if (!box) return;
    const els = [...box.querySelectorAll(".alabel .up, .awhy, .qt, .aq")];
    /* offsetTop не зависит от анимации появления, а scrollHeight ловит значки на кружках */
    const over = () => { const k = [...box.children].map((x) => [x.offsetTop, x.offsetTop + x.offsetHeight]); return k.some(([a, b], i) => a < 0 || b > box.clientHeight + 2 || (i && a < k[i - 1][1] - 2)); };
    for (let i = 0; i < 30 && over(); i++) els.forEach((x) => { const f = parseFloat(x.style.fontSize); if (f > 28) x.style.fontSize = f * (x.classList.contains("up") ? 0.93 : 0.97) + "px"; });
  }

  /* фото вопросов раунда грузим заранее, чтобы экран не прыгал */
  const loaded = {};
  function preload(v) {
    ((v.boxMeta || {}).photos || []).forEach((p) => {
      if (loaded[p]) return;
      loaded[p] = new Image();
      loaded[p].src = "/" + p;
    });
  }

  /* снимки с папки на главном экране: к распаковке они уже загружены */
  function preloadBox(b) {
    (b.poster ? b.poster.photos.map((q) => q.src) : b.images || []).forEach((p) => {
      if (!loaded[p]) { loaded[p] = new Image(); loaded[p].src = "/" + p; }
    });
  }

  /* обновление без перерисовки сцены */
  function live(v, prev) {
    const st = v.cur;
    if (!v.box) {
      const lob = viewEl.querySelector("[data-live=lobby]");
      if (lob) lob.innerHTML = lobbyPeople(v);
      const side = viewEl.querySelector(".h-side");
      if (side && side.dataset.mode !== sideMode(v)) sidePaint(v, side);
      homeTick();
      return;
    }
    if (st && v.phase === "ask") {
      const a = viewEl.querySelector("[data-live=answered]");
      if (a) a.innerHTML = answeredAvas(v, prev);
      const c = viewEl.querySelector("[data-live=count]");
      if (c) c.textContent = v.answered.length + "/" + expected(v);
      const n = viewEl.querySelector("[data-live=notes]");
      if (n) n.innerHTML = "<i></i>".repeat(v.answered.length);
      const was = prev ? prev.answered.length : 0;
      if (v.answered.length > was) {
        if (v.answered.length >= expected(v)) W.SFX.done(); else W.SFX.tick();
      }
    }
  }

  /* кто отвечает в этом раунде: ведущие раунда (without) не в счёт */
  const playing = (v, ids) => ids.filter((id) => !(v.out || []).includes(id));
  function expected(v) { return Math.max(playing(v, v.players).length, 1); }

  /* ---------- детали оформления: папка во весь экран, белые подписи, снимки в рамках с бантом */
  const pill = (s, cls) => `<span class="pill ${cls || ""}">${s}</span>`;
  const bow = (w, css) => L.img("bow.svg", "bow", `width:${w}px;${css || ""}`);
  const wf = (inner, r, cls, bw) => `<div class="wf ${cls || ""}" style="--r:${r}deg">${inner}${bw === 0 ? "" : bow(bw || 190)}</div>`;
  /* украшения расходятся вместе с краями экрана: чем ближе к краю, тем дальше уезжают */
  const spread = (x, w) => (((x + (w || 0) / 2) - 960) / 960).toFixed(3);
  const at = (f, x, y, w, r) => L.img(f, "deco", `left:calc(${x}px + var(--bx) * ${spread(x, w)});top:calc(${y}px + var(--by) * ${((y + w / 2 - 540) / 540).toFixed(3)});width:${w}px;--r:${r || 0}deg`);

  /* ширина слов меряется настоящим шрифтом, поэтому переносы считаются точно */
  const ruler = document.createElement("canvas").getContext("2d"), TRACK = -0.05;
  function wordWidths(s, track) {
    ruler.font = '400 100px Georgia, "Noto Serif", "PT Serif", "Times New Roman", serif';
    return String(s).split(/\s+/).filter(Boolean).map((q) => (ruler.measureText(q).width + q.length * (track == null ? TRACK : track) * 100) / 100);
  }
  function countLines(ws, w, f, space) {
    let lines = 1, x = 0;
    ws.forEach((k) => {
      const len = k * f;
      if (x && x + space * f + len > w) { lines++; x = 0; }
      if (len > w) { lines += Math.ceil(len / w) - 1; x = len % w; } else x += (x ? space * f : 0) + len;
    });
    return lines;
  }
  /* самый крупный шрифт, при котором текст помещается в прямоугольник и слова не рвутся */
  function fitText(s, w, h, max, min, lh) {
    const ws = wordWidths(s), room = w * 0.98;
    for (let f = max; f > min; f -= 2) if (ws.every((k) => k * f <= room) && countLines(ws, room, f, 0.22) * f * (lh || 1.1) <= h) return f;
    return min;
  }
  /* крупная надпись, как заголовок карточки: прописные и чуть сжатые по ширине */
  const upSize = (s, w, h, max, min) => fitText(String(s).toUpperCase(), w / 0.8, h, max, min, 1.02);
  const up = (s, f, cls) => `<div class="up ${cls || ""}" style="font-size:${f}px">${t(s)}</div>`;

  /* верх экрана с заголовком: звёзды и ленты всегда у самого верха */
  const top = (f, x, y, w, r) => L.img(f, "deco", `left:calc(${x}px + var(--bx) * ${spread(x, w)});top:calc(${y}px - var(--by));width:${w}px;--r:${r || 0}deg`);
  const titleDeco = () => top("star1.png", 1335, 22, 92) + top("star2.png", 1452, 78, 56) + top("star4.png", 500, 26, 84) + top("star5.png", 420, 92, 50) + top("ribbon.png", 1794, -8, 112, 8) + top("ribbon.png", 24, -6, 110, -8);

  /* раунд — папка во весь экран: язычок с названием, рядом звёздочки по числу вопросов.
     title — заголовок над папкой (экраны итогов) */
  function frame(v, body, o) {
    o = o || {};
    const tn = o.tone || L.tone(v), y = o.title ? 150 : 34;
    let x = 46;
    const tabs = L.tabs(v).map((q) => {
      const tw = Math.max(200, Math.round(wordWidths(q.t.toUpperCase()).reduce((a, k) => a + k + 0.2, 0) * 34 + 64)), r = { t: q.t, on: q.on, tone: q.on ? tn : q.tone, x, tw };
      x += tw + 66;
      return r;
    });
    const fold = (q) => `<div class="fr-fold" style="top:${y}px">${window.Card.folder(G.W, G.H + 16 - y, q.x, q.tw, 62, L.C[q.tone])}<div class="fr-tab t-${q.tone}" style="left:${q.x}px;width:${q.tw}px">${e(q.t)}</div></div>`;
    S.folds = () => tabs.filter((q) => !q.on).reverse().concat(tabs.filter((q) => q.on)).map(fold).join("");
    const n = (v.boxMeta || {}).asks || 0; /* звёздочки — только вопросы, без итогов и карточек */
    const dots = o.title || !n || n > 24 ? "" : `<div class="fr-dots">${Array.from({ length: n }, (_, i) => L.img(`star${(i % 6) + 1}.png`, i + 1 === v.step ? "on" : i + 1 < v.step ? "done" : "")).join("")}</div>`;
    const head = o.title ? `<div class="fr-title">${up(o.title, 108, "mid")}</div>${titleDeco()}` : "";
    return `<div class="fr ${o.cls || ""}">${head}${dots}<div class="fr-folds">${S.folds()}</div><div class="fr-body t-${tn}">${body}</div></div>`;
  }
  /* старые типы вопросов (голосование, месяц, таймер…) рисуются светлым по тёмному — им нужна тёмная папка */
  const darkTone = (v) => (L.dark(L.tone(v)) ? L.tone(v) : "red");

  /* ---------- домашний экран: раунд — подарок. До своего времени папка завёрнута в бумагу, на бирке отсчёт;
     в срок упаковка соскальзывает. В четвёртой папке — ёлка с гостями и QR-код, а когда все вошли — часы до Нового года */
  const HOME = { x: [0, 476, 952, 1428], w: [520, 520, 520, 500], tx: [-1, 120, 60, 90], tw: [300, 260, 260, 270] };
  /* горизонтальные снимки лежат стопкой, вертикальные — раскладкой карточки */
  const WIDE = { w: 460, h: 560, big: 0, s: [[14, 26, 318, 206, -4, 1], [150, 172, 300, 196, 3, 2], [8, 306, 286, 190, 2, 3], [196, 396, 262, 172, -4, 4]] };

  /* что помнит этот браузер до конца игры: какие подарки распаковали раньше времени и не спрятан ли QR-код вручную */
  const memo = { key: "", d: {} };
  function mem(v) {
    const k = "home:" + v.session;
    if (memo.key !== k) {
      memo.key = k;
      try { memo.d = JSON.parse(localStorage.getItem(k)) || {}; } catch (err) { memo.d = {}; }
    }
    return memo.d;
  }
  function memSave() { try { localStorage.setItem(memo.key, JSON.stringify(memo.d)); } catch (err) { /* не сохранилось — не страшно */ } }
  const early = (v) => mem(v).open || [];
  const locked = (v, b) => !GF.due(b.id) && !early(v).includes(b.id);
  const slotState = (v, b) => (locked(v, b) ? "L" : "") + (b.opened ? "O" : "");

  function slotInner(v, b, i, fresh) {
    const sx = (G.W - 1920) / 4, H = G.H - 160, dy = G.H - 1080; /* sx — на сколько шире каждая папка */
    const tn = L.color(b, i), p = b.poster, w = HOME.w[i] + sx, shut = locked(v, b), time = GF.time(b.id);
    const o = { tone: tn, fill: L.C[tn], w, h: H, vis: 476 + sx };
    const base = window.Card.folder(w, H + 40, HOME.tx[i], HOME.tw[i], 52, L.C[tn]);
    const tab = `<span class="cw-tab ${time ? "g-time" : ""}" style="left:${Math.max(0, HOME.tx[i])}px;top:14px;width:${HOME.tw[i]}px;font-size:33px">${e(time || W.boxLabel(b))}</span>`;
    if (shut) return `${base}${tab}<span class="g-seal">${GF.seal(o)}${GF.tag(o, b.id, i)}</span>`;
    const pics = p ? p.photos.map((q) => ({ photo: q.src, r: 1.6, text: " " })) : (b.images || []).map((q, k) => ({ photo: q, focus: (b.focus || [])[k], r: 0.75, text: " " }));
    return `${base}${tab}
        <span class="h-t">${up(b.title, upSize(b.title, 400 + sx, 170, 104, 40))}<span class="h-s">${t(b.subtitle)}</span></span>
        ${pics.length ? window.Card.photos(pics.slice(0, p ? 4 : 5), p ? WIDE : window.Card.T[Math.min(5, pics.length)], { x: i ? 16 : 8, y: 322, w: 456 + sx, h: 560 + dy }, Math.min(1.5, 1.06 + dy / 600), 16) : ""}
        ${b.opened ? pill("сыграли ✓", "h-ok") : ""}${fresh ? `<span class="g-bye">${GF.seal(o)}</span>` : ""}`;
  }
  const slotName = (v, b) => (locked(v, b) ? `${W.boxLabel(b)}: откроется в ${GF.time(b.id)}` : `${W.boxLabel(b)}: ${b.title}`);

  function treeScene(v) {
    const n = v.boxes.length, sx = (G.W - 1920) / 4, H = G.H - 160, dy = G.H - 1080;
    const far = (x, w) => x + G.bx + G.bx * spread(x, w);
    const list = v.boxes.slice(0, 3).map((b, i) => {
      const fresh = S.wrapped[b.id] && !locked(v, b); /* пока шёл другой раунд, время пришло */
      if (fresh) S.sel = i;
      return `<button class="cw-f slot t-${L.color(b, i)}" data-box="${e(b.id)}" data-i="${i}" data-st="${slotState(v, b)}" aria-label="${e(slotName(v, b))}" style="left:${HOME.x[i] + i * sx}px;top:176px;width:${HOME.w[i] + sx}px;height:${H}px;--i:${i};z-index:${i + 1}"><span class="in">${slotInner(v, b, i, fresh)}</span></button>`;
    }).join("");
    const extra = n > 3 ? `<div class="h-more">${v.boxes.slice(3).map((b, i) => `<button class="slot pill" data-box="${e(b.id)}" data-i="${i + 3}">${e(b.num)}${locked(v, b) ? "" : " · " + e(b.title)}</button>`).join("")}</div>` : "";
    return `<div class="cw tv home"><div class="cw-title" style="top:24px"><b style="font-size:132px">${e(v.title || "2027’s coming")}</b></div>
      ${[["star1", 404, 24, 92], ["star2", 300, 84, 54], ["star4", 1420, 22, 92], ["star5", 1580, 82, 54]].map(([f, x, y, w]) => window.Card.pic(f + ".png", far(x, w), y, w)).join("")}
      ${window.Card.pic("ribbon.png", 24, -6, 118, -8)}${window.Card.pic("ribbon.png", G.W - 134, -8, 118, 8)}
      ${list}
      <div class="cw-f t-white" style="left:${HOME.x[3] + 3 * sx}px;top:176px;width:${HOME.w[3] + sx}px;height:${H}px;--i:3;z-index:4">${window.Card.folder(HOME.w[3] + sx, H + 40, HOME.tx[3], HOME.tw[3], 52, L.C.white)}
        <div class="cw-tab" style="left:${HOME.tx[3]}px;top:14px;width:${HOME.tw[3]}px;font-size:33px">Кто играет</div>
        <div class="h-tree" style="left:${sx / 2}px;transform:scale(${Math.min(1.08 + sx / 460, 1 + dy / 900).toFixed(3)})"><div class="h-top">${window.Card.pic("tree.png", 34, 66, 432, 0, "tree")}<div class="h-people" data-live="lobby">${lobbyPeople(v)}</div></div>
        <div class="h-side" data-mode="${sideMode(v)}">${sideHTML(v)}</div></div></div>${extra}
    </div>`;
  }

  /* под ёлкой: пока вошли не все — QR-код; потом часы, а код прячется под маленькую кнопку (или клавишу J) */
  const allIn = (v) => v.guests.length > 0 && v.guests.every((g) => v.players.includes(g.id));
  const sideMode = (v) => (GF.NY && (allIn(v) || mem(v).clock) ? "clock" : "qr");
  const ICON = {
    qr: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 2h8v8H2zM4 4v4h4V4zM14 2h8v8h-8zM16 4v4h4V4zM2 14h8v8H2zM4 16v4h4v-4z" fill-rule="evenodd"/><path d="M14 14h3v3h-3zM19 14h3v3h-3zM16.5 16.5h3v3h-3zM14 19h3v3h-3zM19 19h3v3h-3z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2.4"/></svg>',
  };
  function sideHTML(v) {
    if (sideMode(v) === "clock") return `${GF.clock()}<button class="h-chip" data-side="qr" title="Показать QR-код (J)" aria-label="Показать QR-код">${ICON.qr}</button>`;
    return `<div class="h-qr"><div class="qr" data-qr="${e(v.join.url)}"></div>${bow(120)}</div>
        <div class="h-how">Наведите камеру телефона<br><span>${e(v.join.url.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</span></div>
        ${GF.NY ? `<button class="h-chip" data-side="clock" title="Спрятать QR-код и показать часы" aria-label="Спрятать QR-код и показать часы">${ICON.clock}</button>` : ""}`;
  }
  function sidePaint(v, side) {
    side.dataset.mode = sideMode(v);
    side.innerHTML = sideHTML(v);
    side.classList.remove("in"); void side.offsetWidth; side.classList.add("in");
    side.querySelectorAll("[data-qr]").forEach((el) => qrInto(el, el.dataset.qr));
    if (side.dataset.mode === "clock") W.SFX.done();
  }

  /* раз в четверть секунды: цифры, стрелки, и не пора ли распаковать подарок */
  function homeTick() {
    const v = S.v;
    if (!v || v.box || !viewEl.querySelector(".home")) return clearInterval(S.homeInt);
    let next = null;
    v.boxes.slice(0, 3).forEach((b, i) => {
      const el = viewEl.querySelector(`.home .slot[data-i="${i}"]`), st = slotState(v, b), shut = locked(v, b);
      if (!el) return;
      if (el.dataset.st !== st) {
        const fresh = el.dataset.st[0] === "L" && !shut;
        el.dataset.st = st;
        el.setAttribute("aria-label", slotName(v, b));
        el.querySelector(".in").innerHTML = slotInner(v, b, i, fresh);
        if (fresh) { S.sel = i; markSel(); W.SFX.bells(); }
      }
      S.wrapped[b.id] = shut;
      preloadBox(b);
      if (shut && (!next || GF.at(b.id) < GF.at(next.box))) next = { box: b.id, el };
    });
    viewEl.querySelectorAll(".home .slot").forEach((el) => el.classList.toggle("next", !!next && el === next.el));
    const bye = viewEl.querySelector(".g-bye");
    if (bye && !bye.getAnimations().some((a) => a.playState === "running" || a.playState === "paused" || a.pending)) bye.remove();
    GF.tick(viewEl);
  }

  /* открыть раунд; завёрнутый подарок раньше времени не открывается */
  function pick(id) {
    const v = S.v, i = v.boxes.findIndex((b) => b.id === id), b = v.boxes[i];
    if (!b) return;
    if (!locked(v, b)) return control({ action: "open", box: id });
    S.sel = i; markSel();
    const el = viewEl.querySelector(`.home .slot[data-box="${id}"]`);
    if (el) { el.classList.remove("g-no"); void el.offsetWidth; el.classList.add("g-no"); }
    toast("Откроется в " + GF.time(id));
  }
  /* Shift+Enter: распаковать раньше времени (для репетиции); ещё раз — завернуть обратно */
  function unwrap(id) {
    const v = S.v, m = mem(v);
    if (GF.due(id)) return;
    m.open = early(v).includes(id) ? early(v).filter((x) => x !== id) : early(v).concat(id);
    memSave();
    homeTick();
  }
  viewEl.addEventListener("click", (ev) => {
    const chip = ev.target.closest(".h-chip"), el = ev.target.closest(".home .slot");
    if (chip && allIn(S.v)) return control({ action: "overlay", overlay: "qr" }); /* все уже в игре: код на весь экран, щелчок по нему — убрать */
    if (chip) { mem(S.v).clock = chip.dataset.side === "clock"; memSave(); return sidePaint(S.v, viewEl.querySelector(".h-side")); }
    if (el) return ev.shiftKey ? unwrap(el.dataset.box) : pick(el.dataset.box);
  });

  /* гости — шары на ёлке: пока человек не вошёл, шар бледный */
  const BALLS = [[250, 176], [176, 268], [322, 262], [112, 372], [250, 366], [388, 372], [250, 268], [180, 420], [320, 420]];
  function lobbyPeople(v) {
    return v.guests.slice(0, BALLS.length).map((g, i) => {
      const joined = v.players.includes(g.id); /* телефон с погасшим экраном — это не «вышел», лицо остаётся цветным */
      return `<div class="ball" style="left:${BALLS[i][0]}px;top:${BALLS[i][1]}px">${W.ava(v, g.id, 76, joined ? "" : "dim")}${pill(e(g.name))}</div>`;
    }).join("");
  }

  function qrInto(el, url) {
    try {
      const q = qrcode(0, "M");
      q.addData(url);
      q.make();
      el.innerHTML = q.createSvgTag(8, 0);
    } catch (err) { el.textContent = url; }
  }

  function markSel() {
    const slots = viewEl.querySelectorAll(".slot");
    slots.forEach((el, i) => el.classList.toggle("sel", i === S.sel));
  }

  /* ---------- открытие раунда: папка раскрывается на весь экран */
  function flood(from, tn) {
    const f = from || { l: 760, r: 760, t: 400, b: 400 };
    return `<div class="flood" style="--l:${f.l}px;--t:${f.t}px;--rr:${f.r}px;--b:${f.b}px;background-color:${L.C[tn]}"></div>`;
  }

  /* из папки вылетают снимки и складываются в ёлочку, под ней название и подзаголовок */
  const TREE = { x: 960, y: 300, dx: 256, dy: 200, tilt: [-5, 6, 4, -4, -5, 4] };
  function photoTree(v, from) {
    const b = v.boxMeta, T = TREE, tn = L.color(b), dark = L.dark(tn);
    const list = b.images.slice(0, 6), spots = [];
    for (let row = 1; spots.length < list.length; row++) {
      const n = Math.min(row, list.length - spots.length);
      for (let k = 0; k < n; k++) spots.push({ x: T.x + (k - (n - 1) / 2) * T.dx, y: T.y + (row - 1) * T.dy });
    }
    const pics = list.map((p, i) => {
      const s = spots[i], f = (b.focus || [])[i];
      return `<div class="snap" style="left:${s.x}px;top:${s.y}px;--r:${T.tilt[i]}deg;--dx:${T.x - s.x}px;--dy:${600 - s.y}px;--i:${i}"><div class="card"${f ? ` style="--focus:${e(f)}"` : ""}>${W.media(p, "фото")}</div></div>`;
    }).join("");
    const twinkles = Array.from({ length: 34 }, (_, i) => {
      const a = i * 2.39996, r = 430 + ((i * 97) % 470);
      return `<i style="left:calc(${Math.round(960 + Math.cos(a) * r)}px + var(--bx) * ${spread(960 + Math.cos(a) * r)});top:${Math.round(520 + Math.sin(a) * r * 0.55)}px;--s:${4 + (i % 4) * 2}px;--d:${(2 + (i % 5) * 0.5).toFixed(1)}s;--w:-${((i * 37) % 30) / 10}s"></i>`;
    }).join("");
    return `<div class="tree-intro t-${tn}">${flood(from, tn)}
      <div class="halo"></div><div class="beams"></div><div class="twinkles">${twinkles}</div>
      ${pics}${L.img(L.star(tn, 0), "topstar")}
      <div class="sign">${up(b.title, upSize(b.title, 1500, 130, 124, 60), "mid")}${b.subtitle ? `<p>${t(b.subtitle)}</p>` : ""}</div>
    </div>`;
  }

  /* постер: бумага заливает экран, встают строки и поверх них — фотографии */
  function posterIntro(v, from) {
    const b = v.boxMeta, p = b.poster;
    const lines = (p.lines || [b.title]).map((l, i) => `<div class="pl"><span style="--i:${i}">${t(l)}</span></div>`).join("");
    const side = [[p.left, "left", [40, 390, 706, 1006]], [p.right, "right", [40, 706, 1006]]].map(([txt, cls, ys]) => (txt ? ys.map((y) => `<div class="pmark ${cls}" style="top:${y}px">${t(txt)}</div>`).join("") : "")).join("");
    const pics = (p.photos || []).map((x, i) => `<div class="ppic" style="left:calc(${x.x}px + var(--bx) * ${(spread(x.x, x.w) * 0.5).toFixed(3)});top:${x.y}px;width:${x.w}px;--i:${i};--r:${[-3, 3, 2, -3, 3, -2, 2][i % 7]}deg"><img src="/${e(x.src)}" alt="" onerror="this.parentNode.remove()">${i % 3 === 0 ? bow(130) : ""}</div>`).join("");
    const deco = [["star1", 62, 150, 88], ["star4", 118, 520, 64], ["star2", 84, 830, 84], ["star5", 1770, 830, 90], ["star6", 1790, 130, 62]].map(([f, x, y, w]) => at(f + ".png", x, y, w)).join("");
    return `<div class="tree-intro poster-intro">${flood(from, "cream")}<div class="paperflood"></div>
      <div class="plines" style="--n:${(p.lines || [1]).length}">${lines}</div>${side}<div class="pdeco">${deco}</div>${pics}</div>`;
  }

  /* ---------- раунд с рубриками: вопросы и ответы всей группы */
  function posterAsk(v) {
    const st = v.cur, tn = L.tone(v), lo = st.min == null ? 0 : st.min, hi = st.max == null ? 10 : st.max;
    const scale = st.type === "scale" ? `<div class="pscale">${Array.from({ length: hi - lo + 1 }, (_, i) => `<b>${lo + i}</b>`).join("")}</div>` : "";
    const hint = st.photo === "main" ? "Прикрепите фото с телефона 📷" : st.photo ? "Можно с фото 📷" : "";
    const f = upSize(st.q, 1440, scale ? 300 : 500, scale ? 170 : 240, 80), long = countLines(wordWidths(String(st.q).toUpperCase()), 1440 / 0.8 * 0.98, f, 0.22) > 1; /* у длинной надписи верхние звёзды задевали бы буквы */
    return frame(v, `${at(L.ribbon(tn), 60, 128, 150, -8)}${at(L.ribbon(tn), 1712, 128, 150, 8)}${at(L.star(tn, 0), 92, 700, 112)}${at(L.star(tn, 1), 1722, 690, 104)}${long ? "" : at(L.star(tn, 2), 330, 170, 74) + at(L.star(tn, 4), 1500, 180, 84)}
      <div class="pask"><div class="enter">${up(st.q, f, "mid")}</div>${scale}${hint ? `<div class="enter-2">${pill(hint, "xl")}</div>` : ""}</div>${statusRow(v, "", "mid")}`);
  }

  function posterReveal(v) {
    const st = v.cur, r = v.results || {};
    const head = `<div class="pwallq enter">${up(st.q, upSize(st.q, st.type === "scale" ? 1200 : 1720, 92, 90, 44))}</div>`;
    if (!r.n) return frame(v, `${head}<div class="pempty">Никто не ответил</div>`);
    return frame(v, head + (st.type === "scale" ? posterScale(v, st, r) : r.photos ? photoWall(v, r.items) : textWall(v, r.items)));
  }

  const whoTag = (v, id, size) => `<div class="pwho">${W.ava(v, id, size || 46)}<span>${e(W.name(v, id))}</span></div>`;

  function posterScale(v, st, r) {
    const lo = st.min == null ? 0 : st.min, hi = st.max == null ? 10 : st.max;
    const most = Math.max(...Array.from({ length: hi - lo + 1 }, (_, i) => r.vals.filter((x) => Math.round(x.v) === lo + i).length));
    const size = Math.min(118, Math.floor(430 / most) - 10);
    const cols = Array.from({ length: hi - lo + 1 }, (_, i) => {
      const here = r.vals.filter((x) => Math.round(x.v) === lo + i);
      return `<div class="pcol ${here.length ? "" : "none"}"><div class="stackup">${here.map((x, k) => `<div style="--k:${i * 0.09 + k * 0.12}s">${W.ava(v, x.g, size)}</div>`).join("")}</div><b>${lo + i}</b></div>`;
    }).join("");
    return `<div class="pavg enter-2">${pill("в среднем", "l")}<b><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M78 12C40-4 6 22 6 54C8 90 50 102 76 90C104 74 100 26 66 10" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg><span data-count="${r.avg}">0</span></b></div><div class="pcols">${cols}</div>`;
  }

  /* только текст: короткие ответы — строками во всю ширину, длинные и «три слова» — сеткой */
  function textWall(v, items) {
    const n = items.length, words = items.some((x) => x.words), TH = 750;
    if (!words && items.every((x) => (x.text || "").length <= 36)) {
      const h = Math.min(168, Math.floor(TH / n));
      return `<div class="plist">${items.map((x, i) => `<div class="prow" style="--i:${i};height:${h}px">${whoTag(v, x.g, Math.min(84, h - 34))}<div class="ptext" style="font-size:${fitText(x.text, 1330, h * 0.86, 116, 40)}px">${t(x.text)}</div></div>`).join("")}</div>`;
    }
    const cols = n <= 2 ? n : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), w = (1740 - (cols - 1) * 44) / cols, h = (TH - (rows - 1) * 30) / rows - 78;
    return `<div class="pgrid" style="--cols:${cols};--rows:${rows}">${items.map((x, i) => {
      const f = x.words ? Math.min(...x.words.map((q) => fitText(q, w - 10, h / x.words.length, 120, 30))) : fitText(x.text, w - 10, h, 92, 26);
      return `<div class="pcell" style="--i:${i}">${whoTag(v, x.g)}<div class="ptext" style="font-size:${f}px">${x.words ? x.words.map((q) => `<div>${t(q)}</div>`).join("") : t(x.text)}</div></div>`;
    }).join("")}</div>`;
  }

  /* есть фото: раскладываем в 1–3 ряда без обрезки, выбираем раскладку, где снимки крупнее, а подписи помещаются.
     Длинная подпись к вертикальному снимку встаёт сбоку от него, остальные — под именем */
  function photoWall(v, items) {
    const WW = 1720 + 2 * G.bx, HH = 716 + G.by, gap = 34, n = items.length;
    const tiles = items.map((x) => {
      const txt = x.text || "", r = Math.max(0.5, Math.min(2.2, x.r || 1));
      const side = !!x.photo && r < 1.5 && txt.length > 34;
      return { x, txt, r, side, ws: wordWidths(txt, -0.035), ratio: x.photo ? r + (side ? 1.05 : 0) : txt.length > 70 || Math.max(0, ...txt.split(/\s+/).map((q) => q.length)) > 13 ? 1.5 : 1.1 };
    });
    const capH = (q, w, f) => countLines(q.ws, w * 0.97, f, 0.26) * Math.round(f * 1.2);
    const splits = (m, k) => (k === 1 ? [[m]] : Array.from({ length: m - k + 1 }, (_, i) => splits(m - i - 1, k - 1).map((q) => [i + 1].concat(q))).flat());
    let best = null;
    const cards = {}, cardOver = (y, h) => { const key = y.x.g + h; if (!(key in cards)) cards[key] = Math.max(0, 28 - fitText(y.txt, y.ratio * h - 56, h - 44, 92, 14)) * 12; return cards[key]; };
    /* крупные снимки и крупные подписи спорят за место: мелкая подпись чуть снижает оценку раскладки */
    [[33, 1], [29, 0.95], [25, 0.88], [22, 0.76], [19, 0.62]].forEach(([f, weight]) => [56, 82, 112, 142, 172, 202].forEach((cap) => {
      for (let k = 1; k <= Math.min(3, n); k++) {
        const maxH = (HH - gap * (k - 1)) / k - cap;
        if (maxH < 110) continue;
        splits(n, k).forEach((sp) => {
          let at = 0, area = 0, over = 0;
          const rows = sp.map((cnt) => {
            const row = tiles.slice(at, (at += cnt)), h = Math.floor(Math.min(maxH, (WW - gap * (cnt - 1)) / row.reduce((q, y) => q + y.ratio, 0)));
            row.forEach((y) => {
              area += (y.x.photo ? y.r : y.ratio) * h * h;
              if (!y.x.photo) over += cardOver(y, h);
              else if (y.side) over += Math.max(0, capH(y, 1.05 * h - 20, f) - h);
              else if (y.txt) over += Math.max(0, 52 + capH(y, y.ratio * h, f) - cap);
            });
            return { row, h };
          });
          area *= weight * (1 - 0.1 * (Math.max(...sp) - Math.min(...sp)));
          if (!best || over < best.over || (over === best.over && area > best.area)) best = { area, over, rows, cap, f };
        });
      }
    }));
    let i = 0;
    return `<div class="pwall" style="--cap:${best.f}px">${best.rows.map(({ row, h }) => `<div class="pwrow">${row.map((y) => {
      const w = Math.floor(y.ratio * h), img = y.x.photo ? `<img src="/${e(y.x.photo)}" alt="" style="height:${h}px${y.side ? `;width:${Math.floor(y.r * h)}px` : ""}">` : "";
      const body = !img ? `<div class="pcard" style="height:${h}px;font-size:${fitText(y.txt, w - 56, h - 44, 92, 14)}px">${t(y.txt)}</div>`
        : y.side ? `<div class="pside">${img}<div class="pcap" style="max-height:${h}px">${t(y.txt)}</div></div>` : img;
      return `<div class="pshot" data-zoom="${e(y.x.g)}" style="width:${w}px;--i:${i};--r:${[-0.9, 0.8, -0.6, 1, -0.8, 0.7][i % 6]}deg">${body}${img && i++ % 3 === 0 ? bow(Math.min(120, w * 0.4), y.side ? `left:${Math.floor(y.r * h / 2)}px` : "") : ""}${whoTag(v, y.x.g, 38)}${img && y.txt && !y.side ? `<div class="pcap" style="max-height:${best.cap - 48}px">${t(y.txt)}</div>` : ""}</div>`;
    }).join("")}</div>`).join("")}</div>`;
  }

  /* клик по снимку — во весь экран, ещё клик или Esc — обратно */
  viewEl.addEventListener("click", (ev) => {
    const open = viewEl.querySelector(".pzoom");
    if (open) return open.remove();
    const el = ev.target.closest("[data-zoom]");
    const x = el && ((S.v.results || {}).items || []).find((q) => q.g === el.dataset.zoom);
    if (!x || !x.photo) return;
    viewEl.insertAdjacentHTML("beforeend", `<div class="pzoom t-${L.tone(S.v)}" style="background-color:${L.C[L.tone(S.v)]}"><div class="wf" style="--r:-1deg"><img src="/${e(x.photo)}" alt="">${bow(190)}</div><div>${whoTag(S.v, x.g, 60)}${x.text ? `<p>${t(x.text)}</p>` : ""}</div></div>`);
  });

  /* где стояла папка, на которую нажали: из этого места она раскрывается на весь экран */
  function giftSpot(id) {
    const el = viewEl.querySelector(`.home .slot[data-box="${id}"]`);
    if (!el) return null;
    const g = el.getBoundingClientRect(), st = stage.getBoundingClientRect(), k = st.width / G.W;
    return k && g.width ? { l: Math.max(0, Math.round((g.left - st.left) / k)), t: Math.max(0, Math.round((g.top - st.top) / k)) + 52, r: Math.max(0, Math.round((st.right - g.right) / k)), b: 0 } : null;
  }

  function introScene(v, from) {
    const b = v.boxMeta || {};
    if (b.poster) return posterIntro(v, from);
    if ((b.images || []).length) return photoTree(v, from);
    return `<div class="tree-intro t-${L.color(b)}">${flood(from, L.color(b))}<div class="halo"></div><div class="beams"></div>${L.img(L.star(L.color(b), 0), "topstar")}
      <div class="sign solo">${up(b.title, upSize(b.title, 1500, 330, 220, 80), "mid")}${b.subtitle ? `<p>${t(b.subtitle)}</p>` : ""}${b.rules ? `<div class="enter-3">${pill(t(b.rules), "xl")}</div>` : ""}</div></div>`;
  }

  /* ---------- вопрос: сбор ответов */
  function qClass(s) {
    const n = (s || "").length;
    return n < 50 ? "l1" : n < 95 ? "l2" : n < 150 ? "l3" : "l4";
  }

  function answeredAvas(v, prev) {
    const was = prev ? prev.answered : [];
    const joined = playing(v, v.players), ids = joined.length ? joined : playing(v, v.guests.map((g) => g.id));
    return ids.map((id) => {
      const done = v.answered.includes(id);
      return W.ava(v, id, 84, (done ? "" : "dim ") + (done && !was.includes(id) ? "on" : ""));
    }).join("");
  }

  /* кто уже ответил — одной строкой внизу папки */
  function statusRow(v, timer, cls) {
    return `<div class="st-row enter-3 ${cls || ""}">${timer || ""}<b data-live="count">${v.answered.length}/${expected(v)}</b><div class="answered" data-live="answered">${answeredAvas(v, null)}</div></div>`;
  }

  /* выбор из картинок */
  function choicePic(st, i) {
    const f = (st.focus || [])[i];
    return `<div class="cpic"${f ? ` style="--focus:${e(f)}"` : ""}>${W.media(st.images[i], st.options[i])}</div>`;
  }
  function choiceAsk(v, st) {
    const tn = L.tone(v);
    return frame(v, `<div class="cq enter">${`<div style="font-size:${fitText(st.q, 1700, 120, 76, 44)}px">${t(st.q || "")}</div>`}</div>
      ${at(L.star(tn, 0), 40, 300, 92)}${at(L.star(tn, 1), 1790, 640, 84)}${at(L.star(tn, 2), 924, 700, 72)}
      <div class="cpair">${st.options.map((o, i) => `<div class="cside enter-2">${wf(choicePic(st, i) + pill(t(o), "xl"), i ? 1.4 : -1.4, "", 170)}</div>`).join("")}</div>${statusRow(v, "", "mid")}`);
  }

  function askScene(v) {
    const st = v.cur;
    const q = st.q || st.title || "";
    let extra = "";
    if (st.type === "choice" && (st.images || []).length) return choiceAsk(v, st);
    if (st.type === "choice") {
      extra = `<div class="opts">${st.options.map((o) => pill(t(o), "xxl")).join("")}</div>`;
    } else if ((st.type === "quiz" || st.type === "duo") && st.options) {
      extra = `<div class="opts">${st.options.map((o, i) => pill(`<i>${"ABCD"[i] || i + 1}</i>${t(o)}`, "xxl")).join("")}</div>`;
      if (st.type === "duo") extra = `<div class="hint">Каждый отвечает сам, не подглядывая к партнёру. Потом смотрим, совпали ли вы.</div>` + extra;
    } else if (st.type === "duo") {
      extra = `<div class="hint">Каждый пишет ответ сам, не подглядывая к партнёру. Потом смотрим, совпали ли вы.</div>`;
    } else if (st.type === "vote") {
      const list = st.target === "couple" ? v.couples.map((c) => `<div class="cand">${W.coupleAva(v, c.id, 70)}<span>${e(c.name)}</span></div>`)
        : v.guests.map((g) => `<div class="cand">${W.ava(v, g.id, 86)}<span>${e(g.name)}</span></div>`);
      extra = `${st.award ? `<div class="award-ribbon">🏆 ${e(st.award)}</div>` : ""}<div class="cands">${list.join("")}</div>`;
      if (st.prediction) extra = `<div class="hint">🔮 Прогноз на 2027 — попадёт в финальный Wrapped</div>` + extra;
    } else if (st.type === "scale") {
      extra = `<div class="scale-hint"><span>${st.min == null ? 0 : st.min} · ${t(st.minLabel || "")}</span><span>${t(st.maxLabel || "")} · ${st.max == null ? 10 : st.max}</span></div>`;
    } else if (st.type === "month") {
      extra = `<div class="cal">${W.MONTHS.map((m) => `<div>${m}</div>`).join("")}</div>`;
    } else if (st.type === "text") {
      const how = st.show === "named" ? "Ответы покажем с именами." : st.show === "hidden" ? "Никто не увидит: это уйдёт в капсулу и финал." : "Ответы покажем без имён.";
      extra = `<div class="hint">${how}${st.placeholder ? `<br><span style="opacity:.75">Например: ${t(st.placeholder)}</span>` : ""}</div>`;
    } else if (st.type === "number") {
      extra = `<div class="hint">Введите число на телефоне${st.unit ? ` (${t(st.unit)})` : ""}.${st.sum ? " Потом посчитаем, сколько это у всей компании." : ""}</div>`;
    } else if (st.type === "allocate") {
      extra = `<div class="hint">У каждого ${st.budget || 100} очков — распределите их между вариантами:</div><div class="opts">${(st.options || []).map((o, i) => `<div class="opt"><span class="letter">${i + 1}</span><span>${t(o)}</span></div>`).join("")}</div>`;
    } else if (st.type === "task") {
      extra = `<div class="hint">Нашли — жмите «Нашёл!» на телефоне.${st.input ? " " + t(st.input) : ""}</div>`;
    }
    const qtxt = st.type === "task" ? `<div class="task-text">${t(st.text || "")}</div>` : `<div class="qtext ${qClass(q)}">${t(q)}</div>`;
    const timer = st.timer ? `<div class="timer" data-live="timer"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="var(--ln)" stroke-width="8"/><circle class="arc" cx="50" cy="50" r="44" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-dasharray="276.5" stroke-dashoffset="0"/></svg><div class="t">${st.timer}</div></div>` : "";
    const status = st.type === "text"
      ? `<div class="status glass enter-2">${timer}<div class="big" data-live="count">${v.answered.length}/${expected(v)}</div><div class="lbl">записок готово</div><div class="notes-pile" data-live="notes">${"<i></i>".repeat(v.answered.length)}</div><div class="answered" data-live="answered">${answeredAvas(v, null)}</div></div>`
      : `<div class="status glass enter-2">${timer}<div class="big" data-live="count">${v.answered.length}/${expected(v)}</div><div class="lbl">ответили</div><div class="answered" data-live="answered">${answeredAvas(v, null)}</div></div>`;
    const tn = L.tone(v), many = st.options && st.options.length > 2;
    if (st.image && !/^(vote|task|month|text|number|allocate|scale)$/.test(st.type)) {
      const pic = st.video ? vidBox(st.image, 820, 615) : W.photo(st.image, 760, 730, "картинка к вопросу");
      return frame(v, `${photoStars(tn)}<div class="duo2"><div class="lft enter">${pill(e(kicker(v, st)), "l")}
          <div class="qt" style="font-size:${fitText(q, st.video ? 820 : 900, many ? 330 : st.options ? 400 : 540, 112, 44)}px">${t(q)}</div>${extra}${statusRow(v, timer)}</div>
        <div class="rgt enter-2">${wf(pic, st.video ? 0 : 1.6)}</div></div>`);
    }
    return frame(v, `<div class="q-scene">
      <div class="qcard paper enter"><div class="kicker">${e(kicker(v, st))}${st.type === "task" && st.title ? " · " + t(st.title) : ""}</div>${qtxt}${extra}</div>
      <div class="side">${status}${st.image ? `<div class="pic enter-3">${W.media(st.image, "картинка к вопросу")}</div>` : ""}</div>
    </div>`, { tone: darkTone(v) });
  }

  /* звёзды мелом вокруг снимка справа */
  /* звёзды вокруг снимка: едут вместе с ним */
  const near = (f, x, y, w) => L.img(f, "deco", `left:calc(${x}px + var(--ex));top:${y}px;width:${w}px`);
  const photoStars = (tn) => near(L.star(tn, 0), 1010, 150, 96) + near(L.star(tn, 1), 1806, 760, 84) + near(L.star(tn, 2), 1000, 900, 66) + near(L.star(tn, 0), 1780, 150, 60);

  function startTimer(st) {
    const el = () => viewEl.querySelector("[data-live=timer]");
    let rang = false;
    function upd() {
      const box = el();
      if (!box || !S.v) return clearInterval(S.timerInt);
      const started = S.v.started || W.serverNow();
      const left = Math.max(0, st.timer - (W.serverNow() - started));
      box.querySelector(".t").textContent = Math.ceil(left);
      box.querySelector(".arc").setAttribute("stroke-dashoffset", (276.5 * (1 - left / st.timer)).toFixed(1));
      box.classList.toggle("out", left <= 0);
      if (left <= 0 && !rang) { rang = true; W.SFX.done(); }
    }
    upd();
    S.timerInt = setInterval(upd, 250);
  }

  /* ---------- видео: YouTube или файл, прямо внутри рамки
     Пробел или клик — включить и поставить на паузу. Пока ролик не пошёл, на его месте картинка. */
  const YT = "https://www.youtube-nocookie.com";
  const V = { el: null, vd: null, frame: null, file: null, timers: [], state: -1, alive: false };

  function vidBox(poster, w, h) {
    return `<div class="vid" style="width:${w}px;height:${h}px"><div class="vslot"></div><div class="vposter">${W.media(poster, "картинка к видео")}</div><button class="vplay" tabindex="-1" aria-label="Включить видео"></button></div>`;
  }
  function vidReset() {
    V.timers.forEach(clearTimeout);
    Object.assign(V, { el: null, vd: null, frame: null, file: null, timers: [], state: -1, alive: false });
  }
  function vidInit(vd) {
    if (!vd) return;
    V.vd = vd;
    V.el = viewEl.querySelector(".vid");
    V.el.querySelector(".vplay").addEventListener("click", (ev) => { ev.currentTarget.blur(); vidToggle(); });
    if (vd.file) {
      const f = (V.file = document.createElement("video"));
      f.src = "/" + vd.file;
      f.preload = "auto";
      f.playsInline = true;
      f.addEventListener("playing", vidShow);
      f.addEventListener("ended", vidStop);
      f.addEventListener("error", vidFail);
      f.addEventListener("click", vidToggle);
      V.el.querySelector(".vslot").appendChild(f);
    }
    if (vd.auto) V.timers.push(setTimeout(vidToggle, 900));
  }
  function vidShow() { if (V.el) V.el.className = "vid on"; }
  function vidStop() {
    V.timers.forEach(clearTimeout);
    V.timers = [];
    if (V.frame) V.frame.remove();
    if (V.file) { V.file.pause(); V.file.currentTime = 0; }
    V.frame = null;
    V.state = -1;
    V.alive = false;
    if (V.el) V.el.className = "vid";
  }
  function vidFail() {
    vidStop();
    toast("Видео не открылось — проверьте интернет", 5000);
  }
  function ytCmd(func, args) {
    if (V.frame && V.frame.contentWindow) V.frame.contentWindow.postMessage(JSON.stringify({ event: "command", func, args: args || [] }), YT);
  }
  function vidToggle() {
    const vd = V.vd, f = V.file;
    if (!V.el || !vd) return;
    if (f) {
      if (f.paused) f.play().catch(() => { f.controls = true; vidShow(); }); else f.pause();
      return;
    }
    if (V.frame) return ytCmd(V.state === 1 ? "pauseVideo" : "playVideo");
    /* фрагмент начинаем на три секунды раньше и без звука, под картинкой: так не видно заголовка ролика */
    const from = vd.start || 0, lead = Math.min(3, from);
    const fr = (V.frame = document.createElement("iframe"));
    fr.allow = "autoplay; encrypted-media";
    fr.referrerPolicy = "strict-origin-when-cross-origin";
    fr.src = `${YT}/embed/${encodeURIComponent(vd.youtube)}?autoplay=1&controls=0&rel=0&playsinline=1&fs=0&disablekb=1&iv_load_policy=3&enablejsapi=1&start=${from - lead}${lead ? "&mute=1" : ""}&origin=${encodeURIComponent(location.origin)}`;
    V.el.classList.add("wait");
    V.el.querySelector(".vslot").appendChild(fr);
    const hello = () => {
      if (V.frame !== fr || V.alive) return;
      fr.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1 }), YT);
      V.timers.push(setTimeout(hello, 400));
    };
    fr.addEventListener("load", hello);
    V.timers.push(setTimeout(() => { if (V.alive) { if (lead) ytCmd("unMute"); vidShow(); } else vidFail(); }, 9000));
  }
  window.addEventListener("message", (ev) => {
    if (ev.origin !== YT || !V.frame || ev.source !== V.frame.contentWindow) return;
    let d;
    try { d = JSON.parse(ev.data); } catch (err) { return; }
    if (d.event === "onError") return vidFail();
    if (!V.alive) { V.alive = true; ytCmd("addEventListener", ["onError"]); }
    const i = d.info;
    if (!i || typeof i !== "object") return;
    if (i.playerState != null) V.state = i.playerState;
    const at = i.currentTime, vd = V.vd;
    if (V.state === 0 || (vd.end && at >= vd.end)) return vidStop();
    if (V.state === 1 && at > (vd.start || 0) && !V.el.classList.contains("on")) {
      if (vd.start) ytCmd("unMute");
      vidShow();
    }
  });
  /* после клика по ролику клавиши должны снова управлять игрой */
  window.addEventListener("blur", () => setTimeout(() => {
    if (V.frame && document.activeElement === V.frame) { V.frame.blur(); window.focus(); }
  }, 0));

  /* ---------- вопрос с правильным ответом: что верно, почему и кто угадал */
  const scored = (st) => st.type === "truth" || st.type === "guess" || (st.type === "quiz" && !!st.answerImage);
  function answerScene(v) {
    const st = v.cur, r = v.results || {}, right = r.right || [];
    const guess = st.type === "guess";
    const said = guess ? r.said : {};
    if (st.type === "quiz") r.by.forEach((ids, i) => ids.forEach((id) => (said[id] = st.options[i])));
    const wrong = (guess ? Object.keys(r.said) : [].concat(...r.by)).filter((id) => !right.includes(id));
    const label = st.answerLabel || (guess ? st.answer : st.options[st.answer]);
    const vert = st.answerVideo && st.answerVideo.vertical;
    const img = st.answerImage || st.image;
    let pic;
    const wide = st.answerVideo && !vert;
    if (st.answerVideo) pic = wf(vert ? vidBox(st.answerVideo.poster || img, 420, 746) : vidBox(st.answerVideo.poster || img, 900, 675), 0);
    else if (st.answerDoc) pic = `<div class="adoc">${wf(W.media(img, "фото"), 0, "", 170)}<img class="doc" src="/${e(st.answerDoc)}" alt=""></div>`;
    else pic = wf(W.photo(img, 780, 730, "картинка к ответу"), 1.6);
    const inner = vert ? 1180 : st.answerDoc ? 640 : wide ? 720 : 860;
    /* круги в одну строку: чем больше людей и чем уже колонка, тем они меньше */
    const room = (inner - 205) / Math.max(1, right.length, wrong.length) - 18, size = Math.max(50, Math.min(84, Math.floor(room)));
    const row = (name, ids, words) => `<div class="arow">${pill(name, "l")}<div class="avs" style="--sw:${Math.min(190, Math.floor(room))}px">${ids.map((id) => `<div class="who">${W.ava(v, id, size)}${words && said[id] ? `<div class="said">${e(said[id])}</div>` : ""}</div>`).join("") || '<span class="none">никто</span>'}</div></div>`;
    return frame(v, `${st.answerDoc || wide ? "" : photoStars(L.tone(v))}<div class="duo2 answer ${st.answerDoc ? "docs" : ""}">
      <div class="lft enter" style="--in:${inner}px"><div class="aq" style="font-size:${fitText(st.q, inner, 170, 46, 30)}px">${t(st.q || "")}</div>
        <div class="amid"><div class="alabel">${up(label, upSize(label, inner, 230, 190, 60))}</div>
        ${st.explain ? `<div class="awhy" style="font-size:${fitText(st.explain, inner, 230, 48, 30, 1.2)}px">${t(st.explain)}</div>` : ""}</div>
        <div class="arows">${right.length + wrong.length ? row("Угадали", right) + (wrong.length ? row("Мимо", wrong, true) : "") : '<div class="arow"><span class="none">Никто не ответил</span></div>'}</div></div>
      <div class="rgt enter-2">${pic}</div>
    </div>`);
  }

  /* ---------- вопрос: результаты */
  /* размер шрифта, чтобы большое число влезло в ширину */
  function fitSize(str, width, max) { return Math.min(max, Math.floor(width / (Math.max(1, String(str).length) * 0.8))); }
  function names(v, ids) { return ids.map((id) => e(W.name(v, id))).join(", "); }
  function avas(v, ids, size) { return ids.map((id) => W.ava(v, id, size || 50)).join(""); }

  /* «да или нет» и «выбираем»: снимок остаётся на месте, слева вместо вопроса — результат */
  function revealNew(v, st, r) {
    const tn = L.tone(v), none = '<span class="none">никто</span>', row = (label, ids) => `<div class="arow">${pill(label, "l")}<div class="avs">${avas(v, ids, 84) || none}</div></div>`;
    if (st.type === "choice" && (st.images || []).length) {
      const win = r.win || [];
      return frame(v, `<div class="cq enter"><div style="font-size:${fitText(st.q, 1700, 90, 60, 40)}px">${t(st.q || "")}</div></div>
        ${at(L.star(tn, 0), 40, 300, 92)}${at(L.star(tn, 1), 1790, 640, 84)}
        <div class="cpair res">${st.options.map((o, i) => {
          const ids = r.by[i] || [], top = win.includes(i);
          return `<div class="cside ${top || !r.n ? "" : "lose"} ${i ? "enter-3" : "enter-2"}">${wf(choicePic(st, i) + pill(t(o), "xl"), i ? 1.4 : -1.4, "", top && win.length === 1 ? 200 : 0)}
            <div class="cnum"><b data-count="${ids.length}">0</b><div class="avs">${avas(v, ids, ids.length > 5 ? 54 : ids.length > 4 ? 66 : 84)}</div></div></div>`;
        }).join("")}</div>${!r.n ? `<div class="ctie">${pill("Никто не проголосовал", "xl")}</div>` : win.length > 1 ? `<div class="ctie">${pill("Ничья!", "xxl")}</div>` : ""}`);
    }
    const q = st.q || st.title || "", pic = st.image ? `<div class="rgt">${wf(W.photo(st.image, 760, 730, "картинка к вопросу"), 1.6)}</div>` : "";
    let big, rows;
    if (st.type === "majority") {
      const right = r.right || [], corr = st.exact ? `${r.correct}` : { more: "больше половины", half: "ровно половина", less: "меньше половины" }[r.correct];
      big = `<div class="bigpct"><span data-count="${r.pct}" data-suffix="%">0%</span></div><div class="of">${r.y} из ${r.n}<br>сказали «да»</div>`;
      rows = row("Да", r.yes) + row("Нет", r.no) + (corr ? `<div class="arow">${pill("Прогноз", "l")}<div class="corr">${e(corr)}</div><div class="avs">${avas(v, right, 60) || '<span class="none">никто не угадал</span>'}</div></div>` : "");
    } else {
      const win = r.win || [];
      big = `<div class="up win" style="font-size:${upSize(win.length === 1 ? st.options[win[0]] : "Ничья!", 860, 230, 210, 70)}px">${!r.n ? "" : win.length === 1 ? t(st.options[win[0]]) : "Ничья!"}</div>`;
      rows = st.options.map((o, i) => `<div class="arow">${pill(t(o), "l")}<div class="corr">${(r.by[i] || []).length}</div><div class="avs">${avas(v, r.by[i] || [], 84)}</div></div>`).join("");
    }
    return frame(v, `${pic ? photoStars(tn) : ""}<div class="duo2 ${pic ? "" : "solo"}"><div class="lft enter"><div class="aq" style="font-size:${fitText(q, 860, 150, 50, 32)}px">${t(q)}</div><div class="bigrow">${big}</div><div class="arows">${rows}</div></div>${pic}</div>`);
  }

  function revealScene(v) {
    const st = v.cur, r = v.results || {};
    const head = `<div class="rhead enter"><div class="kicker">${st.type === "choice" ? "Результаты" : e(kicker(v, st)) + (/\?$/.test(kicker(v, st)) ? "" : " ·") + " результаты"}</div><div class="q">${t(st.q || st.title || "")}</div></div>`;
    let body = "";
    if (st.type === "majority" || st.type === "choice") return revealNew(v, st, r);
    const R = {
      quiz() {
        const max = Math.max(1, ...r.by.map((x) => x.length));
        return `<div class="bars stagger">${st.options.map((o, i) => `<div class="bar ${i === r.answer ? "right" : ""}"><div class="fill" data-w="${(100 * r.by[i].length) / max}%"></div><span class="opt" style="background:none;border:0;padding:0"><span class="letter">${"ABCD"[i]}</span></span><span class="lt">${t(o)}</span><span class="avs">${avas(v, r.by[i], 46)}</span><span class="ct">${r.by[i].length}</span></div>`).join("")}</div>
          ${st.explain ? `<div class="explain enter-3">${t(st.explain)}</div>` : ""}`;
      },
      vote() {
        const order = r.order || [];
        if (!order.length) return `<div class="envelopes"><div class="msg">Никто не проголосовал</div></div>`;
        const top3 = order.slice(0, 3);
        const max = top3[0].voters.length;
        const place = [top3[1], top3[0], top3[2]].filter(Boolean);
        const isCouple = st.target === "couple";
        const pod = place.map((o) => {
          const h = (st.award ? 90 : 120) + ((st.award ? 210 : 260) * o.voters.length) / max;
          const top = o.voters.length === max;
          return `<div class="pl ${top ? "top" : ""}">${isCouple ? W.coupleAva(v, o.id, top ? 130 : 100) : W.ava(v, o.id, top ? 160 : 120)}<div class="nm">${e(W.name(v, o.id))}</div><div class="st" style="height:${h}px">${o.voters.length}</div></div>`;
        }).join("");
        const rest = order.slice(3).map((o) => `${e(W.name(v, o.id))} — ${o.voters.length}`).join(" · ");
        return `${st.award ? `<div style="text-align:center"><div class="award-ribbon">🏆 ${e(st.award)}</div></div>` : ""}<div class="podium" style="height:${st.award ? 560 : 640}px">${pod}</div>${rest ? `<div style="text-align:center;font-size:24px;color:var(--cream-2)">${rest}</div>` : ""}`;
      },
      scale() {
        const lo = st.min == null ? 0 : st.min, hi = st.max == null ? 10 : st.max;
        const pos = (x) => (100 * (x - lo)) / (hi - lo || 1) + "%";
        const seenAt = {};
        const pins = r.vals.map((p) => {
          const k = p.v; seenAt[k] = (seenAt[k] || 0) + 1;
          const off = (seenAt[k] - 1) * 86;
          return `<div class="pin" style="left:0" data-left="${pos(p.v)}"><div style="transform:translateY(${-off - 60}px)">${W.ava(v, p.g, 72)}</div><div class="v" style="transform:translateY(${-off - 60}px)">${W.num(p.v)}</div></div>`;
        }).join("");
        return `<div class="scale-track">${pins}${r.avg != null ? `<div class="avgm" style="left:0" data-left="${pos(r.avg)}">в среднем ${W.num(r.avg)}</div>` : ""}</div>
          <div class="scale-labels"><span>${lo} · ${t(st.minLabel || "")}</span><span>${t(st.maxLabel || "")} · ${hi}</span></div>`;
      },
      text() {
        if (r.show === "hidden") return `<div class="envelopes"><div class="env">💌</div><div class="msg">${r.n} ${W.plural(r.n, "записка", "записки", "записок")} — в капсуле времени. Откроем в финале и через год.</div></div>`;
        if (!r.items.length) return `<div class="envelopes"><div class="msg">Пока никто ничего не написал</div></div>`;
        return `<div class="notes stagger">${r.items.slice(0, 9).map((it) => `<div class="note">${t(it.text)}${it.g ? `<div class="who">— ${e(W.name(v, it.g))}</div>` : ""}</div>`).join("")}</div>`;
      },
      month() {
        const max = Math.max(1, ...Object.values(r.by).map((x) => x.length));
        const cols = W.MONTHS_SHORT.map((m, i) => {
          const ids = r.by[String(i + 1)] || [];
          const h = 8 + (420 * ids.length) / max;
          return `<div class="m ${r.answer === i + 1 ? "right" : ""}"><div class="col" style="height:${ids.length ? h : 8}px;animation-delay:${i * 0.04}s">${avas(v, ids, 40)}</div><div class="ml">${m}</div></div>`;
        }).join("");
        const ok = r.right.length ? `Точно угадали: <b>${names(v, r.right)}</b>` : r.closest.length ? `Ближе всех: <b>${names(v, r.closest)}</b>` : "";
        return `<div class="months">${cols}</div><div class="verdict glass" style="margin-top:24px">${r.answer ? `Правильно: <b>${W.MONTHS[r.answer - 1]}</b>. ` : ""}${ok}${st.explain ? `<br>${t(st.explain)}` : ""}</div>`;
      },
      number() {
        const max = Math.max(1, ...r.vals.map((x) => Math.abs(x.v)));
        const list = `<div class="bars stagger">${r.vals.slice(0, 6).map((x) => `<div class="bar ${r.closest.includes(x.g) ? "right" : ""}" style="min-height:70px"><div class="fill" data-w="${(100 * Math.abs(x.v)) / max}%"></div>${W.ava(v, x.g, 48)}<span class="lt">${e(W.name(v, x.g))}</span><span class="ct">${W.num(x.v)}</span></div>`).join("")}</div>`;
        const left = st.sum
          ? `<div class="kicker">вместе</div><div class="numbig foil" style="font-size:${fitSize(W.num(r.total), 660, 190)}px" data-count="${r.total}">0</div><div style="font-size:34px;color:var(--cream-2)">${t(st.unit || "")}</div>`
          : st.answer != null ? `<div class="kicker">правильный ответ</div><div class="numbig foil" style="font-size:${fitSize(W.num(st.answer), 660, 190)}px" data-count="${st.answer}">0</div><div style="font-size:30px;margin-top:10px">Ближе всех: <b>${names(v, r.closest)}</b></div>`
            : `<div class="kicker">в среднем</div><div class="numbig foil" style="font-size:${fitSize(W.num(r.avg || 0), 660, 190)}px" data-count="${r.avg || 0}">0</div>`;
        return `<div class="maj-wrap"><div class="maj-left">${left}</div><div class="maj-right">${list}</div></div>`;
      },
      task() {
        if (!r.finishers.length) return `<div class="envelopes"><div class="msg">Никто не нашёл — телефоны хранят свои тайны</div></div>`;
        return `<div class="leader stagger">${r.finishers.map((f, i) => `<div class="row ${i === 0 ? "first" : ""}"><span class="pos">${i === 0 ? "🏆" : i + 1}</span>${W.ava(v, f.g, 56)}<span class="nm">${e(W.name(v, f.g))}</span><span class="note2">${f.note ? "«" + t(f.note) + "»" : ""}</span><span class="tm">${f.t != null ? W.num(f.t) + " с" : ""}</span></div>`).join("")}</div>`;
      },
      duo() {
        const show = (x) => (x == null ? "—" : st.options && typeof x === "number" ? st.options[x] : x);
        return `<div class="duo stagger">${r.pairs.map((p) => {
          const c = W.couple(v, p.couple), m = c.members;
          return `<div class="pair glass ${p.match ? "match" : ""}"><div class="cn">${e(c.name)}</div>
            <div class="ans">${W.ava(v, m[0], 48)}<span>${t(show(p.a))}</span></div>
            <div class="ans">${W.ava(v, m[1], 48)}<span>${t(show(p.b))}</span></div>
            <div class="res ${p.match ? "foil" : ""}">${p.a == null || p.b == null ? "ждём ответов" : p.match ? "Совпали! ✨" : "Не совпали"}</div></div>`;
        }).join("")}</div>`;
      },
      allocate() {
        const max = Math.max(1, ...r.totals);
        return `<div class="bars stagger">${r.order.map((i, k) => `<div class="bar ${k === 0 ? "right" : ""}" style="min-height:74px"><div class="fill" data-w="${(100 * r.totals[i]) / max}%"></div><span class="ct" style="text-align:left;min-width:50px">${k + 1}</span><span class="lt">${t(st.options[i])}</span><span class="ct">${W.num(r.totals[i])}</span></div>`).join("")}</div>`;
      },
    };
    body = (R[st.type] || (() => ""))();
    return frame(v, `<div class="r-scene">${head}<div class="rbody">${body}</div></div>`, { tone: darkTone(v) });
  }

  /* ---------- итоги коробки: стена снимков с результатами, потом титул каждому */
  const sumEmpty = (v, title, txt) => frame(v, `<div class="pempty">${txt}</div>`, { title });

  function sumWall(v) {
    const cards = (v.summary || {}).cards || [];
    if (!cards.length) return sumEmpty(v, "Наши итоги", "Здесь появятся ответы");
    const cols = cards.length <= 4 ? cards.length : cards.length <= 6 ? 3 : cards.length <= 8 ? 4 : 5;
    const list = cards.map((c, i) => {
      const all = !c.tie && c.y === c.n && c.n > 1;
      const pics = c.pics.map((p, k) => `<div class="pc"${c.focus[k] ? ` style="--focus:${e(c.focus[k])}"` : ""}>${W.media(p, "фото")}</div>`).join("");
      const who = c.who.map((ids) => `<span class="who">${ids.length ? avas(v, ids, 40) : ""}</span>`).join("");
      return `<div class="sw ${all ? "all" : ""}" style="--i:${i};--r:${[-1.1, 0.8, -0.5, 1.2, -0.9, 0.6, 1][i % 7]}deg"><div class="pics">${pics}</div>${all ? bow(96) : ""}<div class="whos">${who}</div>
        <div class="cap"><b>${c.tie ? `${c.y}:${c.y}` : `${c.y}<small>/${c.n}</small>`}</b><span>${t(c.label)}</span></div></div>`;
    }).join("");
    return frame(v, `<div class="sum-wall" style="--cols:${cols};--rows:${Math.ceil(cards.length / cols)}">${list}</div>`, { title: "Наши итоги" });
  }

  /* итоги на баллы: ступеньки званий от меньшего к большему, на каждой — кто до неё дошёл */
  function sumScore(v) {
    const s = v.summary || {}, P = s.people || {}, ids = Object.keys(P), LV = s.levels || [];
    if (!ids.length) return sumEmpty(v, "Наши итоги", "Здесь появятся баллы");
    const best = Math.max(...ids.map((id) => P[id].score));
    const n = LV.length, step = (G.W - 60) / n, w = Math.round(step + 40), tones = ["white", "cream", "green", "red", "cream", "green", "red"].slice(0, n);
    if (n > 1) tones[n - 1] = "red";
    const cols = LV.map((lv, i) => {
      const here = ids.filter((id) => P[id].level === i).sort((a, b) => P[b].score - P[a].score);
      const to = i + 1 < n ? LV[i + 1].from - 1 : s.max, H = 330 + Math.round(G.by) + i * Math.round((260 + G.by * 0.6) / Math.max(1, n - 1));
      const size = here.length <= 1 ? 160 : here.length <= 2 ? 132 : 104;
      return `<div class="lv t-${tones[i]} ${here.length ? "" : "empty"}" style="--i:${i};left:${Math.round(20 - G.bx + i * step)}px;width:${w}px;z-index:${i + 1}"><div class="crowd n${Math.min(here.length, 6)}">${here.map((id) => `<div class="pp ${P[id].score === best && best ? "best" : ""}">${W.ava(v, id, size)}${pill(P[id].score, "l")}<span>${e(W.name(v, id))}</span></div>`).join("")}</div>
        <div class="stair" style="height:${H}px">${window.Card.folder(w, H + 20, i ? 34 : -1, 190, 50, L.C[tones[i]])}<div class="cw-tab" style="left:${i ? 34 : 0}px;top:12px;width:190px;font-size:33px">${lv.from || 0}–${to}</div>
        <div class="lt" style="font-size:${fitText(lv.title, w - 90, 200, 60, 34)}px">${t(lv.title)}</div></div></div>`;
    }).join("");
    return `<div class="fr stairs"><div class="fr-title">${up("Наши итоги", 108, "mid")}</div>${titleDeco()}${cols}</div>`;
  }

  function sumPeople(v) {
    const P = (v.summary || {}).people || {}, ids = Object.keys(P);
    if (!ids.length) return sumEmpty(v, "Кто есть кто", "Здесь появятся ответы");
    const list = ids.map((id, i) => `<div class="sp" style="--i:${i};--r:${[-1.2, 0.8, 1.3, 1, -0.9, -1.3][i % 6]}deg">${bow(110)}${W.ava(v, id, 168)}<div class="tx">${pill(e(W.name(v, id)), "l")}
      <div class="tt">${up(P[id].title || "", upSize(P[id].title || "", 296, 130, 54, 30))}</div><div class="why">${t(P[id].why || "")}</div></div></div>`).join("");
    return frame(v, `<div class="sum-people">${list}</div>`, { title: "Кто есть кто" });
  }

  /* ---------- персональная карточка */
  function personalScene(v) {
    const st = v.cur, g = v.guestFull || {}, w = g.wrapped || {};
    const facts = (w.facts || []).slice(0, 3).map((f) => `<div class="fact"><div class="n foil">${t(f.num)}</div><div class="l">${t(f.label)}</div></div>`).join("");
    return frame(v, `<div class="pw-scene">
      <div class="photo enter">${W.media(w.image, "фото " + (g.name || ""))}</div>
      <div class="info stagger">
        <div class="who">${W.ava(v, st.guest, 110)}<div><div class="kicker">Your 2026 Wrapped</div><h2 class="foil">${e(g.name || "")}</h2></div></div>
        <div class="card glass"><div class="k">Архетип года</div><div class="v">${t(w.archetype || "[архетип]")}</div>${w.archetypeText ? `<div class="d">${t(w.archetypeText)}</div>` : ""}</div>
        <div class="row2"><div class="card glass"><div class="k">Сериал года</div><div class="v">«${t(w.series || "[сериал]")}»</div></div><div class="card glass"><div class="k">Жанр года</div><div class="v">${t(w.genre || "[жанр]")}</div></div></div>
        ${facts ? `<div class="facts">${facts}</div>` : ""}
      </div></div>`, { tone: darkTone(v) });
  }

  function awardsScene(v) {
    const st = v.cur, g = v.guestFull || {}, a = g.awards || {};
    const nom = (x, label) => x ? `<div class="nom"><div class="t">${label}</div><div class="n">${t(x.title || "")}</div><div class="x">${t(x.text || "")}</div></div>` : "";
    return frame(v, `<div class="aw-scene"><div class="diploma enter">
      <div class="seal">${e(g.monogram || "")}</div>
      <div class="k">2026 AWARDS</div>
      ${W.ava(v, st.guest, 130)}
      <h2>${e(g.name || "")}</h2>
      <div class="noms">${nom(a.funny, "Смешная номинация")}${nom(a.sincere, "Искренняя номинация")}</div>
    </div></div>`, { tone: darkTone(v) });
  }

  function slideScene(v) {
    const st = v.cur;
    const bul = (st.bullets || []).length ? `<ul class="stagger">${st.bullets.map((b) => `<li>${t(b)}</li>`).join("")}</ul>` : "";
    return frame(v, `<div class="sl-scene"><div class="slcard paper enter"><div class="l">${st.title ? `<h2>${t(st.title)}</h2>` : ""}${st.text ? `<div class="tx">${t(st.text)}</div>` : ""}${bul}</div>${st.image ? `<div class="r">${W.media(st.image, "картинка")}</div>` : ""}</div></div>`, { tone: darkTone(v) });
  }

  /* ---------- полночь */
  function midnightTarget() {
    if (S.testMidnight) return S.testMidnight;
    const d = new Date();
    const n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0);
    if (d.getHours() === 0 && d.getMinutes() < 60) return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0).getTime();
    return n.getTime();
  }

  function midnightHTML(st) {
    return `<div class="midnight t-red bleed">${at("ribbonw.png", 90, 110, 210, -8)}${at("ribbonw.png", 1620, 110, 210, 8)}${[[380, 170, 120], [1420, 190, 104], [110, 700, 92], [1716, 720, 116], [330, 950, 70], [1530, 950, 84]].map(([x, y, w], i) => at(`starw${(i % 3) + 1}.png`, x, y, w)).join("")}
      <div class="mbox">${up((st && st.title) || "До Нового года", 104, "mid")}<div class="clock" data-mid="clock">--:--:--</div><div class="wish">${t((st && st.text) || "Бокалы, желание — и на улицу!")}</div></div></div>`;
  }
  function midnightStepScene(v) { return midnightHTML(v.cur); }

  function startMidnight() {
    clearInterval(S.midTimer);
    S.happyShown = false;
    const tick = () => {
      const clock = document.querySelector("[data-mid=clock]");
      if (!clock) return clearInterval(S.midTimer);
      const left = (midnightTarget() - Date.now()) / 1000;
      if (left <= 0) {
        if (!S.happyShown) {
          S.happyShown = true;
          clock.parentNode.innerHTML = `${bow(260, "position:static;margin-bottom:-20px")}<div class="up mid happy">С Новым<br>2027 годом!</div><div class="wish">Загадывайте желание ✨ и все на улицу!</div>`;
          fx.start(40);
          W.SFX.bells();
        }
        return;
      }
      const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = Math.floor(left % 60);
      if (left <= 10) { clock.classList.add("final"); clock.textContent = Math.ceil(left); }
      else { clock.classList.remove("final"); clock.textContent = (h ? h + ":" : "") + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0"); }
    };
    tick();
    S.midTimer = setInterval(tick, 200);
  }

  /* ---------- финальный Wrapped */
  function finScene(v) {
    const st = v.cur, w = v.wrapped || {}, F = v.finale || {}, ai = v.aiResult || null;
    const segs = `<div class="segs">${Array.from({ length: v.total }, (_, i) => `<i class="${i === v.step ? "on" : i < v.step ? "done" : ""}"></i>`).join("")}</div>`;
    const aiNote = v.ai && v.ai.status === "pending" ? "✨ Claude дописывает тексты…" : v.ai && v.ai.status === "error" ? "тексты-заготовки · " + e(v.ai.error || "") : "";
    const P = w.people || {}, C = w.company || {};
    let inner = "";
    const g = (id) => W.guest(v, id);
    const kinds = {
      intro() {
        return `<div class="fwrap fin-intro"><div class="fk enter">2026 · the year we lived</div><div class="fh foil enter-2">${t(F.title)}</div><div class="fs enter-3">${t(F.tagline)}</div>
          <div class="orbit enter-3">${(w.order || []).map((id) => W.ava(v, id, 120)).join("")}</div></div>`;
      },
      numbers() {
        const items = [];
        items.push([w.order.length, W.plural(w.order.length, "человек", "человека", "человек") + " · " + v.couples.length + " " + W.plural(v.couples.length, "пара", "пары", "пар")]);
        items.push([C.answers, W.plural(C.answers, "ответ", "ответа", "ответов") + " за вечер"]);
        items.push([C.boxes, W.plural(C.boxes, "коробка открыта", "коробки открыто", "коробок открыто")]);
        if (C.words) items.push([C.words, W.plural(C.words, "слово", "слова", "слов") + " написали за вечер"]);
        (C.numbers || []).forEach((n) => items.push([n.total, t(n.stat || n.unit || ""), true]));
        if (C.quiz && C.quiz[1]) items.push([Math.round((100 * C.quiz[0]) / C.quiz[1]), "верных ответов в викторинах", false, "%"]);
        if (C.maj && C.maj[1]) items.push([Math.round((100 * C.maj[0]) / C.maj[1]), "прогнозов большинства сбылось", false, "%"]);
        if (C.tasks && C.tasks[0]) items.push([C.tasks[0], "находок в телефонах"]);
        if (C.year != null) items.push([C.year, "из 10 — оценка года"]);
        if (C.photos) items.push([C.photos, W.plural(C.photos, "фото", "фото", "фото") + " прислали на экран"]);
        return `<div class="fwrap"><div class="fk enter">Our year in numbers</div><div class="fh foil enter-2">Вечер в цифрах</div>
          <div class="statgrid stagger">${items.slice(0, 8).map(([n, l, wide, suf]) => `<div class="st ${wide ? "wide" : ""}"><div class="n foil" data-count="${n || 0}" data-suffix="${suf || ""}">0</div><div class="l">${l}</div></div>`).join("")}</div></div>`;
      },
      majority() {
        const list = (w.majority || []).slice(0, 5);
        return `<div class="fwrap"><div class="fk enter">Six adults. Still kids at heart.</div><div class="fh foil enter-2" style="font-size:84px">Что у нас общего</div>
          <div class="majlist stagger">${list.map((m) => `<div class="mi"><div class="fill" data-w="${m.pct}%"></div><div class="p foil" data-count="${m.pct}" data-suffix="%">0%</div><div class="s">${m.y} из ${m.n} ${t(m.stat)}</div></div>`).join("")}</div></div>`;
      },
      decided() {
        const vs = (C.votes || []).slice(0, 6);
        const vals = C.values ? C.values.ranking.slice(0, 3) : [];
        return `<div class="fwrap"><div class="fk enter">The people have spoken</div><div class="fh foil enter-2" style="font-size:84px">Компания решила</div>
          <div class="decided stagger">${vs.map((it) => `<div class="di">${it.top.slice(0, 2).map((id) => W.ava(v, id, 76)).join("")}<div class="s"><b>${e(it.top.map((id) => W.name(v, id)).join(" и "))}</b>${t(it.award || W.gform(it.stat, W.gOf(v, it.top)))}</div></div>`).join("")}</div>
          ${vals.length ? `<div class="fk" style="margin-top:26px">${t(C.values.stat || "главные ценности 2027")}</div><div class="values stagger">${vals.map((x, i) => `<div class="vi"><b>${i + 1}</b>${t(x.text)}</div>`).join("")}</div>` : ""}</div>`;
      },
      archetype() {
        const a = (F.archetypes || {})[w.archetype] || {};
        const txt = ai && ai.company ? ai.company.text : a.text;
        return `<div class="fwrap arch"><div class="fk enter">Архетип компании 2026</div><div class="fh foil enter-2">${t(a.title || "")}</div><div class="txt enter-3">${t(txt || "")}</div>
          ${ai && ai.company && ai.company.title ? `<div class="chip enter-3" style="margin-top:30px;font-size:26px">${t(ai.company.title)}</div>` : ""}</div>`;
      },
      couple() {
        const c = W.couple(v, st.couple) || {}, cw = (w.couples || {})[st.couple] || {}, ca = ai && ai.couples ? ai.couples[st.couple] : null;
        const chips = [];
        if (cw.pct != null) chips.push(`<div class="c"><b>${cw.pct}%</b>${cw.duo && cw.duo[1] ? "совпадений в вопросах для пар" : "одинаковых ответов про детство и жизнь"}</div>`);
        if (cw.for_each_other) chips.push(`<div class="c"><b>${cw.for_each_other}</b>${W.plural(cw.for_each_other, "раз голосовали", "раза голосовали", "раз голосовали")} друг за друга</div>`);
        const hl = (cw.duo_items || []).slice(0, 2).map((d) => `<div class="d">${t(d.q)} — <b>${t(String(d.a))}</b> / <b>${t(String(d.b))}</b> ${d.match ? "✨" : ""}</div>`).join("");
        const pred = ca ? ca.prediction : cw.preds && cw.preds.length ? cw.preds[0].stat : "";
        return `<div class="fwrap"><div class="fcard">
          <div class="lcol enter">${W.coupleAva(v, st.couple, 220)}<div class="name foil">${e(c.name || "")}</div><div class="together">вместе ${e(c.together || "")}</div></div>
          <div class="rcol stagger"><span class="badge">💞 Duo Wrapped${cw.pct != null ? " · " + cw.pct + "% синхронности" : ""}</span><div class="ttl">${t(ca ? ca.title : cw.title || "")}</div><div class="txt">${t(ca ? ca.text : cw.text || "")}</div>
            ${chips.length ? `<div class="chips2">${chips.join("")}</div>` : ""}${hl ? `<div class="duo-hl">${hl}</div>` : ""}
            ${pred ? `<div class="pred"><b>Coming soon: 2027</b>${t(pred)}</div>` : ""}</div></div></div>`;
      },
      person() {
        const id = st.guest, p = P[id] || {}, gg = g(id), pa = ai && ai.people ? ai.people[id] : null;
        const gwr = (v.guestsWrapped || {})[id] || {}, rc = p.recap || {};
        const chips = [];
        chips.push(`<div class="c"><b>${p.answers || 0}</b>${W.plural(p.answers || 0, "ответ", "ответа", "ответов")}</div>`);
        if (p.quiz_pct != null) chips.push(`<div class="c"><b>${p.quiz_pct}%</b>верных в викторинах</div>`);
        if (p.maj_pct != null) chips.push(`<div class="c"><b>${p.maj_pct}%</b>прогнозов большинства</div>`);
        if (p.first) chips.push(`<div class="c"><b>${p.first}</b>${W.plural(p.first, "раз", "раза", "раз")} ${gg.g === "f" ? "нашла" : "нашёл"} первой${gg.g === "f" ? "" : "м"}</div>`.replace("первойм", "первым"));
        if (p.minority) chips.push(`<div class="c"><b>${p.minority}</b>${W.plural(p.minority, "раз", "раза", "раз")} в меньшинстве</div>`);
        if (rc.year != null) chips.push(`<div class="c"><b>${rc.year}/10</b>год</div>`);
        if (p.words) chips.push(`<div class="c"><b>${p.words}</b>${W.plural(p.words, "слово", "слова", "слов")} написано</div>`);
        const won = (p.won || []).slice().sort((x, y) => (y.award ? 1 : 0) - (x.award ? 1 : 0)).slice(0, 2).map((x) => t(x.award || W.gform(x.stat, gg.g))).join(" · ");
        const pred = pa ? pa.prediction : p.pred && p.pred.length ? "Компания считает: " + W.gform(p.pred[0].stat, gg.g) : "";
        const arch = gwr.archetype && !/^\[/.test(gwr.archetype) ? gwr.archetype : "";
        return `<div class="fwrap"><div class="fcard">
          <div class="lcol enter">${rc.photo ? `<div class="yearpic"><img src="/${e(rc.photo)}" alt="" onerror="this.parentNode.remove()">${W.ava(v, id, 110)}</div>` : W.ava(v, id, 260)}<div class="name foil">${e(gg.name)}</div>${rc.words ? `<div class="together">${rc.words.map((x) => t(x)).join(" · ")}</div>` : ""}${arch ? `<div class="together">${t(arch)}</div>` : ""}</div>
          <div class="rcol stagger"><span class="badge">🏆 ${t(p.title || "")}</span>
            <div class="ttl">${t(pa ? pa.title : personHeadline(p, gg))}</div>
            <div class="txt">${t(pa ? pa.text : personText(p, gg))}</div>
            <div class="chips2">${chips.join("")}</div>
            ${won ? `<div class="pred" style="background:rgba(0,0,0,.25)"><b>Компания решила</b>${won}</div>` : ""}
            ${pred ? `<div class="pred"><b>Coming soon: 2027</b>${t(pred)}</div>` : ""}</div></div></div>`;
      },
      predictions() {
        const items = (C.preds || []).map((x) => `<div class="pi">${x.top.slice(0, 2).map((id) => W.ava(v, id, 70)).join("")}<div class="s"><b>${e(x.top.map((id) => W.name(v, id)).join(" и "))}</b> — ${t(W.gform(x.stat, W.gOf(v, x.top)))}</div><div class="v">${x.count} из ${x.n}</div></div>`);
        (C.couple_preds || []).forEach((x) => items.push(`<div class="pi">${W.coupleAva(v, x.top[0], 60)}<div class="s"><b>${e(x.top.map((id) => W.name(v, id)).join(" и "))}</b> — ${t(x.stat)}</div><div class="v">${x.count} из ${x.n}</div></div>`));
        const aip = ai && ai.company && ai.company.predictions ? ai.company.predictions.slice(0, 4).map((p) => `<div class="pi"><div style="font-size:44px">🔮</div><div class="s">${t(p)}</div></div>`) : [];
        return `<div class="fwrap"><div class="fk enter">Coming soon: 2027</div><div class="fh foil enter-2" style="font-size:84px">Прогнозы компании</div>
          <div class="preds stagger">${items.concat(aip).slice(0, 10).join("")}</div></div>`;
      },
      pred_texts() {
        const xs = (C.pred_texts || []).slice(0, 6);
        return `<div class="fwrap"><div class="fk enter">Из капсулы времени</div><div class="fh foil enter-2" style="font-size:84px">Что мы предсказали</div>
          <div class="notes stagger">${xs.map((x) => `<div class="note">${t(x)}</div>`).join("")}</div></div>`;
      },
      outro() {
        return `<div class="fwrap outro"><div class="fk enter">2026 WRAPPED</div><div class="fh foil enter-2">Спасибо за этот год</div><div class="txt enter-3">${t(F.outro)}</div>
          <div class="orbit enter-3">${(w.order || []).map((id) => W.ava(v, id, 100)).join("")}</div></div>`;
      },
    };
    inner = (kinds[st.kind] || (() => ""))();
    return `<div class="fin-scene">${segs}${inner}${aiNote ? `<div class="ai-note">${aiNote}</div>` : ""}</div>`;
  }

  function personHeadline(p, g) {
    const aw = (p.won || []).find((x) => x.award);
    if (aw) return aw.award;
    if (p.won && p.won.length) return "По мнению компании, " + W.gform(p.won[0].stat, g.g);
    if (p.quiz_pct != null && p.quiz_pct >= 70) return "Знает год лучше, чем он сам";
    if (p.minority >= 3) return "Всегда своё мнение";
    if (p.first) return "Телефон — открытая книга";
    return "Год, который стоило прожить";
  }

  function personText(p, g) {
    const f = g.g === "f";
    const parts = [];
    parts.push(`${p.answers || 0} ${W.plural(p.answers || 0, "ответ", "ответа", "ответов")} за вечер — ${f ? "она" : "он"} точно ${f ? "была" : "был"} здесь всем сердцем.`);
    if (p.quiz_pct != null) parts.push(p.quiz_pct >= 60 ? `В викторинах — ${p.quiz_pct}% верных: фирма «Модум» гордится.` : `В викторинах — ${p.quiz_pct}% верных, зато с какой уверенностью!`);
    if (p.minority >= 2) parts.push(`${p.minority} ${W.plural(p.minority, "раз", "раза", "раз")} ${f ? "оказывалась" : "оказывался"} в меньшинстве — с таким человеком не соскучишься.`);
    else if (p.maj_pct != null && p.maj_pct >= 60) parts.push(`Угадывает компанию в ${p.maj_pct}% случаев — почти телепатия.`);
    if (p.top_value) parts.push(`Главная ценность на 2027 — «${p.top_value}».`);
    return parts.slice(0, 3).join(" ");
  }

  /* ---------- оверлеи */
  function overlay(v, prev) {
    const o = v.overlay;
    const prevO = prev ? prev.overlay : null;
    if (S.help) {
      overlayEl.innerHTML = helpHTML();
      return;
    }
    if (o === prevO && overlayEl.dataset.o === String(o)) return;
    overlayEl.dataset.o = String(o);
    if (o === "qr") {
      const ips = (v.join.ips || []).slice(1);
      overlayEl.innerHTML = `<div class="qr-over bleed">${at("ribbon.png", 24, -6, 118, -8)}${at("ribbon.png", 1786, -8, 118, 8)}${at("star1.png", 84, 330, 110)}${at("star2.png", 860, 880, 90)}${at("star4.png", 1560, 110, 96)}${at("star5.png", 110, 860, 74)}
        <div class="h-qr">${`<div class="qr" data-qr="${e(v.join.url)}"></div>`}${bow(210)}</div>
        <div class="txt">${up("Подключайтесь!", upSize("Подключайтесь!", 830, 170, 150, 60))}<p>Наведите камеру телефона на код и выберите своё имя</p>${pill(e(v.join.url), "xl")}<small>Телефон должен быть в том же Wi‑Fi, что и компьютер${ips.length ? `. Другие адреса: ${e(ips.join(", "))}` : ""}</small></div>${L.img("tree.png", "qtree")}</div>`;
      overlayEl.querySelectorAll("[data-qr]").forEach((el) => qrInto(el, el.dataset.qr));
    } else if (o === "midnight") {
      overlayEl.innerHTML = midnightHTML(null);
      startMidnight();
    } else {
      overlayEl.innerHTML = "";
    }
  }

  /* щелчок по QR-коду во весь экран убирает его */
  overlayEl.addEventListener("click", (ev) => { if (ev.target.closest(".qr-over") && S.v && S.v.overlay === "qr") control({ action: "overlay", overlay: "qr" }); });

  function helpHTML() {
    const fin = S.v && S.v.boxes && S.v.boxes.some((b) => b.id === "wrapped");
    const keys = [["→", "пробел", "дальше / открыть ответы"], ["←", "назад"], ["Esc", "к ёлке"], ["стрелки", "Enter", "выбрать раунд"], ["1", "2", "3", "номер раунда, потом Enter"], ["Shift+Enter", "распаковать раньше времени"], ["пробел", "включить видео / пауза"],
      ["F", "во весь экран"], ["J", "QR-код для телефонов"], ["C", "полночь: репетиция / показать снова / убрать"], ["M", "песня после полуночи: стоп / играть"], ["R", "стереть ответы на вопрос"], ["U", "снять «сыграли» с раунда"], ["S", "звук"], ["N", "снег"], ["Shift+N", "начать игру с нуля"], ["H", "эта подсказка"]]
      .concat(fin ? [["W", "финальный Wrapped"], ["A", "переписать тексты финала"]] : []);
    return `<div class="help-over bleed">${up("Управление", 90, "mid")}<div class="cols">${keys.map((k) => `<div>${k.slice(0, -1).map((x) => `<kbd>${x}</kbd>`).join("")} ${k[k.length - 1]}</div>`).join("")}</div></div>`;
  }

  function bar() {
    const v = S.v;
    if (!v) return;
    const bm = v.boxMeta;
    const where = !v.box ? "" : `${e(W.boxLabel(bm))} · ${e(bm ? bm.title : "")} · ${v.step}/${Math.max(0, v.total - 1)}`;
    const hint = !v.box ? "стрелки + Enter — открыть раунд · Shift+Enter — раньше времени · J — QR · H — все клавиши"
      : (v.cur && v.phase === "ask" ? "→ открыть ответы" : "→ дальше") + (V.el ? " · пробел — видео" : "") + " · ← назад · Esc — к ёлке";
    barEl.innerHTML = `<span><span class="dot ${S.online ? "" : "off"}"></span> ${where}</span><span class="grow">${hint}</span>
      <span>${W.sound.on ? "🔔" : "🔕"} ${snow.on ? "❄️" : ""}</span>
      <button data-a="prev">◀</button><button data-a="home">⌂</button><button data-a="next">▶</button>`;
    barEl.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => control({ action: b.dataset.a })));
  }

  function toast(msg, ms) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), ms || 2500);
  }

  async function control(body) {
    try { await W.post("/api/control", body); } catch (err) { toast(err.message); }
  }

  /* строка управления появляется, когда двигают мышь */
  let mouseT = 0;
  document.addEventListener("mousemove", (ev) => {
    if (!ev.movementX && !ev.movementY) return;
    stage.classList.add("mouse");
    clearTimeout(mouseT);
    mouseT = setTimeout(() => stage.classList.remove("mouse"), 2500);
  });

  /* ---------- клавиатура */
  document.addEventListener("keydown", (ev) => {
    const v = S.v;
    if (!v || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const k = ev.key;
    if (/^[cCсС]$/.test(k)) return ev.shiftKey ? show.rehearse() : show.toggle();
    if (show.on && !/^[fFаАsSыЫ]$/.test(k)) { ev.preventDefault(); show.key(k); return; }
    if (S.help && k !== "h" && k !== "H" && k !== "?") { S.help = false; overlayEl.dataset.o = ""; overlay(v, null); }
    if (k === "f" || k === "F" || k === "а" || k === "А") {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else document.exitFullscreen();
      return;
    }
    if (k === "h" || k === "H" || k === "?" || k === "р" || k === "Р") { S.help = !S.help; overlayEl.dataset.o = ""; overlay(v, null); return; }
    if (k === "j" || k === "J" || k === "о") return control({ action: "overlay", overlay: "qr" });
    if (k === "s" || k === "S" || k === "ы") { W.sound.on = !W.sound.on; bar(); toast(W.sound.on ? "Звук включён 🔔" : "Звук выключен"); return; }
    if (ev.shiftKey && /^[nNтТ]$/.test(k)) {
      if (confirm("Начать игру с нуля? Все ответы будут удалены.") && confirm("Точно? Это нельзя отменить.")) control({ action: "reset_all" });
      return;
    }
    if (k === "n" || k === "т") { snow.set(!snow.on); bar(); return; }
    const zoom = viewEl.querySelector(".pzoom");
    if (zoom && /^(Escape|Arrow|Enter| )/.test(k)) { ev.preventDefault(); return zoom.remove(); }
    if (k === "Escape") {
      if (v.overlay) return control({ action: "overlay", overlay: v.overlay });
      return control({ action: "home" });
    }
    if (!v.box) return treeKeys(ev, v);
    if (V.el && (k === " " || k === "v" || k === "V" || k === "м" || k === "М")) { ev.preventDefault(); return vidToggle(); }
    if (k === "ArrowRight" || k === " " || k === "PageDown" || k === "Enter") { ev.preventDefault(); return control({ action: "next" }); }
    if (k === "ArrowLeft" || k === "PageUp" || k === "Backspace") { ev.preventDefault(); return control({ action: "prev" }); }
    if (k === "Home") return control({ action: "home" });
    if ((k === "r" || k === "R" || k === "к") && v.cur && v.phase) { if (confirm("Сбросить ответы на этот вопрос?")) control({ action: "reset_q" }); return; }
    if ((k === "a" || k === "A" || k === "ф") && v.box === "wrapped") { toast("Прошу Claude переписать тексты…"); return control({ action: "regen_ai" }); }
  });

  function treeKeys(ev, v) {
    const k = ev.key, n = v.boxes.length;
    if (/^[0-9]$/.test(k)) {
      S.typed = (S.typed + k).slice(-2);
      clearTimeout(S.typedTimer);
      S.typedTimer = setTimeout(() => (S.typed = ""), 1500);
      const i = v.boxes.findIndex((b) => String(b.num).replace(/^0+/, "") === S.typed.replace(/^0+/, ""));
      if (i >= 0) { S.sel = i; markSel(); }
      toast("Раунд " + S.typed);
      return;
    }
    if (k === "ArrowRight") S.sel = (S.sel + 1) % n;
    else if (k === "ArrowLeft") S.sel = (S.sel - 1 + n) % n;
    else if (k === "Enter" || k === " ") { ev.preventDefault(); return ev.shiftKey ? unwrap(v.boxes[S.sel].id) : pick(v.boxes[S.sel].id); }
    else if ((k === "w" || k === "W" || k === "ц") && v.boxes.some((b) => b.id === "wrapped")) return control({ action: "open", box: "wrapped" });
    else if (k === "u" || k === "U" || k === "г") return control({ action: "unopen", box: v.boxes[S.sel].id });
    else return;
    ev.preventDefault();
    markSel();
  }
})();
