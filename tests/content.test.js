import test from "node:test";
import assert from "node:assert/strict";
import { assess, retake, readShare, shareData, remember } from "../js/game.js";
import { catalog, rankFor, broadcastFor } from "../js/content/catalog.js";
import { appeals } from "../js/content/appeals.js";
import { commentary } from "../js/content/duel.js";
import { createWriter } from "../js/writer.js";

const origin = "https://example.test/motedo-shindan/";
const modes = Object.keys(catalog);
const rankLimits = [
  [100, "SS"], [91, "S"], [81, "A+"], [71, "A"], [61, "B+"], [51, "B"],
  [41, "C+"], [31, "C"], [21, "D"], [11, "E"], [1, "F"], [0, "幻"]
];

test("各モードに300台詞・100称号・50返答以上。対決も含め文面とIDを点検", () => {
  const texts = new Set();
  const categories = new Set();
  function check(pool, limit) {
    const entries = Object.entries(pool);
    assert.ok(entries.length >= 4);
    for (const [key, text] of entries) {
      assert.match(key, /^[1-9]\d*$/);
      assert.ok(text.trim() && text.length <= limit, text);
      const normalized = text.normalize("NFKC").replace(/[\p{P}\s]/gu, "");
      assert.ok(!texts.has(normalized), "重複 " + text);
      texts.add(normalized);
    }
    return entries.length;
  }
  for (const [mode, groups] of Object.entries(catalog)) {
    let lines = 0, titles = 0;
    for (const group of groups) {
      assert.match(group.id, /^[a-z0-9]+$/);
      assert.ok(!categories.has(group.id));
      categories.add(group.id);
      lines += check(group.lines, 50);
      titles += check(group.titles, 14);
    }
    assert.ok(lines >= 300 && titles >= 100);
    assert.ok(check(appeals[mode], 60) >= 50);
  }
  for (const group of commentary) check(group.lines, 50);
  check(appeals.duel, 60);
  assert.ok(texts.size >= 1415);
});

test("どの得点もVer.2.0と同じランクで、同じ帯から台詞と称号を選ぶ", () => {
  const writer = createWriter();
  for (let score = 0; score <= 100; score++) {
    const [min, rank] = rankLimits.find(([limit]) => score >= limit);
    const band = rankFor(score);
    assert.equal(band.min, min);
    assert.equal(band.rank, rank);
    const take = writer.select({ mode: "normal", scores: [score] });
    assert.equal(take.picks[0].group, band.id);
    assert.ok(band.titles[take.picks[0].title]);
    assert.ok(band.lines[take.line]);
  }
});

test("各ランク・各モードを二巡し、全候補が出て一巡の境界でも連続しない", () => {
  for (const mode of modes) {
    for (const band of mode === "normal" ? catalog.normal : [null]) {
      const groups = band ? [band] : catalog[mode];
      const count = type => groups.reduce((total, group) => total + Object.keys(group[type]).length, 0);
      const writer = createWriter();
      let lastLine, lastTitle;
      const lines = new Set(), titles = new Set();
      for (let i = 0; i < count("lines") * 2; i++) {
        const take = writer.select({ mode, scores: [band?.min ?? (mode === "praise" ? 120 : -120)] });
        const group = groups.find(g => g.id === take.picks[0].group);
        const line = group.lines[take.line];
        const title = group.titles[take.picks[0].title];
        assert.notEqual(line, lastLine);
        assert.notEqual(title, lastTitle);
        lastLine = line;
        lastTitle = title;
        if (i < count("lines")) lines.add(line);
        if (i < count("titles")) titles.add(title);
      }
      assert.equal(lines.size, count("lines"));
      assert.equal(titles.size, count("titles"));
    }
  }
});

test("返答は全候補を使い、乱数が偏っても連続しない", () => {
  for (const value of [0, .999999]) {
    const writer = createWriter(() => value);
    for (const mode of [...modes, "duel"]) {
      const pool = Object.values(appeals[mode]);
      const next = () => writer.respond({ mode, duel: mode === "duel" });
      const replies = pool.map(next);
      assert.deepEqual(new Set(replies), new Set(pool));
      assert.notEqual(next(), replies.at(-1));
    }
  }
});

test("モテ度対決は点差ごとの実況。同ランク同士にも別々の称号を配る", () => {
  for (const [gap, name] of [[0,"tie"],[1,"photo"],[2,"close"],[9,"close"],[10,"lead"],[39,"lead"],[40,"wide"],[100,"wide"]]) {
    const scores = [100 - gap, 100];
    const group = broadcastFor(scores);
    assert.equal(group.id, name);
    assert.equal(broadcastFor([...scores].reverse()), group);
    const writer = createWriter();
    const drawn = Object.keys(group.lines).map(() => writer.select({ mode:"normal", scores }).line);
    assert.equal(new Set(drawn).size, drawn.length);
  }
  let result = assess("normal", ["ソラ","ｿﾗ"]);
  for (let i = 0; i < 100; i++) {
    const before = result;
    result = retake(before);
    assert.equal(result.winner, -1);
    assert.notEqual(result.line, before.line);
    assert.equal(new Set([...result.players,...before.players].map(p => p.title)).size, 4);
  }
});

test("同じ名前での再診断・別テイク・共有URL・再共有で点と台本の関係を維持", () => {
  for (const mode of modes) {
    for (const names of [["たくぼ"], ["さくら"], ...(mode === "normal" ? [["ミナト","ソラ"]] : [])]) {
      let result = assess(mode, names);
      for (let i = 0; i < 60; i++) {
        const last = result;
        result = i % 2 ? assess(mode, names) : retake(last);
        assert.notEqual(result.line, last.line);
        result.players.forEach((p,j) => {
          assert.equal(p.score, last.players[j].score);
          assert.notEqual(p.title, last.players[j].title);
        });
        for (const include of [true,false]) {
          const data = shareData(result, include, origin);
          const restored = readShare(new URL(data.url).hash);
          assert.deepEqual(restored, data.preview);
          assert.equal(restored.line, result.line);
          assert.ok(data.text.includes(result.line));
          for (const p of result.players) assert.ok(data.text.includes(p.title));
          assert.equal(shareData(restored, include, origin).url, data.url);
          remember(restored);
        }
      }
    }
  }
});

test("旧URLを復元し、新規URLの存在しない台本・不一致な点数・他ランクへのすり替えを拒む", () => {
  assert.equal(readShare("#v2=normal&score=91&line=1").players[0].title, "歩く恋愛特番");
  assert.match(readShare("#v2=normal&score=91&name=ミナト").line, /カメラさん/);
  assert.match(readShare("#v2=insult&score=-120&line=4").line, /機嫌/);
  assert.equal(readShare("#v2=normal&score=91,41").winner, 0);
  for (const suffix of ["take=ss.1&line=1","take=s.0&line=1","take=s.1&line=999",
    "take=s.1&line=__proto__","take=s.1&line=1&name=ソラ","take=s.1,c.1&line=1","take=s.1"]) {
    assert.equal(readShare("#v2=normal&score=91&" + suffix), null);
  }
});
