export type Entry = {
  accountId: string;
  amountCents: bigint;
  direction: entryDirection;
};

export enum entryDirection {
  "Debit",
  "Credit",
}

export type Transaction = {
  id: string;
  referenceId: string;
  entries: Entry[];
};

export let testTransaction: Transaction = {
  id: "asdfasdf",
  referenceId: "asdfsadf",
  entries: [
    {
      accountId: "123123",
      amountCents: 100n,
      direction: entryDirection.Debit,
    },
    {
      accountId: "912893",
      amountCents: 200n,
      direction: entryDirection.Credit,
    },
    {
      accountId: "123123",
      amountCents: 200n,
      direction: entryDirection.Debit,
    },
    {
      accountId: "123123",
      amountCents: 0n,
      direction: entryDirection.Debit,
    },
    {
      accountId: "123123",
      amountCents: 1020n,
      direction: entryDirection.Debit,
    },
  ],
};
