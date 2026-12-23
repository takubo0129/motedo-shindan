import test from "node:test";
import assert from "node:assert/strict";
import { assess, inspect, readShare, shareData } from "../js/game.js";

const page = "https://example.test/motedo-shindan/?private=secret#old";
const read = url => readShare(new URL(url).hash);

test("NFKC、空白、英字の大文字小文字を採点前に正規化する", () => {
  for (const [a, b] of [[" Ｍ ｏＴＥ　", "mote"], ["ﾀｸﾎﾞ", "タクボ"], ["は\u3099ら", "ばら"]]) {
    assert.equal(inspect(a).key, inspect(b).key);
    assert.deepEqual(assess("normal", [a]).players[0].score, assess("normal", [b]).players[0].score);
  }
  assert.equal(assess("normal", ["ミナト"]).players[0].score, 91);
});

test("空文字・不可視文字・長すぎる名前を拒み、絵文字や記号は受け入れる", () => {
  for (const raw of ["", "　 \n", "\u200b\u200d", "\u202e", "a".repeat(21), "a".repeat(400)]) {
    assert.ok(inspect(raw).error);
  }
  assert.equal(inspect("👩‍🎤".repeat(20)).count, 20);
  for (const raw of ["<&+%>", "🍙", "李", "Zoë", "さくら さく"]) assert.equal(inspect(raw).error, "");
});

test("0〜100点すべてにランクと称号とコメントがある", () => {
  const scores = new Set();
  for (let n = 0; n < 2000; n++) {
    const result = assess("normal", ["名前" + n]);
    const [{ score, rank, title }] = result.players;
    assert.ok(rank && title && result.line);
    assert.ok(score >= 0 && score <= 100 && Number.isInteger(score));
    scores.add(score);
  }
  assert.equal(scores.size, 101);
});

test("両極端の得点、専用演出、対決の順序と同点", () => {
  assert.equal(assess("praise", ["A"]).players[0].score, 120);
  assert.equal(assess("insult", ["B"]).players[0].score, -120);
  assert.equal(assess("normal", ["Ｔａｋｕｂｏ"]).special, true);
  assert.equal(assess("normal", ["A", "ａ"]).winner, -1);
  assert.equal(assess("normal", ["ミナト", "ソラ"]).winner, 0);
  assert.equal(assess("normal", ["ソラ", "ミナト"]).winner, 1);
});

test("匿名URLには個人名や前のクエリを含めず、同じ診断を復元できる", () => {
  for (const mode of ["normal", "praise", "insult"]) {
    const result = assess(mode, ["赤坂 &?+🐈"]);
    const data = shareData(result, false, page);
    assert.doesNotMatch(JSON.stringify(data) + decodeURIComponent(data.url), /赤坂|secret|#old/);
    assert.equal(read(data.url).line, result.line);
    assert.equal(read(data.url).players[0].score, result.players[0].score);
    assert.equal(read(data.url).named, false);
    const named = shareData(result, true, page);
    assert.deepEqual(read(named.url), result);
  }
  const hidden = assess("normal", ["たくぼ"]);
  const anon = read(shareData(hidden, false, page).url);
  assert.equal(anon.special, false);
  assert.notEqual(anon.headline, hidden.headline);
  assert.equal(anon.line, hidden.line);
  assert.doesNotMatch(anon.line, /製作者登場/);

  // Ver.2.0では専用台詞そのものが名前のヒントなので匿名化時に取り除く。
  const legacy = readShare("#v2=normal&score=88&name=たくぼ");
  assert.ok(legacy.special);
  const masked = read(shareData(legacy, false, page).url);
  assert.equal(masked.special, false);
  assert.notEqual(masked.line, legacy.line);
});

test("対決はふたりとも匿名、または明示的にふたりを掲載", () => {
  const result = assess("normal", ["一人目", "二人目"]);
  const anon = shareData(result, false, page);
  assert.doesNotMatch(JSON.stringify(anon) + decodeURIComponent(anon.url), /一人目|二人目/);
  assert.equal(read(anon.url).winner, result.winner);
  assert.deepEqual(read(shareData(result, true, page).url), result);
});

test("共有データの不正なモード、人数、スコアを拒む", () => {
  for (const hash of ["#v2=__proto__&score=7", "#v2=normal&score=101",
    "#v2=insult&score=120", "#v2=praise&score=120,120", "#v2=normal&score=1,2,3",
    "#v2=normal&score=1,2&name=A", "#v2=normal&score=90&name=%20", "#v2=normal&score="]) {
    assert.equal(readShare(hash), null);
  }
});
