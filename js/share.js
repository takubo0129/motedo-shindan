import { characters, shareData } from "./game.js";

const ink = "#20153e";
const get = id => document.getElementById(id);

function drawCard(result) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  const { mode, duel, players, judge, headline, line } = result;
  const palette = {
    normal: ["#422193", "#ff3374"], praise: ["#ac3658", "#ffa310"], insult: ["#34135f", "#a348f9"]
  };
  const [bg, accent] = palette[mode];

  function box(x, y, w, h, radius, color, border = 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = border;
      ctx.stroke();
    }
  }

  function text(value, x, y, size, color, maxWidth, stroke = 0, system = false) {
    // 名前は任意の文字が来るので、見出し用サブセットと混ぜない。
    ctx.font = system
      ? '800 ' + size + 'px system-ui, "Hiragino Sans", sans-serif'
      : '400 ' + size + 'px Mplus, "Hiragino Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (stroke) {
      ctx.lineWidth = stroke;
      ctx.lineJoin = "round";
      ctx.strokeStyle = ink;
      ctx.strokeText(value, x, y, maxWidth);
    }
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, maxWidth);
  }

  function asset(selector, x, y, width, height) {
    const img = document.querySelector(selector);
    if (img.complete && img.naturalWidth) ctx.drawImage(img, x, y, width, height);
  }

  box(0, 0, 1080, 1080, 0, bg);
  ctx.save();
  ctx.translate(540, 440);
  ctx.fillStyle = "#ffffff13";
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-80, -860);
    ctx.lineTo(80, -860);
    ctx.fill();
    ctx.rotate(Math.PI / 9);
  }
  ctx.restore();
  asset(".host", 42, 58, 208, 205);
  asset(".devil", 846, 60, 202, 196);
  asset("h1 img", 216, 32, 648, 209);
  box(62, 290, 956, 704, 46, ink);
  box(62, 276, 956, 704, 46, "#fffdf3", 10);
  box(242, 245, 596, 86, 42, "#ffe344", 8);
  text((duel ? "モテ度対決　" : "") + headline, 540, 285, 41, ink, 556);
  players.forEach((player, i) => {
    const center = duel ? 314 + i * 452 : 540;
    const width = duel ? 385 : 836;
    const name = (duel && result.named ? (i + 1) + "P　" : "") + player.name + (result.named ? "さん" : "");
    const chars = characters(name);
    const rows = chars.length > (duel ? 11 : 18)
      ? [chars.slice(0, Math.ceil(chars.length / 2)), chars.slice(Math.ceil(chars.length / 2))]
      : [chars];
    rows.forEach((row, j) => {
      text(row.join(""), center, 401 + (j - (rows.length - 1) / 2) * 39, rows.length > 1 ? 34 : 43, ink, width, 0, true);
    });
    text(String(player.score).replace("-", "−") + "%", center, 543, duel ? 126 : 186, i ? "#4586f9" : accent, width, 14);
    text("ランク " + player.rank, center, 678, 32, ink, width);
    text("「" + player.title + "」", center, 739, duel ? 38 : 50, ink, width);
  });
  if (duel) text("VS", 540, 540, 48, "#ffe344", 100, 12);
  box(105, 799, 870, 147, 22, "#ece6ff");
  asset("." + mode + " img", 123, 822, 118, 98);
  text(judge.name + "のひとこと", 594, 831, 26, "#512487", 650);
  const chars = characters(line);
  const length = Math.ceil(chars.length / 2);
  text(chars.slice(0, length).join(""), 600, 875, 28, ink, 689);
  text(chars.slice(length).join(""), 600, 912, 28, ink, 689);
  text("#名前モテ診断　#モテ度TV", 540, 1036, 34, "#fffdf3", 900);
  return canvas.toDataURL("image/png");
}

export function setupSharing() {
  const dialog = get("share");
  const include = get("include");
  const status = get("share-status");
  const manual = get("manual");
  const save = get("save");
  const card = get("card");
  const native = get("native");
  let result, data;
  native.hidden = !navigator.share;

  function refresh() {
    data = shareData(result, include.checked, location.href);
    status.textContent = "";
    manual.hidden = true;
    manual.value = "";
    get("notice").textContent = include.checked
      ? "名前が画像・投稿文・URLに入ります。共有先をご確認ください。"
      : "画像・投稿文・URLは匿名です。";
    try {
      save.href = card.src = drawCard(data.preview);
      save.hidden = card.hidden = false;
    } catch {
      save.hidden = card.hidden = true;
      status.textContent = "画像を作れませんでした。URLで結果を共有できます。";
    }
  }

  include.addEventListener("change", refresh);
  dialog.addEventListener("close", () => {
    save.removeAttribute("href");
    card.removeAttribute("src");
    include.checked = false;
    manual.value = "";
    data = result = null;
  });

  get("x").addEventListener("click", () => {
    const params = new URLSearchParams({ text: data.text, url: data.url });
    window.open("https://twitter.com/intent/tweet?" + params, "_blank", "noopener,noreferrer");
  });
  get("line").addEventListener("click", () => {
    window.open("https://line.me/R/msg/text/?" + encodeURIComponent(data.text + "\n" + data.url), "_blank", "noopener,noreferrer");
  });

  get("copy").addEventListener("click", async () => {
    const selected = data;
    try {
      await navigator.clipboard.writeText(selected.url);
      if (data === selected) status.textContent = "結果のURLをコピーしました！";
    } catch {
      if (data !== selected) return;
      status.textContent = "下のURLを選択してコピーしてください。";
      manual.hidden = false;
      manual.value = data.url;
      manual.select();
    }
  });

  native.addEventListener("click", async () => {
    try {
      await navigator.share({ title: "名前モテ診断", text: data.text, url: data.url });
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = "共有できませんでした。URLコピーをお試しください。";
    }
  });

  return async current => {
    result = current;
    include.checked = false;
    include.closest("label").hidden = !result.named;
    include.nextElementSibling.textContent = result.duel ? "2人の名前を含める" : "名前を含める";
    refresh();
    dialog.showModal();
    const images = Array.from(document.querySelectorAll(".hero img, .choice img"));
    if (document.fonts.status === "loaded" && images.every(img => img.complete)) return;
    const original = data;
    await Promise.allSettled([document.fonts.ready, ...images.map(img => img.decode())]);
    if (dialog.open && data === original) refresh();
  };
}
