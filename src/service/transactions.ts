import { runBaseTests } from "vitest/workers.js";
import { db } from "../prisma/db.js";

import {
  entryDirection,
  transactionStatus,
  CreateTransactionInput,
} from "../types.js";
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

async function postTransaction(transaction: CreateTransactionInput) {
  const { debit, credit } = calculateDebitsCredits(transaction);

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

async function getTransactionToReverse(transaction_id: string) {
  return db.transaction(async (tx) => {
    const transactionToReverse = await tx.orm.Transaction.where((u) =>
      u.transaction_id.eq(transaction_id),
    ).first();

    if (!transactionToReverse) {
      throw new NotFoundError(`Transaction ${transaction_id} was not found`);
    }

    if (transactionToReverse.status != "POSTED") {
      throw new ValidationError(`Transaction ${transaction_id} was not posted`);
    }

    return { transaction: transactionToReverse };
  });
}

async function getPostingsToReverse(transaction_id: string) {
  return db.transaction(async (tx) => {
    const originalPostings = await tx.orm.Postings.where((u) =>
      u.transactionId.eq(transaction_id),
    ).all();

    if (!originalPostings?.length) {
      throw new NotFoundError(
        `No postings found for transaction ${transaction_id}`,
      );
    }
    return { originalPostings };
  });
}

async function reverseTransaction(transaction_id: string) {
  return db.transaction(async (tx) => {
    await getTransactionToReverse(transaction_id);
    const { originalPostings } = await getPostingsToReverse(transaction_id);

    const reversedTransaction = await tx.orm.Transaction.create({
      description: `Reverse transaction: ${transaction_id}`,
      status: transactionStatus.Posted,
    });

    const reversedPostings = [];

    for (const posting of originalPostings) {
      const reversedPosting = await tx.orm.Postings.create({
        transactionId: reversedTransaction.transaction_id,
        accountId: posting.accountId,
        amountCents: posting.amountCents,
        direction: invertDirection(posting.direction),
      });
      reversedPostings.push(reversedPosting);
    }
    return {
      message: "Transaction was successfully committed",
      reversedTransaction,
      reversedPostings,
    };
  });
}

await reverseTransaction("ebcb209d-f47d-460e-afc6-536fde505996");
