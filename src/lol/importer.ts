// Imports one League of Legends match into the ledger.
//
// importMatch fetches the match from Riot and turns its timeline into
// double-entry transactions with timelineToLedger. saveMatchLedger then writes
// the match, its accounts and every transaction inside one database
// transaction, so an import that fails partway leaves nothing behind.

import { db } from "../prisma/db.js";
import {
  createPostedTransaction,
  createTransactionPostings,
  validateBalancedPostings,
  voidTransaction,
} from "../service/transactions.js";
import type { CreatePostingInput, TransactionClient } from "../types.js";
import { ValidationError } from "../utils/errors.js";
import { getItemCatalog, getMatch, getTimeline } from "./riotClient.js";
import type { RiotTimeline } from "./riotTypes.js";
import {
  timelineToLedger,
  type FrameCheck,
  type LedgerAccountSpec,
  type LedgerTransaction,
  type MatchLedger,
} from "./transform.js";

// Gold is a whole number, so it goes into amount_cents unchanged.
const GOLD_CURRENCY = "GOLD";

export type ImportResult = {
  matchId: string;
  gameVersion: string;
  accounts: number;
  transactions: number;
  /** Frames where the ledger's wallet differs from Riot's currentGold. */
  mismatches: FrameCheck[];
  warnings: string[];
};

export async function importMatch(matchId: string): Promise<ImportResult> {
  // saveMatchLedger checks again inside its transaction; checking here first
  // avoids spending Riot API calls on a match that is already saved.
  if (await isMatchImported(matchId)) {
    throw new ValidationError(`Match ${matchId} has already been imported`);
  }

  const [match, timeline] = await Promise.all([
    getMatch(matchId),
    getTimeline(matchId),
  ]);
  const gameVersion = match.info.gameVersion;
  const ledger = timelineToLedger(timeline, await getItemCatalog(gameVersion));
  await saveMatchLedger(timeline, gameVersion, ledger);

  return {
    matchId: ledger.matchId,
    gameVersion,
    accounts: ledger.accounts.length,
    transactions: ledger.transactions.length,
    mismatches: ledger.checks.filter((check) => check.diff !== 0),
    warnings: ledger.warnings,
  };
}

export async function isMatchImported(matchId: string): Promise<boolean> {
  const match = await db.orm.Match.where({ match_id: matchId })
    .select("match_id")
    .first();
  return match !== null;
}

/**
 * Writes a transformed match in one database transaction: the match with its
 * raw timeline, one account per ledger account, then every transaction in
 * order. Each transaction is checked with validateBalancedPostings before it
 * is written, and any error rolls back the whole match.
 */
export async function saveMatchLedger(
  timeline: RiotTimeline,
  gameVersion: string,
  ledger: MatchLedger,
): Promise<void> {
  await db.transaction(async (tx) => {
    const existing = await tx.orm.Match.where({ match_id: ledger.matchId })
      .select("match_id")
      .first();
    if (existing) {
      throw new ValidationError(
        `Match ${ledger.matchId} has already been imported`,
      );
    }

    await tx.orm.Match.create({
      match_id: ledger.matchId,
      game_version: gameVersion,
      timeline_json: JSON.stringify(timeline),
    });
    const accountIds = await createMatchAccounts(tx, ledger.matchId, ledger.accounts);
    await postLedgerTransactions(tx, ledger.matchId, ledger.transactions, accountIds);
  });
}

/** Creates the match's accounts and maps each key ("P3:WALLET") to its ID. */
async function createMatchAccounts(
  tx: TransactionClient,
  matchId: string,
  accounts: LedgerAccountSpec[],
): Promise<Map<string, string>> {
  const accountIds = new Map<string, string>();
  for (const spec of accounts) {
    const account = await tx.orm.Account.create({
      account_code: spec.key,
      name: spec.name,
      type: spec.type,
      currency: GOLD_CURRENCY,
      match_id: matchId,
      participant_id: spec.participantId,
    });
    accountIds.set(spec.key, account.account_id);
  }
  return accountIds;
}

async function postLedgerTransactions(
  tx: TransactionClient,
  matchId: string,
  transactions: LedgerTransaction[],
  accountIds: Map<string, string>,
): Promise<void> {
  // Database IDs in the same order as `transactions`, so an ITEM_UNDO can
  // find the transaction it reverses by index.
  const transactionIds: string[] = [];

  for (const ledgerTransaction of transactions) {
    const postings: CreatePostingInput[] = ledgerTransaction.postings.map(
      (posting) => {
        const accountId = accountIds.get(posting.accountKey);
        if (!accountId) {
          throw new Error(`No account was created for key ${posting.accountKey}`);
        }
        return {
          accountId,
          amountCents: BigInt(posting.amount),
          direction: posting.direction,
        };
      },
    );
    validateBalancedPostings(postings);

    const created = await createPostedTransaction(tx, ledgerTransaction.description, {
      match_id: matchId,
      game_timestamp_ms: ledgerTransaction.timestampMs,
      event_type: ledgerTransaction.eventType,
    });
    await createTransactionPostings(tx, postings, created.transaction_id);
    transactionIds.push(created.transaction_id);

    // Same rule as reverseTransaction: the reversed original is VOIDED.
    if (ledgerTransaction.reverses !== undefined) {
      await voidTransaction(tx, transactionIds[ledgerTransaction.reverses]);
    }
  }
}
