export type Posting = {
  postingId: string;
  transactionId: string;
  amountCents: bigint;
  direction: entryDirection;
};

export type Account = {
  account_id: string;
  account_code: string;
  name: string;
  type: accountType;
  currency: string;
  created_at: Date;
};

export type Transaction = {
  transactionId: string;
  description: string;
  status: transactionStatus;
  created_at: Date;
  postings: Posting[];
};
export enum transactionStatus {
  Pending,
  Posted,
  Voided,
}
export enum accountType {
  Debit,
  Credit,
  Equity,
  Revenue,
  Expense,
}

export enum entryDirection {
  Debit,
  Credit,
}

export let testTransaction: Transaction = {
  transactionId: "asdfasdf",
  description: "Bought Food",
  status: transactionStatus.Pending,
  created_at: new Date("2026-10-29T00:00:00.000Z"),
  postings: [
    {
      postingId: "posting-001",
      transactionId: "asdfasdf",
      amountCents: 95n,
      direction: entryDirection.Debit,
    },
    {
      postingId: "posting-002",
      transactionId: "asdfasdf",
      amountCents: 15n,
      direction: entryDirection.Debit,
    },
    {
      postingId: "posting-003",
      transactionId: "asdfasdf",
      amountCents: 5n,
      direction: entryDirection.Debit,
    },
    {
      postingId: "posting-004",
      transactionId: "asdfasdf",
      amountCents: 115n,
      direction: entryDirection.Credit,
    },
  ],
};
