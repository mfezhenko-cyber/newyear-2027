/* Общий вид игры — как у карточек «2026 Margo’s Wrapped»: светлая бумага, цветные папки с язычками, банты и звёзды.
   Цвет раунда — "color" у раунда в content.json; у раунда с рубриками цвет берётся по рубрике вопроса, как на карточке. */
window.Look = (function () {
  const C = { red: "#a62c2d", green: "#2f5540", cream: "#f4e2d0", white: "#fdfaf3" };
  const ORDER = ["red", "green", "cream", "white"], CATS = ["red", "cream", "green", "white"];
  const dark = (t) => t === "red" || t === "green";
  const color = (b, i) => (b && C[b.color] ? b.color : ORDER[(i || 0) % 4]);
  /* номер рубрики текущего вопроса; −1 — рубрик в раунде нет */
  const cat = (v) => ((v.boxMeta || {}).tabs || []).findIndex((x) => v.cur && x[0] === v.cur.kicker);
  function tone(v) {
    if (!v.box) return "white";
    const i = cat(v);
    return i >= 0 ? CATS[i] : color(v.boxMeta);
  }
  /* язычки: у обычного раунда один — его название, у раунда с рубриками — все рубрики */
  function tabs(v) {
    const i = cat(v), b = v.boxMeta || {};
    return i >= 0 ? b.tabs.map((x, k) => ({ t: x[1], tone: CATS[k], on: k === i })) : [{ t: b.title || "", tone: tone(v), on: true }];
  }
  const DIR = "/static/card/";
  const star = (t, i) => (dark(t) ? `starw${(i % 3) + 1}.png` : `star${(i % 6) + 1}.png`);
  const ribbon = (t) => (dark(t) ? "ribbonw.png" : "ribbon.png");
  const img = (f, cls, css) => `<img class="${cls}" src="${DIR}${f}" alt=""${css ? ` style="${css}"` : ""}>`;
  return { C, CATS, dark, color, cat, tone, tabs, star, ribbon, img };
})();
