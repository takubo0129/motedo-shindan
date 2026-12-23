import { normal } from "./normal.js";
import { praise } from "./praise.js";
import { insult } from "./insult.js";
import { commentary } from "./duel.js";

export const judges = {
  normal: { label: "ノーマル", name: "モテビ", cue: "客席のトキメキを集計中…" },
  praise: { label: "接待", name: "ホメ星", cue: "満点の上に増築中…", rank: "神", score: 120 },
  insult: { label: "辛辣", name: "デビ辛", cue: "製作者の都合で減点中…", rank: "圏外", score: -120 }
};

export const catalog = { normal, praise, insult };

export function rankFor(score) {
  return normal.find(band => score >= band.min);
}

export function broadcastFor(scores) {
  const gap = Math.abs(scores[0] - scores[1]);
  return commentary.findLast(band => gap >= band.min);
}
