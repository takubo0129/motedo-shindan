import { judges, catalog, rankFor, broadcastFor } from "./content/catalog.js";
import { writer } from "./writer.js";
import { archivedScript } from "./content/archive.js";

const segmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("ja", { granularity: "grapheme" }) : null;

export function characters(text) {
  return segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
}

// 表示は元の綴りを尊重し、採点する文字列だけを正規化する。
export function inspect(raw) {
  if (raw.length > 256) return { count: "20+", error: "名前をもう少し短くしてください。" };
  const name = raw.replace(/[\p{Cc}\p{Bidi_Control}\u200b\ufeff]/gu, "").trim();
  const key = name.normalize("NFKC").toLowerCase().replace(/[\s\p{Cf}\ufe0e\ufe0f]/gu, "");
  const count = characters(name).length;
  let error = "";
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(key)) error = "名前やニックネームを入力してください。";
  else if (count > 20) error = "名前は20文字以内で入力してください。";
  return { name, key, count, error };
}

function points(key) {
  let value = 2166136261;
  for (const char of key) {
    value = Math.imul(value ^ char.codePointAt(0), 16777619);
  }
  return (value >>> 0) % 101;
}

function scoreFor(mode, name) {
  return judges[mode].score ?? points(inspect(name).key);
}

function secretFor(key) {
  if (["takubo", "takubo0129", "たくぼ", "タクボ"].includes(key)) return "creator";
  if (key === "モテ度tv" || key === "もてび") return "studio";
  return null;
}

// 再生時にもモード、得点帯、台本の組を検査。URLから自由文を台詞として読まない。
function resolveScript(mode, scores, take) {
  if (take.picks.length !== scores.length) return null;
  const groups = take.picks.map(({ group }, i) => {
    const band = catalog[mode].find(item => item.id === group);
    if (mode === "normal" && band !== rankFor(scores[i])) return null;
    return band;
  });
  if (groups.some((band, i) => !band || !Object.hasOwn(band.titles, take.picks[i].title))) return null;
  const titles = groups.map((band, i) => band.titles[take.picks[i].title]);
  const script = scores.length === 2 ? broadcastFor(scores) : groups[0];
  if (!Object.hasOwn(script.lines, take.line)) return null;
  return { titles, line: script.lines[take.line] };
}

function describe(mode, scores, names, take) {
  const judge = judges[mode];
  const duel = scores.length === 2;
  const key = names.length === 1 ? inspect(names[0]).key : "";
  const secret = secretFor(key);
  const script = take.picks
    ? resolveScript(mode, scores, take)
    : archivedScript(mode, scores, key ? points(key + "！") : take.legacy, secret);
  if (!script) return null;

  const players = scores.map((score, i) => ({
    name: names[i] || (duel ? (i + 1) + "人目" : "ゲスト"),
    score, rank: judge.rank ?? rankFor(score).rank, title: script.titles[i]
  }));
  let headline = judge.label + "審査結果";
  let winner = -1;
  if (duel) {
    if (scores[0] !== scores[1]) winner = scores[0] > scores[1] ? 0 : 1;
    headline = winner === -1 ? "引き分け！" : (winner + 1) + "人目の勝利！";
  } else if (secret === "creator") headline = "緊急・製作者登場！";
  else if (secret === "studio") headline = "放送終了後の楽屋";

  return {
    mode, players, duel, judge, headline, winner, line: script.line,
    take: take.picks ? take : { legacy: script.index }, special: Boolean(secret), named: Boolean(names.length)
  };
}

// 前の結果について覚えるのは台詞と称号だけ。共有のプレビューや復元は抽選を消費しない。
let previous;
export function remember(result) {
  previous = { titles: result.players.map(player => player.title), line: result.line };
}

function record(mode, scores, names) {
  const take = writer.select({ mode, scores, previous });
  const result = describe(mode, scores, names, take);
  remember(result);
  return result;
}

export function assess(mode, names) {
  return record(mode, names.map(name => scoreFor(mode, name)), names);
}

export function retake(result) {
  const names = result.named ? result.players.map(p => p.name) : [];
  return record(result.mode, result.players.map(p => p.score), names);
}

export function shareData(result, include, page) {
  const { mode, players, duel, take } = result;
  const scores = players.map(p => p.score);
  const names = include && result.named ? players.map(p => p.name) : [];
  const preview = describe(mode, scores, names, take);
  const url = new URL(page);
  url.search = "";
  const params = new URLSearchParams({ v2: mode, score: scores.join(",") });
  if (take.picks) {
    params.set("take", take.picks.map(p => p.group + "." + p.title).join(","));
    params.set("line", take.line);
  } else if (!names.length) params.set("line", String(take.legacy));
  names.forEach(name => params.append("name", name));
  url.hash = params.toString();
  const summary = preview.players.map(p =>
    (preview.named ? p.name + "さん " : "") + p.score + "%「" + p.title + "」"
  ).join(" vs ");
  const message = summary + "\n" + preview.line;
  const full = (duel ? "モテ度対決！ " : "モテ度は… ") + message + "\n#名前モテ診断 #モテ度TV";
  // 長い名前の対決では、点数・称号・実況を優先して見出しとタグを省く。
  const text = characters(full).length > 126 ? message : full;
  return { url: url.href, text, preview };
}

export function readShare(hash) {
  if (!hash.startsWith("#v2=") || hash.length > 7000) return null;
  const params = new URLSearchParams(hash.slice(1));
  const mode = params.get("v2");
  const raw = params.get("score");
  if (!Object.hasOwn(judges, mode) || !/^-?\d{1,3}(,\d{1,3})?$/.test(raw)) return null;
  const scores = raw.split(",").map(Number);
  if (mode === "normal") {
    if (scores.some(n => n < 0 || n > 100)) return null;
  } else if (scores.length !== 1 || scores[0] !== judges[mode].score) return null;
  const inputs = params.getAll("name").map(inspect);
  if (inputs.length && (inputs.length !== scores.length ||
      inputs.some((p, i) => p.error || scoreFor(mode, p.name) !== scores[i]))) return null;
  const names = inputs.map(p => p.name);
  const line = params.get("line");
  if (!params.has("take")) {
    const legacy = /^\d$/.test(line) ? Number(line) : 0;
    return describe(mode, scores, names, { legacy });
  }

  const rawTake = params.get("take").split(",");
  if (!/^[1-9]\d*$/.test(line) || rawTake.some(t => !/^[a-z0-9]+\.[1-9]\d*$/.test(t))) return null;
  const picks = rawTake.map(t => {
    const [group, title] = t.split(".");
    return { group, title };
  });
  return describe(mode, scores, names, { picks, line });
}
