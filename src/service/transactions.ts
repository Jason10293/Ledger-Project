import { runBaseTests } from "vitest/workers.js";
import { db } from "../prisma/db.js";

import {
  entryDirection,
  transactionStatus,
  CreateTransactionInput,
  CreatePostingInput,
  TransactionClient,
  Transaction,
  Posting,
} from "../types.js";
import { fail } from "node:assert";
export { db };

class NotFoundError extends Error {}
class ValidationError extends Error {}

function calculateDebitsCredits(transaction: CreateTransactionInput) {
  const debit = transaction.postings.reduce((sum, curr) => {
    return (sum +=
      curr.direction == entryDirection.Debit ? curr.amountCents : 0n);
  }, 0n);

  const credit = transaction.postings.reduce((sum, curr) => {
    return (sum +=
      curr.direction == entryDirection.Credit ? curr.amountCents : 0n);
  }, 0n);

  return { debit, credit };
}

async function getPostingsForTransaction(
  tx: TransactionClient,
  transactionId: string,
) {
  const postings = await tx.orm.Postings.where((u) =>
    u.transactionId.eq(transactionId),
  ).all();

  if (postings.length == 0) {
    throw new NotFoundError(
      `No postings found for transaction ${transactionId}`,
    );
  }

  return postings;
}

async function postTransaction(transaction: CreateTransactionInput) {
  const { debit, credit } = calculateDebitsCredits(transaction);
  fail;
  if (debit != credit) {
    throw new ValidationError("Debits does not equal credits");
  }

  return db.transaction(async (tx) => {
    const createdTransaction = await tx.orm.Transaction.create({
      description: transaction.description,
      status: transactionStatus.Posted,
    });

    const postings = [];

    for (const posting of transaction.postings) {
      const createdPosting = await tx.orm.Postings.create({
        transactionId: createdTransaction.transaction_id,
        accountId: posting.accountId,
        amountCents: posting.amountCents,
        direction: posting.direction,
      });
      postings.push(createdPosting);
    }
  });
}

type PostingDirection = (typeof entryDirection)[keyof typeof entryDirection];

function invertDirection(direction: PostingDirection): PostingDirection {
  return direction === entryDirection.Debit
    ? entryDirection.Credit
    : entryDirection.Debit;
}

async function getTransaction(tx: TransactionClient, transaction_id: string) {
  const transactionToReverse = await tx.orm.Transaction.where((u) =>
    u.transaction_id.eq(transaction_id),
  ).first();

  if (!transactionToReverse) {
    throw new NotFoundError(`Transaction ${transaction_id} was not found`);
  }

  if (transactionToReverse.status != "POSTED") {
    throw new ValidationError(`Transaction ${transaction_id} was not posted`);
  }

  return transactionToReverse;
}

async function createPostedTransaction(
  tx: TransactionClient,
  description: string,
) {
  const transaction = tx.orm.Transaction.create({
    description: description,
    status: transactionStatus.Posted,
  });
  return transaction;
}

async function createPosting(
  tx: TransactionClient,
  postings: CreatePostingInput[],
  transactionId: string,
) {
  const createdPostings: CreatePostingInput[] = [];

  for (const posting of postings) {
    const newPosting = await tx.orm.Postings.create({
      transactionId: transactionId,
      accountId: posting.accountId,
      amountCents: posting.amountCents,
      direction: posting.direction,
    });
    createdPostings.push(newPosting);
  }
  return createdPostings;
}

async function reverseTransaction(transaction_id: string) {
  return db.transaction(async (tx) => {
    const originalTransaction = await getTransaction(tx, transaction_id);
    const originalPostings = await getPostingsForTransaction(
      tx,
      originalTransaction.transaction_id,
    );

    const reversedTransaction = await createPostedTransaction(
      tx,
      `Reversed Transaction ${originalTransaction.transaction_id}`,
    );

    const reversedPostings = await createPosting(
      tx,
      originalPostings.map((posting) => ({
        accountId: posting.accountId,
        amountCents: posting.amountCents,
        direction: invertDirection(posting.direction),
      })),
      reversedTransaction.transaction_id,
    );

    return {
      message: "Transaction was successfully committed",
      reversedTransaction,
      reversedPostings,
    };
  });
}

await reverseTransaction("ebcb209d-f47d-460e-afc6-536fde505996");
