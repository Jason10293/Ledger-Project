import { db } from "../prisma/db.js";

import {
  entryDirection,
  transactionStatus,
  CreatePostingInput,
  CreateTransactionInput,
  TransactionClient,
} from "../types.js";

export { db };

class NotFoundError extends Error {}
class ValidationError extends Error {}

type PostingDirection = (typeof entryDirection)[keyof typeof entryDirection];

async function postTransaction(transactionInput: CreateTransactionInput) {
  validateBalancedPostings(transactionInput);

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

async function reverseTransaction(transactionId: string) {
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

    return {
      message: "Transaction was successfully committed",
      reversedTransaction: reversalTransaction,
      reversedPostings: reversalPostings,
    };
  });
}

function validateBalancedPostings(transactionInput: CreateTransactionInput) {
  const totalDebits = transactionInput.postings.reduce(
    (total, posting) =>
      total +
      (posting.direction === entryDirection.Debit ? posting.amountCents : 0n),
    0n,
  );
  const totalCredits = transactionInput.postings.reduce(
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
    throw new ValidationError(`Transaction ${transactionId} was not posted`);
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

async function createPostedTransaction(
  transactionClient: TransactionClient,
  description: string,
) {
  return transactionClient.orm.Transaction.create({
    description,
    status: transactionStatus.Posted,
  });
}

async function createTransactionPostings(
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

function reversePostingDirection(direction: PostingDirection): PostingDirection {
  return direction === entryDirection.Debit
    ? entryDirection.Credit
    : entryDirection.Debit;
}

await reverseTransaction("ebcb209d-f47d-460e-afc6-536fde505996");
