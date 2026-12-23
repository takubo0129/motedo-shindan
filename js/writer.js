import { catalog, rankFor, broadcastFor } from "./content/catalog.js";
import { appeals } from "./content/appeals.js";

// 台本の候補ごとに未使用の番号だけを保持する。名前・採点キーは渡さない。
export function createWriter(random = Math.random) {
  const decks = new WeakMap();

  function draw(pool, avoid = []) {
    const deck = decks.get(pool) ?? { remaining: [], recent: [] };
    const ids = Object.keys(pool);
    if (!deck.remaining.length) deck.remaining = ids.slice();
    // 同点対決でも前回の二人分がすぐ入れ替わって戻らないようにする。
    const usable = id => !avoid.includes(pool[id]);
    let choices = deck.remaining.filter(id => !deck.recent.includes(id) && usable(id));
    if (!choices.length) choices = deck.remaining.filter(usable);
    // 外部から開いた結果が最後の未使用候補だった場合も、目の前の台詞は引かない。
    if (!choices.length) choices = ids.filter(usable);
    const id = choices[Math.floor(random() * choices.length)];
    deck.remaining = deck.remaining.filter(item => item !== id);
    deck.recent = [id, ...deck.recent].slice(0, Math.min(2, ids.length - 1));
    decks.set(pool, deck);
    return id;
  }

  // 返すのは共有可能な台本の参照。実際の文章への変換は復元時と共通。
  function select({ mode, scores, previous }) {
    const groups = scores.map(score => mode === "normal"
      ? rankFor(score) : catalog[mode][draw(catalog[mode])]);
    const used = [...(previous?.titles ?? [])];
    const picks = groups.map(group => {
      const title = draw(group.titles, used);
      used.push(group.titles[title]);
      return { group: group.id, title };
    });
    const script = scores.length === 2 ? broadcastFor(scores) : groups[0];
    return { picks, line: draw(script.lines, [previous?.line]) };
  }

  function respond({ mode, duel }) {
    const pool = appeals[duel ? "duel" : mode];
    return pool[draw(pool)];
  }

  return { select, respond };
}

export const writer = createWriter();
