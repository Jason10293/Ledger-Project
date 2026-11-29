import type { RiotAccountDto, TimelineDto } from "./types.js";
import { NotFoundError } from "./utils/errors.js";
import "dotenv/config";

export async function getAccountByPPUID(
  PPUID: string,
): Promise<RiotAccountDto> {
  const apiKey = process.env.RIOT_API_KEY;

  if (!apiKey) {
    throw new Error("API key not set");
  }
  const res = await fetch(
    `https://americas.api.riotgames.com/riot/account/v1/accounts/by-puuid/${encodeURIComponent(PPUID)}`,
    { headers: { "X-Riot-Token": apiKey } },
  );

  if (res.status === 404) {
    throw new NotFoundError(`Player with ppuid: ${PPUID} does not exist`);
  }

  if (res.status != 200) {
    throw new Error(
      `Error finding player with puuid ${PPUID}: status ${res.status} ${await res.text()}`,
    );
  }

  return (await res.json()) as RiotAccountDto;
}

export async function getAccountPPUID(
  gameTag: string,
  tagLine: string,
): Promise<string> {
  const apiKey = process.env.RIOT_API_KEY;
  if (!apiKey) throw new Error("api key not found");

  const res = await fetch(
    `https://americas.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${gameTag}/${tagLine}`,
    { headers: { "X-Riot-Token": apiKey } },
  );

  if (res.status === 404) {
    throw new NotFoundError(
      `Account with gameTag: ${gameTag} and tagLine: ${tagLine} not found`,
    );
  }

  if (res.status != 200) {
    throw new Error(
      `Error finding player gameTag: ${gameTag} and tagLine: ${tagLine}: status ${res.status} ${await res.text()}`,
    );
  }

  const account = (await res.json()) as RiotAccountDto;
  return account.puuid;
}

async function getMatchTimeline(matchId: string): Promise<TimelineDto> {
  const apiKey = process.env.RIOT_API_KEY;
  if (!apiKey) throw new Error("api key not found");

  const res = await fetch(
    `https://asia.api.riotgames.com/lol/match/v5/matches/${matchId}/timeline`,
    { headers: { "X-Riot-Token": apiKey } },
  );

  if (res.status === 404) {
    throw new NotFoundError(`Match with id ${matchId} not found`);
  }

  if (res.status != 200) {
    throw new Error(
      `Error finding match with matchId: ${matchId}: status ${res.status} ${await res.text()}`,
    );
  }

  return (await res.json()) as TimelineDto;
}

const test = await getMatchTimeline("KR_8421752997");

console.log(test);
