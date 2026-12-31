/* Телефон гостя: вход по имени, ответы, «Мой Wrapped» */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const e = W.esc, t = W.t, L = window.Look;
  const app = $("#app"), viewEl = $("#view"), topEl = $("#top");
  const params = new URLSearchParams(location.search);
  if (params.get("as")) localStorage.setItem("nyw_key", params.get("as"));
  const S = { v: null, key: localStorage.getItem("nyw_key") || null, sk: "", draft: {}, edit: {}, timerInt: null, midInt: null, lastQ: null, rejoining: false, sending: false };
  W.sound.on = false;

  W.snow($("#snow"), { density: 0.00008 });

  const poller = W.poll("phone", () => S.key, onView, (ok) => $("#offline").classList.toggle("show", !ok));

  /* ---------- помощники */
  const me = () => (S.v ? W.guest(S.v, S.v.me) : {});
  const fem = () => me().g === "f";
  const gx = (m, f) => (fem() ? f : m);
  const qid = () => (S.v && S.v.cur && S.v.cur.id) || null;
  const vibrate = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (err) { /* нет вибрации */ } };
  const myCouple = () => (S.v.couples || []).find((c) => (c.members || []).includes(S.v.me));
  const leads = (id) => (S.v.out || []).includes(id); // ведёт этот раунд и не отвечает
  const nPlayers = () => Math.max(S.v.players.filter((id) => !leads(id)).length, 1);

  function toast(msg, ms) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), ms || 2400);
  }

  /* ---------- данные */
  function onView(v) {
    const prev = S.v;
    S.v = v;
    if (S.key && !v.guests.some((g) => g.id === S.key)) { S.key = null; localStorage.removeItem("nyw_key"); }
    if (S.key && !v.me) v.me = S.key; /* ответ пришёл на запрос, отправленный до входа */
    if (S.key && v.me && !v.players.includes(S.key) && !S.rejoining) {
      S.rejoining = true;
      W.post("/api/join", { guest: S.key }).catch(() => {}).finally(() => (S.rejoining = false));
    }
    const q = v.cur && v.cur.id && v.phase === "ask" ? v.cur.id : null;
    if (q && q !== S.lastQ) vibrate(40);
    S.lastQ = q;
    const key = sceneKey(v);
    if (key !== S.sk) { S.sk = key; render(v, prev); }
    else live(v);
  }

  function sceneKey(v) {
    if (!S.key || !v.me) return "join";
    if (onGift(v)) return "gift|" + v.fortune;
    if (onCard(v)) return "card|" + v.box; /* на экране листают карточки гостей, а в телефоне стоит своя */
    const parts = [v.box || "tree", v.step, v.phase, v.overlay || "", JSON.stringify(v.mine == null ? null : v.mine), S.edit[qid()] ? 1 : 0];
    if (v.box === "wrapped" && v.myWrapped) parts.push(v.myWrapped.ai ? "ai" : "", v.myWrapped.stats ? v.myWrapped.stats.answers : "");
    return parts.join("|");
  }

  addEventListener("resize", () => { if (S.v && onGift(S.v)) giftCard(S.v); else if (S.v && onCard(S.v)) window.Card.place(viewEl); });
  /* предсказание на 2027: появляется, когда карточку открыли на телевизоре, и остаётся на главном экране */
  const onGift = (v) => !!(S.key && v.me && v.fortune && (v.gift.on || !v.box));
  function giftCard(v) {
    const w = app.clientWidth, h = app.clientHeight, k = Math.min(w / 390, h / 640);
    viewEl.innerHTML = window.Midnight.phone(me(), v.fortune, h / k);
    const el = viewEl.firstElementChild;
    el.style.transform = `translateX(${(w - 390 * k) / 2}px) scale(${k})`;
    window.Midnight.fit(el, 14);
  }
  const onCard = (v) => !!(S.key && v.me && v.myCard && v.overlay !== "midnight");
  function rerender() { S.sk = ""; onView(S.v); }

  /* ---------- шапка */
  function top(v) {
    if (!S.key || !v.me) { topEl.innerHTML = L.img("ribbon.png", "tr l") + L.img("star1.png", "ts1 l") + L.img("star4.png", "ts2") + L.img("star2.png", "ts1") + L.img("ribbon.png", "tr"); return; }
    topEl.innerHTML = `<button class="who pill" data-act="switch">${W.ava(v, v.me, 30)}<span>${e(me().name)}</span></button>${L.img("star1.png", "ts1")}${L.img("star4.png", "ts2")}${L.img("ribbon.png", "tr")}`;
  }

  /* экран раунда — папка его цвета с язычком, как на телевизоре и на карточке */
  const ruler = document.createElement("canvas").getContext("2d");
  function folder(v, html) {
    const tabs = L.tabs(v), W0 = Math.min(document.documentElement.clientWidth, 520), many = tabs.length > 1, fs = many ? Math.min(13, W0 / 30) : 15, H = 34, k = many ? 11 : 20;
    ruler.font = `400 ${fs}px Georgia, "Noto Serif", serif`;
    const wide = tabs.map((q) => ruler.measureText(q.t.toUpperCase()).width * 0.94), gap = many ? Math.max(6, (W0 - 8 - wide.reduce((x, y) => x + y, 0) - 2 * k * tabs.length) / tabs.length) : 34;
    let x = 0;
    const list = tabs.map((q, i) => { const w = wide[i] + gap, z = { q, x, w }; x += w + 2 * k; return z; });
    const path = ({ q, x, w }) => `<path d="${x ? `M${x - 2} ${H}C${x + k * 0.7} ${H} ${x + k * 0.5} 0 ${x + k + 6} 0` : `M0 ${H}V14Q0 0 14 0`}H${x + w + k - 6}C${x + w + k * 1.5} 0 ${x + w + k * 1.3} ${H} ${x + w + 2 * k + 2} ${H}Z" fill="${L.C[q.tone]}"/>`;
    const tn = L.tone(v);
    return `<div class="pf t-${tn}" style="--fold:${L.C[tn]}"><div class="pf-tabs" style="height:${H}px;font-size:${fs}px"><svg width="${W0}" height="${H}">${list.filter((z) => !z.q.on).map(path).join("")}${list.filter((z) => z.q.on).map(path).join("")}</svg>${list.map((z) => `<span class="t-${z.q.tone}" style="left:${z.x + (z.x ? k : k * 0.5)}px;width:${z.w}px">${e(z.q.t)}</span>`).join("")}</div><div class="pf-body">${html}</div></div>`;
  }
  const pill = (x, cls) => `<span class="pill ${cls || ""}">${x}</span>`;
  const bow = (w) => L.img("bow.svg", "bow", `width:${w}px`);
  const up = (x, cls) => `<div class="up ${cls || ""}">${x}</div>`;

  /* ---------- главный рендер */
  function render(v) {
    if ((v.boxMeta || {}).cards) window.Card.preload();
    clearInterval(S.timerInt);
    clearInterval(S.midInt);
    const bm = v.boxMeta;
    const midnight = v.overlay === "midnight" || (v.cur && v.cur.type === "midnight");
    app.className = "scene" + (onGift(v) ? " gift" : onCard(v) ? " cards" : S.key && v.me && midnight ? " mid t-red" : S.key && v.me && v.box ? " inbox" : "");
    top(v);
    let html;
    const st = v.cur;
    if (!S.key || !v.me) html = joinScreen(v);
    else if (onGift(v)) html = "";
    else if (v.overlay === "midnight" || (st && st.type === "midnight")) html = midnightScreen(st);
    else if (!v.box) html = treeWait(v);
    else if (!st) html = waitScreen("📺", "Смотрите на экран", "");
    else if (st.type === "intro") html = introWait(v);
    else if (onCard(v)) html = "";
    else if (st.type === "summary") html = st.part === "card" ? waitScreen("🎄", "Итоги года", "Смотрите на экран 📺") : mySummary(v, st);
    else if (st.type === "slide") html = waitScreen("📺", "Смотрите на экран", st.title ? t(st.title) : "");
    else if (st.type === "personal" || st.type === "awards") html = aboutScreen(v, st);
    else if (st.type === "fin") html = myWrapped(v, st);
    else if (leads(v.me)) html = leadScreen(v, st);
    else if (v.phase === "reveal") html = revealScreen(v, st);
    else if (v.mine != null && !S.edit[st.id]) html = doneCard(v, st);
    else html = askScreen(v, st);
    viewEl.innerHTML = app.classList.contains("inbox") ? folder(v, html) : html;
    viewEl.scrollTop = 0;
    if (onGift(v)) { giftCard(v); vibrate([60, 60, 120, 60, 200]); toast("Можно скринить 📸", 2600); return; }
    if (onCard(v)) {
      window.Card.mount(viewEl, v.myCard, "ph");
      window.Card.place(viewEl);
      vibrate([60, 60, 120]);
      toast("Можно скринить 📸", 2600);
    }
    after(v);
  }

  function after(v) {
    const st = v.cur;
    if (S.key && v.me) preload(v);
    if (S.key && v.me && (v.overlay === "midnight" || (st && st.type === "midnight"))) startMidnight();
    if (st && st.type === "task" && st.timer && v.phase === "ask") startTaskTimer(st);
    viewEl.querySelectorAll("textarea[data-to]").forEach((x) => x.addEventListener("input", () => {
      const d = (S.draft[qid()] = S.draft[qid()] || {});
      d.to = d.to || {};
      d.to[x.dataset.to] = x.value;
    }));
    const wordInputs = [...viewEl.querySelectorAll("[data-word]")];
    wordInputs.forEach((x, i) => {
      x.addEventListener("input", () => { (S.draft[qid()] = S.draft[qid()] || {}).words = wordInputs.map((w) => w.value); });
      x.addEventListener("keydown", (ev) => {
        if (ev.key !== "Enter") return;
        if (wordInputs[i + 1]) wordInputs[i + 1].focus();
        else { x.blur(); viewEl.querySelector("[data-act=send-recap]").click(); }
      });
    });
    const ta = viewEl.querySelector("textarea:not([data-to]), input.inp:not([data-word])");
    if (ta) {
      if (st && st.type === "guess") ta.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ta.blur(); viewEl.querySelector("[data-act=send-text]").click(); } });
      ta.addEventListener("input", () => {
        S.draft[qid()] = Object.assign(S.draft[qid()] || {}, { text: ta.value });
        const c = viewEl.querySelector("[data-live=chars]");
        if (c) c.textContent = ta.value.length + " / " + (ta.maxLength > 0 ? ta.maxLength : "");
      });
    }
    const rng = viewEl.querySelector("input[type=range]");
    if (rng) {
      rng.addEventListener("input", () => {
        S.draft[qid()] = { scale: Number(rng.value) };
        viewEl.querySelector("[data-live=scale]").textContent = rng.value;
      });
    }
    if (st && st.type === "personal" && st.isMe) vibrate([60, 60, 120]);
  }

  function live(v) {
    const p = viewEl.querySelector("[data-live=players]");
    if (p) p.innerHTML = playersRow(v);
    const c = viewEl.querySelector("[data-live=progress]");
    if (c) c.innerHTML = progressHTML(v);
  }

  /* ---------- вход */
  function joinScreen(v) {
    return `<div class="join enter">
      <h1 class="title">${up(e(v.title || "2027’s coming"), "mid")}</h1>
      <div class="sub">Кто ты? Нажми на своё имя</div>
      <div class="people-grid">${v.guests.map((g) => `<button class="choice" data-act="join" data-g="${e(g.id)}">${W.ava(v, g.id, 70)}<span>${e(g.name)}</span>${v.players.includes(g.id) ? '<span class="taken">уже в игре</span>' : ""}</button>`).join("")}</div>
    </div>`;
  }

  /* ---------- ожидание */
  /* гости — шары на ёлке, как на телевизоре: пока человек не вошёл, шар бледный */
  const BALLS = [[50, 25], [33, 46], [67, 45], [18, 71], [50, 69], [82, 71], [50, 47], [34, 84], [66, 84]];
  function playersRow(v) {
    return v.guests.slice(0, BALLS.length).map((g, i) => `<div class="ball" style="left:${BALLS[i][0]}%;top:${BALLS[i][1]}%">${W.ava(v, g.id, 52, v.players.includes(g.id) ? "" : "dim")}${pill(e(g.name))}</div>`).join("");
  }

  function treeWait(v) {
    return `<div class="center enter"><h2 class="hello">${up(`Привет, ${e(me().name)}!`, "mid")}</h2>
      <div class="ptree">${L.img("tree.png", "")}<div data-live="players">${playersRow(v)}</div></div>
      <div class="muted">Смотрите на телевизор — вопросы появятся здесь сами</div>
    </div>`;
  }

  function waitScreen(emoji, title, sub) {
    return `<div class="center enter"><div class="big-emoji">${emoji}</div><h2 class="t2">${up(title, "mid")}</h2>${sub ? `<div class="muted">${sub}</div>` : ""}</div>`;
  }

  function introWait(v) {
    const b = v.boxMeta || {};
    const pics = (b.poster ? b.poster.photos.map((x) => [x.src]) : (b.images || []).map((x, i) => [x, (b.focus || [])[i]])).slice(0, 3);
    return `<div class="center enter">${pics.length ? `<div class="fan">${pics.map(([src, f], i) => `<div style="--r:${[-7, 6, -1][i]}deg"><img src="/${e(src)}" alt="" onerror="this.parentNode.remove()"${f ? ` style="object-position:${e(f)}"` : ""}>${i === 2 ? bow(92) : ""}</div>`).join("")}</div>` : ""}
      <h2 class="t2 xl">${up(t(b.title), "mid")}</h2>
      ${b.subtitle ? `<div class="muted">${t(b.subtitle)}</div>` : ""}
      ${leads(v.me) ? `<div class="rule">Этот раунд ведёшь ты 🎤</div>` : b.rules ? `<div class="rule">${t(b.rules)}</div>` : ""}</div>`;
  }

  /* итоги раунда: пока на экране стена фото — ждём, потом показываем личный итог */
  function mySummary(v, st) {
    const p = v.mySummary, b = v.boxMeta || {};
    if (p && st.part === "score") return myScore(v, p, b);
    if (st.part === "wall" || !p) return waitScreen("🎄", "Наши итоги", "Смотрите на экран 📺");
    const tw = p.twin;
    const stats = [[p.yes, p.self, "ответов «да»"], p.pred ? [p.right, p.pred, "прогнозов сбылось"] : null].filter(Boolean);
    return `<div class="mw enter"><div class="hero">${bow(96)}${W.ava(v, v.me, 92)}${pill(e(me().name))}<div class="ttl">${up(t(p.title || ""), "mid")}</div>${p.why ? `<div class="why">${t(p.why)}</div>` : ""}</div>
      <div class="rows">${stats.map(([n, m, l]) => `<div class="rw"><b>${n}<small>/${m}</small></b><span>${l}</span></div>`).join("")}
      ${tw ? `<div class="rw"><div class="tw">${tw.ids.map((id) => W.ava(v, id, 44)).join("")}</div><span><u>${e(tw.ids.map((id) => W.name(v, id)).join(" и "))}</u>больше всего совпадений с тобой: ${tw.same} из ${tw.n}</span></div>` : ""}</div>
      ${p.pics.length ? `<div class="my-pics">${p.pics.map((x, i) => `<div style="--r:${[-2.5, 1.8, -1.2, 2.4][i % 4]}deg"><img src="/${e(x.src)}" alt="" onerror="this.parentNode.remove()"${x.focus ? ` style="object-position:${e(x.focus)}"` : ""}></div>`).join("")}</div>` : ""}
    </div>`;
  }

  /* раунд на баллы: счёт, звание и какие вопросы засчитаны */
  function myScore(v, p, b) {
    return `<div class="mw enter"><div class="hero">${bow(96)}${W.ava(v, v.me, 84)}${pill(e(me().name))}<div class="myscore">${p.score}<small> из ${p.total}</small></div><div class="ttl s">${up(t(p.title || ""), "mid")}</div></div>
      <div class="my-items">${p.items.map((x) => `<div class="${x.ok ? "ok" : "miss"}"><img src="/${e(x.src || "")}" alt="" onerror="this.remove()"${x.focus ? ` style="object-position:${e(x.focus)}"` : ""}><i>${x.ok ? "✓" : "✕"}</i></div>`).join("")}</div></div>`;
  }

  function aboutScreen(v, st) {
    const award = st.type === "awards";
    if (st.isMe) {
      return `<div class="center about-me enter"><div class="rays">${W.ava(v, v.me, 150)}</div>
        <h1 class="title foil" style="font-size:44px;margin-top:20px">${award ? "Тебя награждают!" : "Это про тебя!"}</h1>
        <div class="muted">${award ? "🏆 Смотри на экран — там твои номинации" : "✨ Смотри на экран — это твой 2026 Wrapped"}</div></div>`;
    }
    return `<div class="center enter">${W.ava(v, st.guest, 120)}<div class="kicker">${award ? "Сейчас награждаем" : "Сейчас на экране"}</div>
      <h2 class="t2">${award ? "2026 Awards" : "2026 Wrapped"}: ${e(st.guestName || "")}</h2><div class="muted">Смотрите на телевизор 📺</div></div>`;
  }

  /* ---------- вопросы */
  const KICK = { majority: "Majority Report", quiz: "Викторина", vote: "Голосование", scale: "Шкала", text: "Напиши", month: "Угадай месяц",
    number: "Число", task: "Поиск в телефоне", duo: "Вопрос для пар", allocate: "Распредели очки", choice: "Выбирай",
    truth: "Правда или ложь?", guess: "Впиши ответ", recap: "Итоги года" };
  const KICK_RU = { majority: "Да или нет?" };

  /* фото вопроса: целиком, в белой рамке; если файла нет, блок просто исчезает */
  function qPhoto(st, cls) {
    return st.image ? `<div class="q-photo ${cls || ""}"><span><img src="/${e(st.image)}" alt="" onerror="this.parentNode.parentNode.remove()">${bow(cls === "sm" ? 56 : 76)}</span></div>` : "";
  }
  const loaded = {};
  function preload(v) {
    ((v.boxMeta || {}).photos || []).forEach((p) => {
      if (loaded[p]) return;
      loaded[p] = new Image();
      loaded[p].src = "/" + p;
    });
  }

  function qHead(st, small) {
    const q = st.type === "task" ? st.text || st.title || "" : st.q || st.title || "";
    const big = st.type === "recap" || (st.type === "scale" && L.cat(S.v) >= 0); /* рубрики уже подписаны на язычке, вопрос — крупной надписью */
    if (big) return `<div class="q big">${up(t(q), "")}</div>`;
    return `${qPhoto(st, small ? "sm" : "")}<div class="kicker pill">${e(st.kicker || ((S.v.boxMeta || {}).lang === "ru" && KICK_RU[st.type]) || KICK[st.type] || "")}${st.type === "task" && st.title ? " · " + t(st.title) : ""}</div><div class="q ${small || q.length > (st.type === "truth" ? 85 : 110) ? "small" : ""}">${t(q)}</div>`;
  }

  function askScreen(v, st) {
    const d = S.draft[st.id] || {};
    const A = {
      majority() {
        if (d.self == null) {
          return `<div class="card enter"><div class="steps2"><i class="on"></i><i></i></div>${qHead(st)}<div class="hint">Шаг 1 из 2 — честно про себя</div></div>
            <div class="choices two"><button class="choice big yes" data-act="self" data-v="1">Да</button><button class="choice big no" data-act="self" data-v="0">Нет</button></div>`;
        }
        const preds = st.exact
          ? `<div class="num-grid">${Array.from({ length: nPlayers() + 1 }, (_, i) => `<button class="choice" data-act="pred" data-v="${i}">${i}</button>`).join("")}</div>`
          : `<div class="choices"><button class="choice" data-act="pred" data-v="more">📈 Больше половины</button><button class="choice" data-act="pred" data-v="half">⚖️ Ровно половина</button><button class="choice" data-act="pred" data-v="less">📉 Меньше половины</button></div>`;
        return `<div class="card enter"><div class="steps2"><i class="on"></i><i class="on"></i></div>${qHead(st, true)}
            <div class="hint">Шаг 2 из 2 — прогноз: ${st.exact ? "сколько человек из нас ответят «да»?" : "сколько из нас ответят «да»?"}<br>Ты ${gx("ответил", "ответила")}: <b>${d.self ? "да" : "нет"}</b> · <a href="#" data-act="self-reset" >изменить</a></div></div>${preds}`;
      },
      quiz() { return optsScreen(st); },
      truth() {
        return `<div class="card enter">${qHead(st)}</div><div class="choices two">${st.options.map((o, i) => `<button class="choice big ${i ? "no" : "yes"} ${v.mine === i ? "sel" : ""}" data-act="pick" data-v="${i}">${t(o)}</button>`).join("")}</div>`;
      },
      guess() {
        return `<div class="card enter">${qHead(st)}</div>
          <div class="stack"><input class="inp" maxlength="40" placeholder="Твой ответ" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="send" value="${e(d.text || "")}"><button class="btn" data-act="send-text">Отправить</button></div>`;
      },
      recap() {
        if (st.words) {
          const w = d.words || [];
          return `<div class="card enter">${qHead(st)}</div><div class="stack">${Array.from({ length: st.words }, (_, i) => `<input class="inp word" data-word="${i}" maxlength="24" placeholder="${["Первое", "Второе", "Третье"][i] || "Ещё"} слово" autocomplete="off" enterkeyhint="${i + 1 < st.words ? "next" : "send"}" value="${e(w[i] || "")}">`).join("")}
            <button class="btn" data-act="send-recap">Отправить</button></div>`;
        }
        const max = st.max || 160, main = st.photo === "main";
        const field = `<textarea class="short" maxlength="${max}" placeholder="${main ? "Подпись, если хочется" : "Твой ответ"}">${e(d.text || "")}</textarea>`;
        const pic = st.photo ? `<div data-live="shot">${shotHTML(d, main)}</div>` : "";
        return `<div class="card enter">${qHead(st)}</div><div class="stack">${main ? pic + field : field + pic}<button class="btn" data-act="send-recap">Отправить</button></div>`;
      },
      choice() {
        const pics = st.images || [];
        return `<div class="card enter">${qHead(st)}</div><div class="choices two">${st.options.map((o, i) => {
          const f = (st.focus || [])[i];
          return `<button class="choice big ${pics[i] ? "pic" : ""} ${S.v.mine === i ? "sel" : ""}" data-act="pick" data-v="${i}">${pics[i] ? `<span class="cpic"${f ? ` style="--focus:${e(f)}"` : ""}>${W.media(pics[i], o)}</span>` : ""}<span>${t(o)}</span></button>`;
        }).join("")}</div>`;
      },
      duo() {
        if (st.options) return `<div class="card enter">${qHead(st)}<div class="hint">Отвечай сам${gx("", "а")}, не подглядывая к партнёру 🙈</div></div>${optsList(st)}`;
        return `<div class="card enter">${qHead(st)}<div class="hint">Отвечай сам${gx("", "а")}, не подглядывая к партнёру 🙈</div></div>
          <div class="stack"><input class="inp" maxlength="120" placeholder="Твой ответ" value="${e(d.text || "")}"><button class="btn" data-act="send-text">Отправить</button></div>`;
      },
      vote() {
        const list = st.target === "couple"
          ? v.couples.filter((c) => st.self !== false || !(c.members || []).includes(v.me)).map((c) => `<button class="choice" data-act="pick" data-v="${e(c.id)}">${W.coupleAva(v, c.id, 40)}<span>${e(c.name)}</span>${(c.members || []).includes(v.me) ? '<span class="me-tag">это вы</span>' : ""}</button>`).join("")
          : v.guests.filter((g) => st.self !== false || g.id !== v.me).map((g) => `<button class="choice" data-act="pick" data-v="${e(g.id)}">${W.ava(v, g.id, 60)}<span>${e(g.name)}</span>${g.id === v.me ? '<span class="me-tag">это ты</span>' : ""}</button>`).join("");
        return `<div class="card enter">${st.award ? `<div class="kicker">🏆 ${e(st.award)}</div>` : ""}${qHead(st)}${st.prediction ? '<div class="hint">🔮 Прогноз на 2027 — попадёт в финальный Wrapped</div>' : ""}</div>
          <div class="${st.target === "couple" ? "choices" : "people-grid"}">${list}</div>`;
      },
      scale() {
        const lo = st.min == null ? 0 : st.min, hi = st.max == null ? 10 : st.max;
        const val = d.scale != null ? d.scale : Math.round((lo + hi) / 2);
        return `<div class="card enter">${qHead(st)}<div class="scale-box"><div class="scale-val foil" data-live="scale">${val}</div>
          <input type="range" min="${lo}" max="${hi}" step="${st.step || 1}" value="${val}">
          <div class="scale-labels"><span>${lo}${st.minLabel ? " · " + t(st.minLabel) : ""}</span><span style="text-align:right">${st.maxLabel ? t(st.maxLabel) + " · " : ""}${hi}</span></div></div></div>
          <button class="btn" data-act="send-scale">Отправить</button>`;
      },
      text() {
        const max = st.max || 400;
        if (st.kind === "letter") {
          const others = v.guests.filter((g) => g.id !== v.me);
          const per = Math.max(60, Math.floor(max / others.length) - 14);
          const to = d.to || {};
          return `<div class="card enter">${qHead(st, true)}<div class="hint">🔒 Вслух не читаем. Каждый получит твои слова на свой телефон в финале — без подписи.</div></div>
            <div class="stack">${others.map((g) => `<div class="letter-to"><div class="lt-head">${W.ava(v, g.id, 34)}<b>${e(g.name)}</b></div><textarea data-to="${e(g.id)}" maxlength="${per}" placeholder="${e(g.name)}, …">${e(to[g.id] || "")}</textarea></div>`).join("")}
            <button class="btn" data-act="send-letter">Отправить послания 💌</button></div>`;
        }
        const how = st.show === "named" ? "Покажем на экране с твоим именем." : st.show === "hidden" ? "🔒 Никто не увидит. Это вернётся к тебе в финале — в «Моём Wrapped»." : "Покажем на экране без имени.";
        return `<div class="card enter">${qHead(st)}<div class="hint">${how}</div></div>
          <div class="stack"><textarea class="${st.kind === "letter" || max > 500 ? "tall" : ""}" maxlength="${max}" placeholder="${e(st.placeholder || "Пиши здесь…")}">${e(d.text || "")}</textarea>
          <div class="counter" data-live="chars">${(d.text || "").length} / ${max}</div>
          <button class="btn" data-act="send-text">${st.show === "hidden" ? "Спрятать в капсулу 💌" : "Отправить"}</button></div>`;
      },
      month() {
        return `<div class="card enter">${qHead(st)}</div><div class="months-grid">${W.MONTHS.map((m, i) => `<button class="choice" data-act="pick" data-v="${i + 1}">${m}</button>`).join("")}</div>`;
      },
      number() {
        return `<div class="card enter">${qHead(st)}${st.unit ? `<div class="hint">Единицы: ${t(st.unit)}</div>` : ""}</div>
          <div class="stack"><input class="inp num" inputmode="decimal" placeholder="0" value="${e(d.text || "")}"><button class="btn" data-act="send-num">Отправить</button></div>`;
      },
      task() {
        return `<div class="card enter">${qHead(st)}${st.timer ? `<div class="task-timer" data-live="timer" style="margin-top:12px">${st.timer}</div>` : ""}</div>
          <div class="stack">${st.input ? `<input class="inp" maxlength="160" placeholder="${e(st.input)}" value="${e(d.text || "")}">` : ""}
          <button class="btn gold found" data-act="found">${gx("Нашёл!", "Нашла!")} 🔍</button></div>`;
      },
      allocate() {
        const n = (st.options || []).length, budget = st.budget || 100;
        const vals = d.alloc || Array(n).fill(0);
        const used = vals.reduce((a, b) => a + b, 0);
        return `<div class="card enter">${qHead(st)}</div>
          <div class="budget ${used > budget ? "over" : ""}">Осталось <b>${budget - used}</b> из ${budget}</div>
          <div class="alloc">${st.options.map((o, i) => `<div class="row"><div class="lbl">${t(o)}</div><div class="ctl"><button class="minus" data-act="alloc" data-i="${i}" data-d="-1">−</button><b>${vals[i]}</b><button data-act="alloc" data-i="${i}" data-d="1">+</button></div><div class="bar"><i style="width:${(100 * vals[i]) / budget}%"></i></div></div>`).join("")}</div>
          <div style="height:12px"></div><button class="btn" data-act="send-alloc" ${used === budget ? "" : "disabled"}>${used === budget ? "Отправить" : "Распредели все " + budget}</button>`;
      },
    };
    return `<div class="stack">${(A[st.type] || (() => waitScreen("📺", "Смотрите на экран", "")))()}</div>`;
  }

  /* ---------- фото с телефона */
  function shotHTML(d, main) {
    const input = '<input type="file" accept="image/*" data-shot>';
    if (d.busy) return `<div class="shot busy">${d.preview ? `<img src="${e(d.preview)}" alt="">` : ""}<span>Загружаю фото…</span></div>`;
    if (d.photo) return `<div class="shot has"><img src="${e(d.preview || "/" + d.photo)}" alt=""><div class="row"><label>Заменить${input}</label><button data-act="drop-shot">Убрать</button></div></div>`;
    return `<label class="shot ${main ? "main" : ""}"><b>📷</b>${main ? "Выбрать фото" : "Добавить фото"}${input}</label>`;
  }

  function drawShot(id) {
    const box = qid() === id && viewEl.querySelector("[data-live=shot]");
    if (box) box.innerHTML = shotHTML(S.draft[id] || {}, S.v.cur.photo === "main");
  }

  /* снимок уменьшаем прямо на телефоне: так он быстро долетает до экрана и теряет геометку */
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error("Это фото не открывается, выбери другое")); img.src = url; });
      const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const cx = c.getContext("2d");
      cx.fillStyle = "#fff";
      cx.fillRect(0, 0, c.width, c.height);
      cx.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.86));
      if (!blob) throw new Error("Это фото не открывается, выбери другое");
      return { blob, r: c.width / c.height };
    } finally { URL.revokeObjectURL(url); }
  }

  async function takeShot(file) {
    const id = qid(), d = (S.draft[id] = S.draft[id] || {});
    if (!file || d.busy) return;
    const was = { photo: d.photo, preview: d.preview };
    d.busy = true;
    drawShot(id);
    try {
      const { blob, r } = await shrink(file);
      d.preview = URL.createObjectURL(blob);
      drawShot(id);
      const res = await fetch(`/api/photo?key=${encodeURIComponent(S.key)}&qid=${encodeURIComponent(id)}&r=${r.toFixed(3)}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Не получилось отправить фото");
      d.photo = j.photo;
      vibrate(20);
    } catch (err) {
      Object.assign(d, was);
      toast(/fetch|network|load failed/i.test(err.message) ? "Фото не отправилось — попробуй ещё раз" : err.message, 3500);
    } finally {
      d.busy = false;
      drawShot(id);
    }
  }

  viewEl.addEventListener("change", (ev) => {
    if (ev.target.matches("[data-shot]")) takeShot(ev.target.files[0]);
  });

  function optsList(st) {
    return `<div class="choices ${st.image && st.options.every((o) => o.length < 12) ? "two" : ""}">${st.options.map((o, i) => `<button class="choice ${S.v.mine === i ? "sel" : ""}" data-act="pick" data-v="${i}"><span class="letter">${"ABCD"[i] || i + 1}</span><span>${t(o)}</span></button>`).join("")}</div>`;
  }
  function optsScreen(st) { return `<div class="card enter">${qHead(st)}</div>${optsList(st)}`; }

  function startTaskTimer(st) {
    function upd() {
      const el = viewEl.querySelector("[data-live=timer]");
      if (!el) return clearInterval(S.timerInt);
      const left = Math.max(0, st.timer - (W.serverNow() - (S.v.started || W.serverNow())));
      el.textContent = left > 0 ? Math.ceil(left) : "время!";
      el.classList.toggle("out", left <= 0);
    }
    upd();
    S.timerInt = setInterval(upd, 250);
  }

  /* ---------- мой ответ словами */
  function mineText(v, st, m) {
    if (m == null) return "";
    switch (st.type) {
      case "majority": {
        const w = { more: "больше половины", half: "ровно половина", less: "меньше половины" }[m.pred];
        const p = m.pred == null ? "" : st.exact ? `прогноз: ${m.pred}` : w ? "прогноз: " + w : "";
        return `${m.self == null ? "" : m.self ? "Про себя: да" : "Про себя: нет"}${p ? " · " + p : ""}`;
      }
      case "quiz": case "truth": case "choice": return st.options ? st.options[m] : String(m);
      case "guess": return m;
      case "recap": return m.words ? m.words.join(" · ") : m.text || "";
      case "duo": return st.options && typeof m === "number" ? st.options[m] : m;
      case "vote": return W.name(v, m);
      case "scale": return String(m);
      case "number": return W.num(m) + (st.unit ? " " + st.unit : "");
      case "text": return st.show === "hidden" ? "💌 спрятано в капсулу" : m;
      case "month": return W.MONTHS[m - 1];
      case "task": return (m.t != null ? `за ${W.num(m.t)} с` : "") + (m.note ? ` · «${m.note}»` : "");
      case "allocate": return (st.options || []).map((o, i) => (m[i] ? `${o} — ${m[i]}` : "")).filter(Boolean).join("<br>");
    }
    return "";
  }

  function progressHTML(v) {
    return `${v.answeredCount} из ${nPlayers()} ${W.plural(v.answeredCount, "ответил", "ответили", "ответили")}`;
  }

  function doneCard(v, st) {
    const m = mineText(v, st, v.mine);
    const canEdit = st.type !== "task";
    return `<div class="stack"><div class="card done-card enter"><div class="tick">✓</div>
      <h2 class="t2">${up(st.kind === "letter" ? "Послания отправлены!" : st.type === "text" && st.show === "hidden" ? "Спрятано в капсулу!" : st.type === "task" ? "Засчитано!" : "Ответ принят!", "mid")}</h2>
      ${st.kind === "letter" ? `<div class="mine">💌 Придут адресатам на телефоны в финале</div>` : m ? `<div class="mine">${st.type === "allocate" ? m : t(m)}</div>` : ""}
      <div class="hint" data-live="progress">${progressHTML(v)}</div></div>
      ${qPhoto(st, "after")}${st.type === "recap" && v.mine.photo ? qPhoto({ image: v.mine.photo }, "after") : ""}
      <div class="muted" style="text-align:center">Смотри на экран — ответы откроем, когда все ответят</div>
      ${canEdit ? `<button class="btn ghost" data-act="edit">Изменить ответ</button>` : ""}</div>`;
  }

  /* ---------- телефон ведущего раунда: вопрос и кто уже ответил, потом правильный ответ — без кнопок */
  function leadScreen(v, st) {
    if (v.phase !== "reveal") {
      return `<div class="stack"><div class="card enter">${qHead(st)}</div><div class="glass" style="text-align:center">Этот раунд ведёшь ты 🎤<div class="hint" data-live="progress">${progressHTML(v)}</div></div></div>`;
    }
    const label = st.answerLabel || (st.type === "guess" ? st.answer : st.options && st.answer != null ? st.options[st.answer] : "");
    if (!label) return waitScreen("📺", "Ответы на экране", "");
    return `<div class="center verdict ok enter"><div class="muted">Правильно</div><h2>${up(t(label), "mid")}</h2>${qPhoto({ image: st.answerImage || st.image }, "after")}
      ${st.explain ? `<div class="glass" style="text-align:left">${t(st.explain)}</div>` : ""}</div>`;
  }

  /* ---------- результат на телефоне */
  function revealScreen(v, st) {
    const r = v.myResult || {};
    const m = v.mine;
    if (st.type === "vote" && r.votesForMe) {
      return `<div class="center about-me enter"><div class="rays">${W.ava(v, v.me, 120)}</div><div class="verdict ok"><h2 class="foil">${r.votesForMe} ${W.plural(r.votesForMe, "голос", "голоса", "голосов")} за тебя!</h2></div><div class="muted">${st.award ? "🏆 " + e(st.award) + " — смотри на экран" : "Смотри на экран, кто победил"}</div></div>`;
    }
    if (r.right != null && (st.type === "truth" || st.type === "guess" || st.answerImage)) {
      if (r.right) vibrate([40, 40, 40]);
      const label = st.answerLabel || (st.type === "guess" ? st.answer : st.options[st.answer]);
      return `<div class="center verdict ${r.right ? "ok" : "no"} enter"><div class="em">${r.right ? "✨" : "🙈"}</div><h2>${up(r.right ? gx("Угадал!", "Угадала!") : "Мимо!", "mid")}</h2>
        <div class="muted" style="font-size:18px">Правильно: <b>${t(label)}</b></div>${qPhoto({ image: st.answerImage || st.image }, "after")}
        ${st.explain ? `<div class="glass" style="text-align:left">${t(st.explain)}</div>` : ""}</div>`;
    }
    if (r.right === true) {
      vibrate([40, 40, 40]);
      return `<div class="center verdict ok enter"><div class="em">✨</div><h2>${up(gx("Угадал!", "Угадала!"), "mid")}</h2>${m != null ? `<div class="muted">${t(mineText(v, st, m))}</div>` : ""}${st.explain ? `<div class="glass" style="text-align:left">${t(st.explain)}</div>` : ""}</div>`;
    }
    if (r.right === false) {
      let corr = "";
      if (st.type === "quiz" && st.options && st.answer != null) corr = "Правильно: <b>" + t(st.options[st.answer]) + "</b>";
      if (st.type === "month" && st.answer) corr = "Правильно: <b>" + W.MONTHS[st.answer - 1] + "</b>";
      return `<div class="center verdict no enter"><div class="em">🙈</div><h2>${up("Мимо!", "mid")}</h2>${corr ? `<div class="muted" style="font-size:18px">${corr}</div>` : `<div class="muted">Правильный ответ — на экране</div>`}${st.explain ? `<div class="glass" style="text-align:left">${t(st.explain)}</div>` : ""}</div>`;
    }
    if (m == null) return waitScreen("⏳", gx("Ты не успел ответить", "Ты не успела ответить"), "Ничего страшного — ответы на экране 📺");
    return `<div class="center enter"><div class="big-emoji">📺</div><h2 class="t2">${up("Ответы на экране", "mid")}</h2>${st.type === "recap" && m.photo ? qPhoto({ image: m.photo }, "after") : ""}${mineText(v, st, m) ? `<div class="glass" style="width:100%"><div class="kicker pill">Твой ответ</div>${st.type === "allocate" ? mineText(v, st, m) : t(mineText(v, st, m))}</div>` : ""}</div>`;
  }

  /* ---------- полночь */
  function midnightScreen(st) {
    return `<div class="center enter">${L.img("starw1.png", "ms1")}${L.img("starw2.png", "ms2")}${L.img("ribbonw.png", "msr")}<h2 class="t2">${up(t((st && st.title) || "До Нового года"), "mid")}</h2><div class="mid-clock" data-live="clock">--:--</div><div class="muted">${t((st && st.text) || "Бокалы, желание — и на улицу!")}</div></div>`;
  }
  function startMidnight() {
    const target = () => {
      const d = new Date();
      if (d.getHours() === 0) return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    };
    let done = false;
    const tick = () => {
      const el = viewEl.querySelector("[data-live=clock]");
      if (!el) return clearInterval(S.midInt);
      const left = (target() - Date.now()) / 1000;
      if (left <= 0) {
        if (!done) {
          done = true;
          vibrate([200, 100, 200, 100, 400]);
          el.parentNode.innerHTML = `${bow(150)}<h2 class="t2 xl">${up("С Новым<br>2027 годом!", "mid")}</h2><div class="muted">Загадывай желание ✨</div>`;
        }
        return;
      }
      const h = Math.floor(left / 3600), mnt = Math.floor((left % 3600) / 60), s = Math.floor(left % 60);
      if (left <= 10) { el.classList.add("final"); el.textContent = Math.ceil(left); }
      else el.textContent = (h ? h + ":" : "") + String(mnt).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    };
    tick();
    S.midInt = setInterval(tick, 200);
  }

  /* ---------- Мой Wrapped */
  function myWrapped(v, st) {
    const mw = v.myWrapped || {}, p = mw.stats, ai = mw.ai, gw = mw.guest || {};
    const cpl = myCouple();
    let banner = "";
    if (st.kind === "person" && st.isMe) banner = `<div class="on-screen">⭐ Сейчас на экране — ты!</div>`;
    else if (st.kind === "couple" && cpl && st.couple === cpl.id) banner = `<div class="on-screen">💞 Сейчас на экране — ваша пара!</div>`;
    else if (st.kind === "outro") banner = `<div class="on-screen">🎄 С наступающим! Спасибо за этот год</div>`;
    if (!p) {
      return `<div class="mw">${banner}<div class="center"><div class="big-emoji">📺</div><h2 class="t2">Финальный Wrapped на экране</h2><div class="muted">Здесь появится твой личный итог, когда ты ответишь хотя бы на один вопрос.</div></div></div>`;
    }
    const stats = [];
    stats.push([p.answers, W.plural(p.answers, "ответ", "ответа", "ответов") + " за вечер"]);
    if (p.quiz_pct != null) stats.push([p.quiz_pct + "%", "верных в викторинах"]);
    if (p.maj_pct != null) stats.push([p.maj_pct + "%", "прогнозов большинства сбылось"]);
    if (p.words) stats.push([p.words, W.plural(p.words, "слово", "слова", "слов") + " написано"]);
    if (p.first) stats.push([p.first, W.plural(p.first, "раз", "раза", "раз") + " первым делом в телефоне"]);
    if (p.minority) stats.push([p.minority, W.plural(p.minority, "раз", "раза", "раз") + " в меньшинстве"]);
    if (p.votes) stats.push([p.votes, W.plural(p.votes, "голос", "голоса", "голосов") + " от компании"]);
    const real = (x) => x && !/^\s*\[/.test(x);
    const facts = [real(gw.archetype) ? ["Архетип года", gw.archetype] : null, real(gw.series) ? ["Сериал года", "«" + gw.series + "»"] : null, real(gw.genre) ? ["Жанр года", gw.genre] : null].filter(Boolean);
    const won = (p.won || []).map((x) => `<div>🏆 ${t(x.award || W.gform(x.stat, me().g))}</div>`).join("");
    const pred = ai ? ai.prediction : p.pred && p.pred.length ? "Компания считает: ты " + W.gform(p.pred[0].stat, me().g) : "";
    const toMe = (mw.toMe || []).map((x) => `<div class="letter-card"><div class="lq">💌 от кого-то за этим столом</div><div class="lt">${e(x)}</div></div>`).join("");
    const PRIV = { letter: gx("Ты написал остальным", "Ты написала остальным"), wish: "Твоё желание на 2027", other: "Твоё предсказание на 2027", memory: "Твоё воспоминание", thanks: "Твоя благодарность" };
    const priv = (mw.private || []).map((x) => `<div class="letter-card"><div class="lq">${e(PRIV[x.kind] || "Твоя записка")}</div><div class="lt">${e(x.text)}</div></div>`).join("");
    return `<div class="mw enter">${banner}
      <div class="mw-hero">${W.ava(v, v.me, 110)}<div class="kicker" style="color:var(--gold-light);margin:12px 0 0">Мой 2026 Wrapped</div>
        <div class="ttl foil">${t(ai ? ai.title : p.title || "Год, который стоило прожить")}</div>${ai && p.title ? `<span class="badge">🏆 ${t(p.title)}</span>` : `<span class="badge">🏆 титул вечера</span>`}</div>
      ${ai && ai.text ? `<div class="glass"><div class="txt">${t(ai.text)}</div></div>` : ""}
      <div class="mw-stats">${stats.map(([n, l]) => `<div class="s"><div class="n foil">${e(n)}</div><div class="l">${l}</div></div>`).join("")}</div>
      ${facts.length ? `<div class="glass">${facts.map(([k, x]) => `<div style="margin:4px 0"><div class="kicker" style="margin:0">${k}</div><div class="txt" style="font-size:18px">${t(x)}</div></div>`).join("")}</div>` : ""}
      ${won ? `<div class="glass"><div class="kicker">Компания решила</div>${won}</div>` : ""}
      ${pred ? `<div class="pred"><b>Coming soon: 2027</b><div class="txt">${t(pred)}</div></div>` : ""}
      ${toMe ? `<div class="kicker" style="color:var(--gold-light);margin-top:8px">💌 Тебе написали</div>${toMe}` : ""}
      ${priv ? `<div class="kicker" style="color:var(--gold-light);margin-top:8px">🔒 Только для тебя — из капсулы времени</div>${priv}` : ""}
      <div class="muted" style="text-align:center;font-size:13px">Сделай скриншот на память 📸</div>
    </div>`;
  }

  /* ---------- действия */
  async function send(value) {
    if (S.sending) return;
    S.sending = true;
    try {
      await W.post("/api/answer", { key: S.key, qid: qid(), value });
      delete S.edit[qid()];
      vibrate(25);
    } catch (err) {
      toast(err.message === "bad value" ? "Похоже, ответ пустой — попробуй ещё раз" : err.message);
    } finally {
      S.sending = false;
    }
  }

  viewEl.addEventListener("click", onClick);
  topEl.addEventListener("click", onClick);

  async function onClick(ev) {
    const b = ev.target.closest("[data-act]");
    if (!b) return;
    ev.preventDefault();
    const act = b.dataset.act, v = S.v, st = v && v.cur, id = qid();
    if (act === "join") {
      try {
        await W.post("/api/join", { guest: b.dataset.g });
        S.key = b.dataset.g;
        localStorage.setItem("nyw_key", S.key);
        vibrate(30);
        poller.refresh();
        rerender();
      } catch (err) { toast(err.message); }
      return;
    }
    if (act === "switch") return switchSheet();
    if (!st) return;
    const d = (S.draft[id] = S.draft[id] || {});
    if (act === "self") { d.self = b.dataset.v === "1"; rerender(); return; }
    if (act === "self-reset") { delete d.self; rerender(); return; }
    if (act === "pred") {
      const pred = st.exact ? Number(b.dataset.v) : b.dataset.v;
      return send({ self: d.self, pred });
    }
    if (act === "pick") {
      const raw = b.dataset.v;
      const val = st.type === "vote" ? raw : Number(raw);
      viewEl.querySelectorAll("[data-act=pick]").forEach((x) => x.classList.toggle("sel", x === b));
      return send(val);
    }
    if (act === "send-text") {
      const el = viewEl.querySelector("textarea, input.inp");
      const val = (el.value || "").trim();
      if (!val) return toast("Сначала напиши что-нибудь ✍️");
      return send(val);
    }
    if (act === "drop-shot") {
      delete d.photo;
      delete d.preview;
      return drawShot(id);
    }
    if (act === "send-recap") {
      if (d.busy) return toast("Секунду, фото ещё загружается");
      if (st.words) {
        const words = [...viewEl.querySelectorAll("[data-word]")].map((x) => x.value.trim()).filter(Boolean);
        return words.length ? send({ words }) : toast("Напиши хотя бы одно слово ✍️");
      }
      const text = viewEl.querySelector("textarea").value.trim();
      if (!text && !d.photo) return toast(st.photo ? "Напиши пару слов или добавь фото" : "Сначала напиши что-нибудь ✍️");
      return send({ text, photo: d.photo });
    }
    if (act === "send-letter") {
      const lines = [];
      viewEl.querySelectorAll("textarea[data-to]").forEach((ta) => {
        const txt = ta.value.trim().replace(/\s*\n+\s*/g, " ");
        if (txt) lines.push(W.guest(v, ta.dataset.to).name + ": " + txt);
      });
      if (!lines.length) return toast("Напиши хотя бы одному человеку ✍️");
      return send(lines.join("\n"));
    }
    if (act === "send-num") {
      const raw = (viewEl.querySelector("input.inp").value || "").replace(/\s/g, "").replace(",", ".");
      const n = Number(raw);
      if (raw === "" || isNaN(n)) return toast("Нужно число");
      return send(n);
    }
    if (act === "send-scale") {
      const r = viewEl.querySelector("input[type=range]");
      return send(Number(r.value));
    }
    if (act === "found") {
      const el = viewEl.querySelector("input.inp");
      return send({ done: true, note: el ? el.value.trim() : "" });
    }
    if (act === "alloc") {
      const n = st.options.length, budget = st.budget || 100, stepv = st.step || 10;
      d.alloc = d.alloc || Array(n).fill(0);
      const i = Number(b.dataset.i), dir = Number(b.dataset.d);
      const used = d.alloc.reduce((a, x) => a + x, 0);
      if (dir > 0) d.alloc[i] += Math.min(stepv, budget - used);
      else d.alloc[i] = Math.max(0, d.alloc[i] - stepv);
      rerender();
      return;
    }
    if (act === "send-alloc") return send(d.alloc);
    if (act === "edit") {
      S.edit[id] = true;
      if (st.type === "majority") delete d.self;
      if (st.type === "allocate" && Array.isArray(v.mine)) d.alloc = v.mine.slice();
      if (st.type === "scale" && v.mine != null) d.scale = v.mine;
      if ((st.type === "text" || st.type === "duo" || st.type === "guess") && typeof v.mine === "string") d.text = v.mine;
      if (st.kind === "letter" && typeof v.mine === "string") {
        d.to = {};
        v.mine.split("\n").forEach((line) => {
          const g = v.guests.find((x) => line.startsWith(x.name + ": "));
          if (g) d.to[g.id] = line.slice(g.name.length + 2);
        });
      }
      if (st.type === "number" && v.mine != null) d.text = String(v.mine);
      if (st.type === "recap" && v.mine) Object.assign(d, { text: v.mine.text || "", words: v.mine.words, photo: v.mine.photo, preview: null });
      rerender();
    }
  }

  function switchSheet() {
    const div = document.createElement("div");
    div.className = "sheet";
    div.innerHTML = `<div><h2 class="t2" style="margin-bottom:6px">Это не ты?</h2><div class="muted" style="margin-bottom:16px">Сейчас ты в игре как <b>${e(me().name)}</b>. Твои ответы останутся за этим именем.</div>
      <div class="stack"><button class="btn" data-x="out">Выбрать другое имя</button><button class="btn ghost" data-x="cancel">Всё верно, это я</button></div></div>`;
    div.addEventListener("click", (ev) => {
      const x = ev.target.closest("[data-x]");
      if (ev.target === div || (x && x.dataset.x === "cancel")) return div.remove();
      if (x && x.dataset.x === "out") {
        S.key = null;
        localStorage.removeItem("nyw_key");
        div.remove();
        rerender();
      }
    });
    document.body.appendChild(div);
  }
})();
