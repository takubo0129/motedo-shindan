import { assess, inspect, readShare, remember, retake } from "./game.js";
import { judges } from "./content/catalog.js";
import { writer } from "./writer.js";
import { setupAudio } from "./audio.js";
import { setupSharing } from "./share.js";

const get = id => document.getElementById(id);
const form = get("entry-form");
const fields = [get("first"), get("second")];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const audio = setupAudio(notify);
const share = setupSharing();
let duel = false;
let result = null;
let timer, animation, notice;
let objections = 0;

function notify(message) {
  clearTimeout(notice);
  get("status").textContent = message;
  notice = setTimeout(() => { get("status").textContent = ""; }, 4000);
}

function show(screen) {
  clearTimeout(timer);
  cancelAnimationFrame(animation);
  get("effects").replaceChildren();
  get("results").classList.remove("impact");
  document.body.dataset.screen = screen;
  for (const id of ["entry", "waiting", "results"]) get(id).hidden = id !== screen;
  window.scrollTo(0, 0);
}

function setMode(mode) {
  document.body.dataset.mode = mode;
  for (const img of document.querySelectorAll(".judge")) img.src = "assets/" + mode + ".svg";
  audio.switchMode(mode);
}

function setDuel(value) {
  duel = value;
  get("solo").setAttribute("aria-pressed", String(!duel));
  get("duel").setAttribute("aria-pressed", String(duel));
  get("opponent").hidden = !duel;
  get("second").disabled = !duel;
  get("modes").hidden = duel;
  document.querySelector(".duel-rules").hidden = !duel;
  document.querySelector('label[for="first"] span').textContent = duel ? "1人目の名前" : "名前を入力";
  document.querySelector(".launch span").textContent = duel ? "対決スタート！" : "診断スタート！";
  setMode(duel ? "normal" : form.elements.mode.value);
}

function validate(field, showErrors = true) {
  const player = inspect(field.value);
  const index = fields.indexOf(field) + 1;
  get("size" + index).textContent = player.count + " / 20";
  const error = showErrors || player.count > 20 || player.count === "20+" ? player.error : "";
  get("error" + index).textContent = error;
  field.setAttribute("aria-invalid", String(Boolean(error)));
  return player;
}

function home() {
  form.reset();
  result = null;
  fields.forEach(field => validate(field, false));
  setDuel(false);
  show("entry");
  get("solo").focus({ preventScroll: true });
}

function celebrate() {
  if (reduceMotion.matches) return;
  const colors = ["#fe589c", "#91efff", "#fcbd24", "#9c69ef", "#ffe469"];
  const count = Math.min(76, Math.ceil(innerWidth / 9));
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("i");
    piece.style.left = Math.random() * 105 - 5 + "%";
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = Math.random() * .85 + "s";
    piece.addEventListener("animationend", () => piece.remove(), { once: true });
    get("effects").append(piece);
  }
}

function displayScores() {
  const scores = get("scores");
  scores.replaceChildren();
  scores.classList.toggle("versus", result.duel);
  const counters = result.players.map((player, i) => {
    const article = get("score-template").content.firstElementChild.cloneNode(true);
    article.classList.toggle("winner", result.winner === i);
    article.querySelector(".player").textContent = (result.named && result.duel ? (i + 1) + "P　" : "")
      + player.name + (result.named ? "さん" : "") + (result.duel ? "" : "のモテ度");
    article.querySelector(".title b").textContent = "ランク " + player.rank;
    article.querySelector(".title span").textContent = player.title;
    article.querySelector(".score").setAttribute("aria-label", "モテ度 " + player.score + "%");
    const number = article.querySelector("strong");
    const bar = article.querySelector(".gauge div");
    scores.append(article);
    return progress => {
      const value = Math.round(player.score * progress);
      number.textContent = String(value).replace("-", "−");
      bar.style.transform = "scaleX(" + Math.min(1, Math.abs(value) / 100) + ")";
    };
  });
  const start = performance.now();
  function count(now) {
    const t = reduceMotion.matches ? 1 : Math.min(1, Math.max(0, now - start) / 890);
    counters.forEach(update => update(1 - (1 - t) ** 3));
    if (t < 1) animation = requestAnimationFrame(count);
  }
  count(start);
}

function reveal(current) {
  result = current;
  objections = 0;
  show("results");
  get("headline").textContent = result.headline;
  document.querySelector(".comment h3").textContent = "審査員 " + result.judge.name + "のひとこと";
  document.querySelector(".comment p").textContent = result.line;
  document.querySelector("#retry span").textContent = result.duel ? "もう一度対決" : "もう一度診断";
  document.querySelector("#back span").textContent = result.duel ? "ひとりで診断" : "モードを変更";
  displayScores();
  audio.play(result.mode);
  if (result.mode === "praise" || result.special || result.players.some(p => p.score === 100)) celebrate();
  if (result.mode === "insult") get("results").classList.add("impact");
  get("headline").focus({ preventScroll: true });
  if (get("scores").getBoundingClientRect().bottom > innerHeight) get("results").scrollIntoView();
}

function start(event) {
  event.preventDefault();
  if (document.body.dataset.screen !== "entry") return;
  const entries = fields.slice(0, duel ? 2 : 1).map(field => validate(field));
  const invalid = entries.findIndex(player => player.error);
  if (invalid >= 0) return fields[invalid].focus();
  const mode = duel ? "normal" : form.elements.mode.value;
  const current = assess(mode, entries.map(player => player.name));
  show("waiting");
  get("waiting").querySelector("h2").textContent = duel ? "ふたりの歓声を計測中…" : judges[mode].cue;
  get("waiting").focus({ preventScroll: true });
  if (!reduceMotion.matches) audio.play("roll");
  timer = setTimeout(() => reveal(current), reduceMotion.matches ? 100 : 1500);
}

function appeal() {
  const reply = writer.respond({ mode: result.mode, duel: result.duel });
  const secret = objections === 2;
  get("excuse-title").textContent = secret ? "製作者、緊急会見" : "異議を受け付けました";
  get("excuse").querySelector("p").textContent = reply;
  objections++;
  audio.play("appeal");
  if (!get("excuse").open) get("excuse").showModal();
}

get("solo").addEventListener("click", () => setDuel(false));
get("duel").addEventListener("click", () => setDuel(true));
get("modes").addEventListener("change", event => setMode(event.target.value));
fields.forEach(field => field.addEventListener("input", () => validate(field, false)));
form.addEventListener("submit", start);
get("brand").addEventListener("click", event => { event.preventDefault(); home(); });
get("home").addEventListener("click", home);
get("help-button").addEventListener("click", () => get("help").showModal());
get("appeal").addEventListener("click", appeal);
get("again").addEventListener("click", appeal);
get("retake").addEventListener("click", () => {
  result = retake(result);
  const bubble = document.querySelector(".comment div");
  document.querySelectorAll("#scores .title span").forEach((title, i) => {
    title.textContent = result.players[i].title;
  });
  bubble.querySelector("p").textContent = result.line;
  if (!reduceMotion.matches) {
    bubble.animate([{ transform: "scale(.95)" }, { transform: "scale(1)" }], { duration: 200 });
  }
  audio.play("retake");
});
get("share-button").addEventListener("click", () => share(result));
get("retry").addEventListener("click", () => {
  show("entry");
  get("first").focus();
  get("first").select();
});
get("back").addEventListener("click", () => {
  setDuel(false);
  show("entry");
  document.querySelector("#modes :checked").focus();
});
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}

function openShared() {
  if (!location.hash.startsWith("#v2=")) return;
  const shared = readShare(location.hash);
  history.replaceState(null, "", location.pathname);
  if (!shared) return notify("結果のURLが正しくありません。名前を入れて診断できます。");
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  form.reset();
  fields.forEach(field => validate(field, false));
  form.elements.mode.value = shared.mode;
  setDuel(shared.duel);
  // 受け取った名前を次の入力や送信に持ち越さない。
  remember(shared);
  reveal(shared);
}

setDuel(false);
window.addEventListener("hashchange", openShared);
openShared();
