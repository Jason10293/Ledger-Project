// Minimal shapes for the parts of Riot's match-v5 responses the ledger reads.

// GET /lol/match/v5/matches/{matchId}
export type RiotMatch = {
  metadata: { matchId: string };
  info: {
    /** Full client version, e.g. "16.23.634.1234". */
    gameVersion: string;
  };
};

// GET /lol/match/v5/matches/{matchId}/timeline

export type RiotTimeline = {
  metadata: { matchId: string; participants: string[] };
  info: {
    frameInterval: number;
    frames: RiotFrame[];
  };
};

export type RiotFrame = {
  timestamp: number;
  participantFrames: Record<string, RiotParticipantFrame>;
  events: RiotEvent[];
};

export type RiotParticipantFrame = {
  participantId: number;
  /** Unspent gold at the moment of the snapshot. */
  currentGold: number;
  /** All gold earned so far, including starting gold. */
  totalGold: number;
};

/** Any timeline event. Known types are narrowed to the shapes below. */
export type RiotEvent = { type: string; timestamp: number } & Record<
  string,
  unknown
>;

export type ChampionKillEvent = {
  type: "CHAMPION_KILL";
  timestamp: number;
  /** 0 when the victim was executed by a turret or minion. */
  killerId: number;
  victimId: number;
  bounty: number;
  shutdownBounty?: number;
  assistingParticipantIds?: number[];
};

export type ObjectiveKillEvent = {
  type: "BUILDING_KILL" | "ELITE_MONSTER_KILL";
  timestamp: number;
  killerId: number;
  bounty?: number;
};

export type ItemEvent = {
  type: "ITEM_PURCHASED" | "ITEM_SOLD" | "ITEM_DESTROYED";
  timestamp: number;
  participantId: number;
  itemId: number;
};

export type ItemUndoEvent = {
  type: "ITEM_UNDO";
  timestamp: number;
  participantId: number;
  /** Item the player had before undoing (the purchase being undone), or 0. */
  beforeId: number;
  /** Item the player has after undoing (the sale being undone), or 0. */
  afterId: number;
  goldGain: number;
};
