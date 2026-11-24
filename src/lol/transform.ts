// Turns a match-v5 timeline into double-entry transactions.
//
// This module is pure: no database, no network. It returns accounts keyed by
// stable strings (e.g. "P3:WALLET") and transactions that reference those
// keys, so a separate importer can create the rows and map keys to IDs.
//
// Gold the timeline attributes explicitly (kill bounties, objective bounties)
// is booked from events. Everything else (minions, jungle camps, passive gold,
// assists, plates) is found by reconciliation: at each one-minute frame, the
// growth in Riot's `totalGold` that events don't explain is booked to
// INCOME_UNATTRIBUTED. Then the ledger's wallet balance is compared against
// Riot's `currentGold`; any difference means a transform bug or a wrong price.

import { accountType, entryDirection } from "../types.js";
import type { ItemCatalog } from "./items.js";
import type {
  ChampionKillEvent,
  ItemEvent,
  ItemUndoEvent,
  ObjectiveKillEvent,
  RiotEvent,
  RiotTimeline,
} from "./riotTypes.js";

type AccountTypeValue = (typeof accountType)[keyof typeof accountType];
type Direction = (typeof entryDirection)[keyof typeof entryDirection];

export type AccountRole =
  | "WALLET"
  | "INVENTORY"
  | "INCOME_KILLS"
  | "INCOME_OBJECTIVES"
  | "INCOME_UNATTRIBUTED"
  | "LOSS_ITEM_SALES"
  | "EXPENSE_CONSUMED";

const ROLES: Record<AccountRole, { name: string; type: AccountTypeValue }> = {
  WALLET: { name: "Wallet", type: accountType.Asset },
  INVENTORY: { name: "Inventory", type: accountType.Asset },
  INCOME_KILLS: { name: "Income: Kills", type: accountType.Revenue },
  INCOME_OBJECTIVES: { name: "Income: Objectives", type: accountType.Revenue },
  INCOME_UNATTRIBUTED: {
    name: "Income: Unattributed",
    type: accountType.Revenue,
  },
  LOSS_ITEM_SALES: { name: "Loss: Item Sales", type: accountType.Expense },
  EXPENSE_CONSUMED: { name: "Expense: Consumed", type: accountType.Expense },
};

/** Equity account that issues every player's starting gold. */
export const MINT_KEY = "MINT";

export function accountKey(participantId: number, role: AccountRole): string {
  return `P${participantId}:${role}`;
}

export type LedgerAccountSpec = {
  key: string;
  name: string;
  type: AccountTypeValue;
  participantId: number | null;
};

export type LedgerPosting = {
  accountKey: string;
  amount: number;
  direction: Direction;
};

export type LedgerTransaction = {
  eventType: string;
  timestampMs: number;
  description: string;
  postings: LedgerPosting[];
  /** Index of the transaction this one reverses (ITEM_UNDO). */
  reverses?: number;
};

export type FrameCheck = {
  timestampMs: number;
  participantId: number;
  ledgerWallet: number;
  riotCurrentGold: number;
  /** ledgerWallet - riotCurrentGold. Zero means the ledger reconciles. */
  diff: number;
};

export type MatchLedger = {
  matchId: string;
  accounts: LedgerAccountSpec[];
  transactions: LedgerTransaction[];
  checks: FrameCheck[];
  warnings: string[];
};

type UndoRecord =
  | {
      kind: "purchase";
      itemId: number;
      consumed: number[];
      txIndex: number | null;
    }
  | { kind: "sale"; itemId: number; txIndex: number | null };

// At equal timestamps, process purchases before ITEM_DESTROYED so the
// destroyed events for recipe components can be matched to the purchase.
const EVENT_PRIORITY: Record<string, number> = {
  ITEM_PURCHASED: 0,
  ITEM_DESTROYED: 2,
};

export function timelineToLedger(
  timeline: RiotTimeline,
  items: ItemCatalog,
): MatchLedger {
  const frames = timeline.info.frames;
  if (frames.length === 0) {
    throw new Error(`Timeline ${timeline.metadata.matchId} has no frames`);
  }

  const participantIds = Object.values(frames[0].participantFrames)
    .map((frame) => frame.participantId)
    .sort((a, b) => a - b);

  const accounts: LedgerAccountSpec[] = [
    { key: MINT_KEY, name: "Mint", type: accountType.Equity, participantId: null },
  ];
  for (const participantId of participantIds) {
    for (const [role, spec] of Object.entries(ROLES)) {
      accounts.push({
        key: accountKey(participantId, role as AccountRole),
        name: `P${participantId} ${spec.name}`,
        type: spec.type,
        participantId,
      });
    }
  }
  const knownParticipants = new Set(participantIds);

  const transactions: LedgerTransaction[] = [];
  const checks: FrameCheck[] = [];
  const warnings: string[] = [];

  // Signed balances: debits positive, credits negative.
  const balances = new Map<string, number>();
  const inventories = new Map<number, number[]>();
  const undoStacks = new Map<number, UndoRecord[]>();
  // Components consumed by a recipe, waiting for their ITEM_DESTROYED event.
  const pendingDestroyed = new Map<number, number[]>();
  for (const participantId of participantIds) {
    inventories.set(participantId, []);
    undoStacks.set(participantId, []);
    pendingDestroyed.set(participantId, []);
  }

  function emit(transaction: LedgerTransaction): number | null {
    const postings = transaction.postings.filter((p) => p.amount !== 0);
    if (postings.length === 0) return null;

    let net = 0;
    for (const posting of postings) {
      if (posting.amount < 0) {
        throw new Error(`Negative posting amount in "${transaction.description}"`);
      }
      net += posting.direction === entryDirection.Debit ? posting.amount : -posting.amount;
    }
    if (net !== 0) {
      throw new Error(`Unbalanced transaction "${transaction.description}"`);
    }

    for (const posting of postings) {
      const signed =
        posting.direction === entryDirection.Debit ? posting.amount : -posting.amount;
      balances.set(posting.accountKey, (balances.get(posting.accountKey) ?? 0) + signed);
    }
    transactions.push({ ...transaction, postings });
    return transactions.length - 1;
  }

  const debit = (key: string, amount: number): LedgerPosting => ({
    accountKey: key,
    amount,
    direction: entryDirection.Debit,
  });
  const credit = (key: string, amount: number): LedgerPosting => ({
    accountKey: key,
    amount,
    direction: entryDirection.Credit,
  });

  function removeOne(list: number[], value: number): boolean {
    const index = list.indexOf(value);
    if (index === -1) return false;
    list.splice(index, 1);
    return true;
  }

  // The shop uses components you already own, recursing into sub-components
  // when you don't own a component outright.
  function consumeComponents(inventory: number[], itemId: number): number[] {
    const consumed: number[] = [];
    for (const componentId of items.get(itemId)?.from ?? []) {
      if (removeOne(inventory, componentId)) {
        consumed.push(componentId);
      } else {
        consumed.push(...consumeComponents(inventory, componentId));
      }
    }
    return consumed;
  }

  function price(itemId: number, timestamp: number) {
    const item = items.get(itemId);
    if (!item) warnings.push(`Unknown item ${itemId} at ${timestamp}ms`);
    return item;
  }

  function handleEvent(event: RiotEvent, attributed: Map<number, number>) {
    switch (event.type) {
      case "CHAMPION_KILL": {
        const kill = event as unknown as ChampionKillEvent;
        if (!knownParticipants.has(kill.killerId)) return;
        const gold = kill.bounty + (kill.shutdownBounty ?? 0);
        emit({
          eventType: kill.type,
          timestampMs: kill.timestamp,
          description: `P${kill.killerId} killed P${kill.victimId} (+${gold}g)`,
          postings: [
            debit(accountKey(kill.killerId, "WALLET"), gold),
            credit(accountKey(kill.killerId, "INCOME_KILLS"), gold),
          ],
        });
        attributed.set(kill.killerId, (attributed.get(kill.killerId) ?? 0) + gold);
        return;
      }

      case "BUILDING_KILL":
      case "ELITE_MONSTER_KILL": {
        const objective = event as unknown as ObjectiveKillEvent;
        const gold = objective.bounty ?? 0;
        if (!knownParticipants.has(objective.killerId) || gold === 0) return;
        emit({
          eventType: objective.type,
          timestampMs: objective.timestamp,
          description: `P${objective.killerId} took an objective (+${gold}g)`,
          postings: [
            debit(accountKey(objective.killerId, "WALLET"), gold),
            credit(accountKey(objective.killerId, "INCOME_OBJECTIVES"), gold),
          ],
        });
        attributed.set(
          objective.killerId,
          (attributed.get(objective.killerId) ?? 0) + gold,
        );
        return;
      }

      case "ITEM_PURCHASED": {
        const purchase = event as unknown as ItemEvent;
        const pid = purchase.participantId;
        const item = price(purchase.itemId, purchase.timestamp);
        if (!item || !knownParticipants.has(pid)) return;

        const inventory = inventories.get(pid)!;
        const consumed = consumeComponents(inventory, purchase.itemId);
        const componentValue = consumed.reduce(
          (sum, id) => sum + (items.get(id)?.total ?? 0),
          0,
        );
        const cash = item.total - componentValue;
        inventory.push(purchase.itemId);
        pendingDestroyed.get(pid)!.push(...consumed);

        // Inventory is carried at full item price, so it grows by the cash
        // paid: the consumed components' value is already in it.
        const txIndex = emit({
          eventType: purchase.type,
          timestampMs: purchase.timestamp,
          description: `P${pid} bought item ${purchase.itemId} (-${cash}g)`,
          postings: [
            debit(accountKey(pid, "INVENTORY"), cash),
            credit(accountKey(pid, "WALLET"), cash),
          ],
        });
        undoStacks
          .get(pid)!
          .push({ kind: "purchase", itemId: purchase.itemId, consumed, txIndex });
        return;
      }

      case "ITEM_SOLD": {
        const sale = event as unknown as ItemEvent;
        const pid = sale.participantId;
        const item = price(sale.itemId, sale.timestamp);
        if (!item || !knownParticipants.has(pid)) return;

        if (!removeOne(inventories.get(pid)!, sale.itemId)) {
          warnings.push(`P${pid} sold item ${sale.itemId} not in inventory at ${sale.timestamp}ms`);
        }
        const txIndex = emit({
          eventType: sale.type,
          timestampMs: sale.timestamp,
          description: `P${pid} sold item ${sale.itemId} (+${item.sell}g)`,
          postings: [
            debit(accountKey(pid, "WALLET"), item.sell),
            debit(accountKey(pid, "LOSS_ITEM_SALES"), item.total - item.sell),
            credit(accountKey(pid, "INVENTORY"), item.total),
          ],
        });
        undoStacks.get(pid)!.push({ kind: "sale", itemId: sale.itemId, txIndex });
        return;
      }

      case "ITEM_DESTROYED": {
        const destroyed = event as unknown as ItemEvent;
        const pid = destroyed.participantId;
        if (!knownParticipants.has(pid)) return;
        // Recipe components were already removed when the purchase was booked.
        if (removeOne(pendingDestroyed.get(pid)!, destroyed.itemId)) return;
        // Otherwise it was used up (potion, consumable) and is written off.
        if (!removeOne(inventories.get(pid)!, destroyed.itemId)) return;
        const value = items.get(destroyed.itemId)?.total ?? 0;
        emit({
          eventType: destroyed.type,
          timestampMs: destroyed.timestamp,
          description: `P${pid} used up item ${destroyed.itemId}`,
          postings: [
            debit(accountKey(pid, "EXPENSE_CONSUMED"), value),
            credit(accountKey(pid, "INVENTORY"), value),
          ],
        });
        return;
      }

      case "ITEM_UNDO": {
        const undo = event as unknown as ItemUndoEvent;
        const pid = undo.participantId;
        if (!knownParticipants.has(pid)) return;
        const stack = undoStacks.get(pid)!;
        const index = stack.findLastIndex((record) =>
          record.kind === "purchase"
            ? record.itemId === undo.beforeId
            : record.itemId === undo.afterId,
        );
        if (index === -1) {
          warnings.push(`P${pid} undo at ${undo.timestamp}ms matched nothing`);
          return;
        }
        const [record] = stack.splice(index, 1);
        const inventory = inventories.get(pid)!;
        if (record.kind === "purchase") {
          removeOne(inventory, record.itemId);
          inventory.push(...record.consumed);
        } else {
          inventory.push(record.itemId);
        }

        if (record.txIndex === null) return;
        const original = transactions[record.txIndex];
        emit({
          eventType: undo.type,
          timestampMs: undo.timestamp,
          description: `P${pid} undid: ${original.description}`,
          reverses: record.txIndex,
          postings: original.postings.map((posting) => ({
            ...posting,
            direction:
              posting.direction === entryDirection.Debit
                ? entryDirection.Credit
                : entryDirection.Debit,
          })),
        });
        return;
      }
    }
  }

  // Opening balances: whatever gold the first frame says each player has.
  const previousTotal = new Map<number, number>();
  for (const participantId of participantIds) {
    const opening = frames[0].participantFrames[String(participantId)].totalGold;
    previousTotal.set(participantId, opening);
    emit({
      eventType: "OPENING_BALANCE",
      timestampMs: frames[0].timestamp,
      description: `P${participantId} starting gold (${opening}g)`,
      postings: [
        debit(accountKey(participantId, "WALLET"), opening),
        credit(MINT_KEY, opening),
      ],
    });
  }

  const events = frames
    .flatMap((frame) => frame.events)
    .map((event, order) => ({ event, order }))
    .sort(
      (a, b) =>
        a.event.timestamp - b.event.timestamp ||
        (EVENT_PRIORITY[a.event.type] ?? 1) - (EVENT_PRIORITY[b.event.type] ?? 1) ||
        a.order - b.order,
    )
    .map(({ event }) => event);

  let next = 0;
  for (const frame of frames.slice(1)) {
    const attributed = new Map<number, number>();
    while (next < events.length && events[next].timestamp <= frame.timestamp) {
      handleEvent(events[next], attributed);
      next++;
    }

    for (const participantId of participantIds) {
      const snapshot = frame.participantFrames[String(participantId)];
      const gap =
        snapshot.totalGold -
        previousTotal.get(participantId)! -
        (attributed.get(participantId) ?? 0);
      previousTotal.set(participantId, snapshot.totalGold);

      const wallet = accountKey(participantId, "WALLET");
      const income = accountKey(participantId, "INCOME_UNATTRIBUTED");
      emit({
        eventType: "UNATTRIBUTED_INCOME",
        timestampMs: frame.timestamp,
        description: `P${participantId} unattributed gold (${gap >= 0 ? "+" : ""}${gap}g)`,
        // A negative gap means events ran ahead of the snapshot; book it back.
        postings:
          gap >= 0
            ? [debit(wallet, gap), credit(income, gap)]
            : [debit(income, -gap), credit(wallet, -gap)],
      });

      const ledgerWallet = balances.get(wallet) ?? 0;
      checks.push({
        timestampMs: frame.timestamp,
        participantId,
        ledgerWallet,
        riotCurrentGold: snapshot.currentGold,
        diff: ledgerWallet - snapshot.currentGold,
      });
    }
  }

  // Events after the last frame (e.g. GAME_END) have no snapshot to reconcile.
  while (next < events.length) handleEvent(events[next++], new Map());

  return {
    matchId: timeline.metadata.matchId,
    accounts,
    transactions,
    checks,
    warnings,
  };
}
