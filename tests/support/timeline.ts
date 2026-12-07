// A hand-built two-player timeline shared by the transform and importer tests.
// Each frame's gold is what Riot would report if the events were real, so the
// ledger reconciles to zero at every frame.

import type { ItemCatalog } from "../../src/lol/items.js";
import type { RiotFrame, RiotTimeline } from "../../src/lol/riotTypes.js";

export const LONG_SWORD = 1036;
export const CAULFIELDS = 3133; // Long Sword + Long Sword + 400g
export const POTION = 2003;
export const DORANS_BLADE = 1055;

export const items: ItemCatalog = new Map([
  [LONG_SWORD, { total: 350, sell: 245, from: [] }],
  [CAULFIELDS, { total: 1100, sell: 770, from: [LONG_SWORD, LONG_SWORD] }],
  [POTION, { total: 50, sell: 20, from: [] }],
  [DORANS_BLADE, { total: 450, sell: 180, from: [] }],
]);

function frame(
  timestamp: number,
  gold: Record<number, [current: number, total: number]>,
  events: RiotFrame["events"] = [],
): RiotFrame {
  const participantFrames: RiotFrame["participantFrames"] = {};
  for (const [id, [currentGold, totalGold]] of Object.entries(gold)) {
    participantFrames[id] = { participantId: Number(id), currentGold, totalGold };
  }
  return { timestamp, participantFrames, events };
}

const buy = (timestamp: number, participantId: number, itemId: number) => ({
  type: "ITEM_PURCHASED", timestamp, participantId, itemId,
});

export function buildTimeline(matchId = "NA1_TEST"): RiotTimeline {
  return {
    metadata: { matchId, participants: ["p1", "p2"] },
    info: {
      frameInterval: 60000,
      frames: [
        frame(0, { 1: [500, 500], 2: [500, 500] }),
        frame(60000, { 1: [0, 500], 2: [100, 500] }, [
          buy(5000, 1, DORANS_BLADE),
          buy(6000, 1, POTION),
          buy(5000, 2, LONG_SWORD),
          buy(7000, 2, LONG_SWORD),
          { type: "ITEM_UNDO", timestamp: 8000, participantId: 2, beforeId: LONG_SWORD, afterId: 0, goldGain: 350 },
          buy(9000, 2, POTION),
        ]),
        frame(120000, { 1: [500, 1000], 2: [750, 1150] }, [
          { type: "CHAMPION_KILL", timestamp: 90000, killerId: 1, victimId: 2, bounty: 300, shutdownBounty: 0 },
          { type: "ITEM_DESTROYED", timestamp: 100000, participantId: 2, itemId: POTION },
        ]),
        frame(180000, { 1: [780, 1100], 2: [0, 1150] }, [
          buy(130000, 2, LONG_SWORD),
          // Riot reports the consumed components as destroyed alongside the purchase.
          { type: "ITEM_DESTROYED", timestamp: 131000, participantId: 2, itemId: LONG_SWORD },
          { type: "ITEM_DESTROYED", timestamp: 131000, participantId: 2, itemId: LONG_SWORD },
          buy(131000, 2, CAULFIELDS),
          { type: "ITEM_SOLD", timestamp: 140000, participantId: 1, itemId: DORANS_BLADE },
        ]),
      ],
    },
  };
}
