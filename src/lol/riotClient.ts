// Fetches what the importer needs from Riot: accounts, match summaries and
// timelines from the Riot API, and item prices from Data Dragon.
//
// Every Riot API call needs RIOT_API_KEY. A 404 becomes a NotFoundError; any
// other failed response becomes a plain Error with Riot's status and body.

import "dotenv/config";

import type { RiotAccountDto, TimelineDto } from "../types.js";
import { NotFoundError } from "../utils/errors.js";
import { itemCatalogFromDataDragon, type ItemCatalog } from "./items.js";
import type { RiotMatch } from "./riotTypes.js";

type RegionalRoute = "americas" | "asia" | "europe" | "sea";

// match-v5 is served per region, and a match ID starts with its platform
// ("NA1_5012345678", "KR_8421752997").
const PLATFORM_REGIONS: Record<string, RegionalRoute> = {
  NA1: "americas",
  BR1: "americas",
  LA1: "americas",
  LA2: "americas",
  KR: "asia",
  JP1: "asia",
  EUN1: "europe",
  EUW1: "europe",
  ME1: "europe",
  TR1: "europe",
  RU: "europe",
  OC1: "sea",
  PH2: "sea",
  SG2: "sea",
  TH2: "sea",
  TW2: "sea",
  VN2: "sea",
};

// account-v1 answers for every player from any of these regions.
const ACCOUNT_REGION: RegionalRoute = "americas";

const DATA_DRAGON = "https://ddragon.leagueoflegends.com";

export function regionForMatch(matchId: string): RegionalRoute {
  const platform = matchId.split("_")[0].toUpperCase();
  const region = PLATFORM_REGIONS[platform];
  if (!region) {
    throw new Error(`Unknown platform "${platform}" in match ID ${matchId}`);
  }
  return region;
}

async function riotGet<T>(url: string, notFound: string): Promise<T> {
  const apiKey = process.env.RIOT_API_KEY;
  if (!apiKey) throw new Error("RIOT_API_KEY is not set");

  const res = await fetch(url, { headers: { "X-Riot-Token": apiKey } });
  if (res.status === 404) throw new NotFoundError(notFound);
  if (!res.ok) {
    throw new Error(`Riot API ${res.status} for ${url}: ${await res.text()}`);
  }
  return (await res.json()) as T;
}

/** Looks up a Riot ID such as Faker#KR1 and returns the player's PUUID. */
export async function getPuuid(gameName: string, tagLine: string): Promise<string> {
  const account = await riotGet<RiotAccountDto>(
    `https://${ACCOUNT_REGION}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
    `Riot ID ${gameName}#${tagLine} not found`,
  );
  return account.puuid;
}

export async function getAccountByPuuid(puuid: string): Promise<RiotAccountDto> {
  return riotGet<RiotAccountDto>(
    `https://${ACCOUNT_REGION}.api.riotgames.com/riot/account/v1/accounts/by-puuid/${encodeURIComponent(puuid)}`,
    `Player with PUUID ${puuid} not found`,
  );
}

/** Match summary; the importer needs its game version to price items. */
export async function getMatch(matchId: string): Promise<RiotMatch> {
  return riotGet<RiotMatch>(
    `https://${regionForMatch(matchId)}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}`,
    `Match ${matchId} not found`,
  );
}

export async function getTimeline(matchId: string): Promise<TimelineDto> {
  return riotGet<TimelineDto>(
    `https://${regionForMatch(matchId)}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}/timeline`,
    `Timeline for match ${matchId} not found`,
  );
}

/**
 * Picks the Data Dragon release for a match's game version. A game version
 * such as "16.23.634.1234" belongs to patch 16.23, released on Data Dragon as
 * "16.23.1"; `versions` is newest first, so the first match is the latest.
 */
export function dataDragonVersion(gameVersion: string, versions: string[]): string {
  const [major, minor] = gameVersion.split(".");
  const patch = `${major}.${minor}`;
  const version = versions.find((v) => v === patch || v.startsWith(`${patch}.`));
  if (!version) {
    throw new Error(`No Data Dragon release for game version ${gameVersion}`);
  }
  return version;
}

async function dataDragonGet<T>(path: string): Promise<T> {
  const res = await fetch(`${DATA_DRAGON}${path}`);
  if (!res.ok) {
    throw new Error(`Data Dragon ${res.status} for ${path}`);
  }
  return (await res.json()) as T;
}

/** Item prices and recipes for the patch the match was played on. */
export async function getItemCatalog(gameVersion: string): Promise<ItemCatalog> {
  const versions = await dataDragonGet<string[]>("/api/versions.json");
  const version = dataDragonVersion(gameVersion, versions);
  return itemCatalogFromDataDragon(
    await dataDragonGet(`/cdn/${version}/data/en_US/item.json`),
  );
}
