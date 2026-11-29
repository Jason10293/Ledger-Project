import { db } from "../src/prisma/db.js";
import { PostingDirection } from "./generated/prisma/browser.js";

export type Posting = {
  postingId: string;
  transactionId: string;
  accountId: string;
  amountCents: bigint;
  direction: (typeof entryDirection)[keyof typeof entryDirection];
};

export type Account = {
  account_id: string;
  account_code: string;
  name: string;
  type: (typeof accountType)[keyof typeof accountType];
  currency: string;
  created_at: Date;
};

export type Transaction = {
  transactionId: string;
  description: string;
  status: (typeof transactionStatus)[keyof typeof transactionStatus];
  created_at: Date;
  postings: Posting[];
};

export type CreatePostingInput = {
  accountId: string;
  amountCents: bigint;
  direction: PostingDirection;
};

export type CreateTransactionInput = {
  description: string;
  postings: CreatePostingInput[];
};

export const transactionStatus = {
  Pending: "PENDING",
  Posted: "POSTED",
  Voided: "VOIDED",
} as const;

export const accountType = {
  Asset: "ASSET",
  Liability: "LIABILITY",
  Equity: "EQUITY",
  Revenue: "REVENUE",
  Expense: "EXPENSE",
} as const;

export const entryDirection = {
  Debit: "DEBIT",
  Credit: "CREDIT",
} as const;

export let testTransaction: Transaction = {
  transactionId: "asdfasdf",
  description: "Bought Food",
  status: "PENDING",
  created_at: new Date("2026-10-29T00:00:00.000Z"),
  postings: [
    {
      postingId: "posting-001",
      transactionId: "asdfasdf",
      accountId: "ca1091a3-7468-4c88-b8d6-5d95785d761c",
      amountCents: 95n,
      direction: "DEBIT",
    },
    {
      postingId: "posting-002",
      transactionId: "asdfasdf",
      accountId: "ca1091a3-7468-4c88-b8d6-5d95785d761c",
      amountCents: 15n,
      direction: "DEBIT",
    },
    {
      postingId: "posting-003",
      transactionId: "asdfasdf",
      accountId: "ca1091a3-7468-4c88-b8d6-5d95785d761c",
      amountCents: 5n,
      direction: "DEBIT",
    },
    {
      postingId: "posting-004",
      transactionId: "asdfasdf",
      accountId: "e10b0211-01f0-4253-80f5-dba8e7d8e546",
      amountCents: 115n,
      direction: "CREDIT",
    },
  ],
};

export type TransactionClient = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];

export type RiotAccountDto = {
  puuid: string;
  gameName?: string;
  tagLine?: string;
};

// GET /lol/match/v5/matches/{matchId}/timeline
export type TimelineDto = {
  metadata: RiotTimelineMetadataDto;
  info: RiotTimelineInfoDto;
};

export type RiotTimelineMetadataDto = {
  dataVersion: string;
  matchId: string;
  participants: string[];
};

export type RiotTimelineInfoDto = {
  endOfGameResult?: string;
  frameInterval: number;
  gameId: number;
  participants: { participantId: number; puuid: string }[];
  frames: RiotTimelineFrameDto[];
};

export type RiotTimelineFrameDto = {
  timestamp: number;
  participantFrames: Record<string, RiotParticipantFrameDto>;
  events: RiotTimelineEventDto[];
};

export type RiotPositionDto = {
  x: number;
  y: number;
};

export type RiotParticipantFrameDto = {
  championStats: RiotChampionStatsDto;
  currentGold: number;
  damageStats: RiotDamageStatsDto;
  goldPerSecond: number;
  jungleMinionsKilled: number;
  level: number;
  minionsKilled: number;
  participantId: number;
  position: RiotPositionDto;
  timeEnemySpentControlled: number;
  totalGold: number;
  xp: number;
};

export type RiotChampionStatsDto = {
  abilityHaste: number;
  abilityPower: number;
  armor: number;
  armorPen: number;
  armorPenPercent: number;
  attackDamage: number;
  attackSpeed: number;
  bonusArmorPenPercent: number;
  bonusMagicPenPercent: number;
  ccReduction: number;
  cooldownReduction: number;
  health: number;
  healthMax: number;
  healthRegen: number;
  lifesteal: number;
  magicPen: number;
  magicPenPercent: number;
  magicResist: number;
  movementSpeed: number;
  omnivamp: number;
  physicalVamp: number;
  power: number;
  powerMax: number;
  powerRegen: number;
  spellVamp: number;
};

export type RiotDamageStatsDto = {
  magicDamageDone: number;
  magicDamageDoneToChampions: number;
  magicDamageTaken: number;
  physicalDamageDone: number;
  physicalDamageDoneToChampions: number;
  physicalDamageTaken: number;
  totalDamageDone: number;
  totalDamageDoneToChampions: number;
  totalDamageTaken: number;
  trueDamageDone: number;
  trueDamageDoneToChampions: number;
  trueDamageTaken: number;
};

/** Which optional fields are present depends on `type`. */
export type RiotTimelineEventDto = {
  type: string;
  timestamp: number;
  actualStartTime?: number;
  afterId?: number;
  assistingParticipantIds?: number[];
  beforeId?: number;
  bounty?: number;
  buildingType?: string;
  creatorId?: number;
  gameId?: number;
  goldGain?: number;
  itemId?: number;
  killStreakLength?: number;
  killType?: string;
  killerId?: number;
  killerTeamId?: number;
  laneType?: string;
  level?: number;
  levelUpType?: string;
  monsterSubType?: string;
  monsterType?: string;
  multiKillLength?: number;
  name?: string;
  participantId?: number;
  position?: RiotPositionDto;
  realTimestamp?: number;
  shutdownBounty?: number;
  skillSlot?: number;
  teamId?: number;
  towerType?: string;
  victimDamageDealt?: RiotVictimDamageDto[];
  victimDamageReceived?: RiotVictimDamageDto[];
  victimId?: number;
  victimTeamfightDamageDealt?: RiotVictimDamageDto[];
  victimTeamfightDamageReceived?: RiotVictimDamageDto[];
  wardType?: string;
  winningTeam?: number;
};

export type RiotVictimDamageDto = {
  basic: boolean;
  magicDamage: number;
  name: string;
  participantId: number;
  physicalDamage: number;
  spellName: string;
  spellSlot: number;
  trueDamage: number;
  type: string;
};
