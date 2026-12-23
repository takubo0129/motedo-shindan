import { judges, ranks } from "./script.js";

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

export function assess(mode, names) {
  const scores = names.map(name => {
    if (mode === "praise") return 120;
    if (mode === "insult") return -120;
    return points(inspect(name).key);
  });
  return describe(mode, scores, names);
}

function describe(mode, scores, names = [], lineIndex = 0) {
  const duel = scores.length === 2;
  const judge = judges[mode];
  const verdicts = scores.map(score => judge.lines ? judge : ranks.find(item => score >= item.min));
  const players = scores.map((score, i) => {
    const { rank, title } = verdicts[i];
    const name = names[i] || (duel ? (i + 1) + "人目" : "ゲスト");
    return { name, score, rank, title };
  });
  let headline = judge.label + "審査結果";
  let line;
  let winner = -1;
  let special = false;

  if (duel) {
    const gap = Math.abs(scores[0] - scores[1]);
    if (gap === 0) {
      headline = "引き分け！";
      line = "ぴったり同点！ トロフィーはひとつなので、月・水・金と火・木・土で。日曜は製作者に貸して。";
    } else {
      winner = scores[0] > scores[1] ? 0 : 1;
      headline = (winner + 1) + "人目の勝利！";
      if (gap === 1) line = "わずか1%差！ 判定写真の端に、製作者の指がちょっと写り込んでいます。";
      else if (gap < 10) line = "その差" + gap + "%！ 決め手は、名前を呼んだときの審査員のまばたきの回数です。";
      else if (gap < 40) line = gap + "%差で決着！ なお、ふたりの名前を並べたら相合い傘が描きやすかったです。";
      else line = "まさかの" + gap + "%差！ 得点板を傾けた犯人を捜しています。製作者、ちょっと楽屋まで。";
    }
  } else {
    const key = names.length ? inspect(names[0]).key : "";
    const { lines } = verdicts[0];
    if (key) lineIndex = points(key + "！") % lines.length;
    line = lines[lineIndex] || lines[0];
    if (["takubo", "takubo0129", "たくぼ", "タクボ"].includes(key)) {
      headline = "緊急・製作者登場！";
      line = "あっ、製作者だ！ 自分の名前だけ高得点にするボタン、昨日スタッフが外しておきました。";
      special = true;
    } else if (key === "モテ度tv" || key === "もてび") {
      headline = "放送終了後の楽屋";
      line = "シーッ！ 審査員が着ぐるみを脱いでいます。中からひとまわり小さい審査員が出てきました。";
      special = true;
    }
  }
  return { mode, players, duel, judge, headline, winner, line, lineIndex, special, named: names.length > 0 };
}

// 匿名リンクに載せるのはモード、点数、台本番号だけ。名前や採点キーは渡さない。
export function shareData(result, include, page) {
  const { mode, players, duel, special } = result;
  const scores = players.map(p => p.score);
  const named = result.named && include;
  const lineIndex = special ? 0 : result.lineIndex;
  const preview = named ? result : describe(mode, scores, [], lineIndex);
  const url = new URL(page);
  url.search = "";
  const params = new URLSearchParams({ v2: mode, score: scores.join(",") });
  if (named) players.forEach(p => params.append("name", p.name));
  if (!named && !duel) params.set("line", String(lineIndex));
  url.hash = params.toString();
  const summary = preview.players.map(p =>
    (named ? p.name + "さん " : "") + p.score + "%「" + p.title + "」"
  ).join(" vs ");
  const text = (duel ? "モテ度対決！ " : "モテ度は… ") + summary + "\n#名前モテ診断 #モテ度TV";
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
  } else if (scores.length !== 1 || scores[0] !== (mode === "praise" ? 120 : -120)) return null;
  const names = params.getAll("name");
  if (names.length) {
    if (names.length !== scores.length || names.some(n => inspect(n).error)) return null;
    return assess(mode, names.map(n => inspect(n).name));
  }
  const line = params.get("line");
  return describe(mode, scores, [], /^\d$/.test(line) ? Number(line) : 0);
}
