import { describe, expect, it } from "vitest";

import { dataDragonVersion, regionForMatch } from "../src/lol/riotClient.js";

describe("regionForMatch", () => {
  it("routes a match to the region that serves its platform", () => {
    expect(regionForMatch("NA1_5012345678")).toBe("americas");
    expect(regionForMatch("KR_8421752997")).toBe("asia");
    expect(regionForMatch("EUW1_7000000000")).toBe("europe");
    expect(regionForMatch("OC1_600000000")).toBe("sea");
  });

  it("rejects a match ID with an unknown platform", () => {
    expect(() => regionForMatch("XX9_1")).toThrow(/Unknown platform "XX9"/);
  });
});

describe("dataDragonVersion", () => {
  const versions = ["16.24.1", "16.23.2", "16.23.1", "16.3.1", "16.2.1"];

  it("picks the newest release of the match's patch", () => {
    expect(dataDragonVersion("16.23.634.1234", versions)).toBe("16.23.2");
  });

  it("does not confuse patch 16.2 with 16.23", () => {
    expect(dataDragonVersion("16.2.511.9999", versions)).toBe("16.2.1");
  });

  it("fails when Data Dragon has no release for the patch", () => {
    expect(() => dataDragonVersion("15.9.1.1", versions)).toThrow(/15\.9\.1\.1/);
  });
});
