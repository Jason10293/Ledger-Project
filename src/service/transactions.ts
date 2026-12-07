import { db } from "../prisma/db.js";

import {
  entryDirection,
  transactionStatus,
  CreatePostingInput,
  CreateTransactionInput,
  PostingDirection,
  TransactionClient,
} from "../types.js";

import { NotFoundError, ValidationError } from "../utils/errors.js";
export { db };

/** Extra columns set on transactions imported from a match timeline. */
export type MatchTransactionDetails = {
  match_id: string;
  game_timestamp_ms: number;
  event_type: string;
};

export async function postTransaction(transactionInput: CreateTransactionInput) {
  validateBalancedPostings(transactionInput.postings);

  return db.transaction(async (transactionClient) => {
    const postedTransaction = await createPostedTransaction(
      transactionClient,
      transactionInput.description,
    );

    const createdPostings = await createTransactionPostings(
      transactionClient,
      transactionInput.postings,
      postedTransaction.transaction_id,
    );

    return {
      message: `Posted transaction ${postedTransaction.transaction_id}`,
      createdTransaction: postedTransaction,
      createdPostings,
    };
  });
}

/**
 * Undoes a posted transaction by posting its mirror image. Both stay in the
 * ledger, so history is never rewritten and every balance nets to zero. The
 * original is marked VOIDED, which stops it from being reversed twice.
 */
export async function reverseTransaction(transactionId: string) {
  return db.transaction(async (transactionClient) => {
    const originalTransaction = await getPostedTransaction(
      transactionClient,
      transactionId,
    );
    const originalPostings = await getTransactionPostings(
      transactionClient,
      originalTransaction.transaction_id,
    );

    const reversalTransaction = await createPostedTransaction(
      transactionClient,
      `Reversed Transaction ${originalTransaction.transaction_id}`,
    );

    const reversalPostings = await createTransactionPostings(
      transactionClient,
      originalPostings.map((posting) => ({
        accountId: posting.accountId,
        amountCents: posting.amountCents,
        direction: reversePostingDirection(posting.direction),
      })),
      reversalTransaction.transaction_id,
    );

    await voidTransaction(transactionClient, originalTransaction.transaction_id);

    return {
      message: "Transaction was successfully committed",
      reversedTransaction: reversalTransaction,
      reversedPostings: reversalPostings,
    };
  });
}

export function validateBalancedPostings(postings: CreatePostingInput[]) {
  if (postings.length === 0) {
    throw new ValidationError("A transaction needs at least one posting");
  }

  // Direction carries the sign, so a zero or negative amount is always a bug.
  for (const posting of postings) {
    if (posting.amountCents <= 0n) {
      throw new ValidationError(
        `Posting amounts must be positive, got ${posting.amountCents}`,
      );
    }
  }

  const totalDebits = postings.reduce(
    (total, posting) =>
      total +
      (posting.direction === entryDirection.Debit ? posting.amountCents : 0n),
    0n,
  );
  const totalCredits = postings.reduce(
    (total, posting) =>
      total +
      (posting.direction === entryDirection.Credit ? posting.amountCents : 0n),
    0n,
  );

  if (totalDebits !== totalCredits) {
    throw new ValidationError("Debits do not equal credits");
  }
}

async function getPostedTransaction(
  transactionClient: TransactionClient,
  transactionId: string,
) {
  const transaction = await transactionClient.orm.Transaction.where((fields) =>
    fields.transaction_id.eq(transactionId),
  ).first();

  if (!transaction) {
    throw new NotFoundError(`Transaction ${transactionId} was not found`);
  }

  if (transaction.status !== transactionStatus.Posted) {
    throw new ValidationError(
      `Transaction ${transactionId} is ${transaction.status}; only POSTED transactions can be reversed`,
    );
  }

  return transaction;
}

async function getTransactionPostings(
  transactionClient: TransactionClient,
  transactionId: string,
) {
  const postings = await transactionClient.orm.Postings.where((fields) =>
    fields.transactionId.eq(transactionId),
  ).all();

  if (postings.length === 0) {
    throw new NotFoundError(
      `No postings found for transaction ${transactionId}`,
    );
  }

  return postings;
}

export async function createPostedTransaction(
  transactionClient: TransactionClient,
  description: string,
  matchDetails?: MatchTransactionDetails,
) {
  return transactionClient.orm.Transaction.create({
    description,
    status: transactionStatus.Posted,
    ...matchDetails,
  });
}

export async function voidTransaction(
  transactionClient: TransactionClient,
  transactionId: string,
) {
  return transactionClient.orm.Transaction.where({
    transaction_id: transactionId,
  }).update({ status: transactionStatus.Voided });
}

export async function createTransactionPostings(
  transactionClient: TransactionClient,
  postingInputs: CreatePostingInput[],
  transactionId: string,
) {
  const createdPostings: CreatePostingInput[] = [];

  for (const postingInput of postingInputs) {
    const createdPosting = await transactionClient.orm.Postings.create({
      transactionId,
      accountId: postingInput.accountId,
      amountCents: postingInput.amountCents,
      direction: postingInput.direction,
    });
    createdPostings.push(createdPosting);
  }

  return createdPostings;
}

function reversePostingDirection(
  direction: PostingDirection,
): PostingDirection {
  return direction === entryDirection.Debit
    ? entryDirection.Credit
    : entryDirection.Debit;
}
