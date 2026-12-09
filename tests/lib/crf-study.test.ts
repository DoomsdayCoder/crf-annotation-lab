import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildResultsCsv, resultsFileName } from "@/lib/crf-lab/results-csv";
import {
  getGuestId,
  loadResults,
  loadSurvey,
  makeGuestId,
  recordFreeResult,
  recordGuidedScore,
  saveSurvey,
  shouldAutoOpenSurvey,
} from "@/lib/crf-lab/study";

function stubStorage() {
  const data = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  });
}

describe("guest id", () => {
  beforeEach(stubStorage);
  afterEach(() => vi.unstubAllGlobals());

  it("looks like Guest-XXXX", () => {
    expect(makeGuestId()).toMatch(/^Guest-[A-HJKMNP-Z2-9]{4}$/);
  });

  it("is made once and then kept", () => {
    const first = getGuestId();
    expect(getGuestId()).toBe(first);
  });
});

describe("survey trigger", () => {
  beforeEach(stubStorage);
  afterEach(() => vi.unstubAllGlobals());

  it("opens from a score of 20%", () => {
    expect(shouldAutoOpenSurvey(19.9)).toBe(false);
    expect(shouldAutoOpenSurvey(20)).toBe(true);
  });

  it("never opens again once the survey was answered", () => {
    saveSurvey({ rating: 4, liked: "a", disliked: "b" });
    expect(shouldAutoOpenSurvey(80)).toBe(false);
    expect(loadSurvey()).toEqual({ rating: 4, liked: "a", disliked: "b" });
  });
});

describe("results", () => {
  beforeEach(stubStorage);
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the latest guided and free scores", () => {
    recordGuidedScore("F01", 40);
    recordGuidedScore("F01", 55.5);
    recordFreeResult({ score: 62, sections: { enrollment: 70 } });
    expect(loadResults()).toEqual({
      guided: { F01: 55.5 },
      free: { score: 62, sections: { enrollment: 70 } },
    });
  });
});

describe("results csv", () => {
  const base = {
    guestId: "Guest-4K7Q",
    results: {
      guided: { F01: 80, F03: 90, F08: 100 },
      free: { score: 71.5, sections: { enrollment: 60, "vital-signs": 80 } },
    },
    survey: { rating: 5, liked: 'Clear, "fast"', disliked: "=HYPERLINK(1)" },
  };

  it("is a header row and one data row", () => {
    const lines = buildResultsCsv(base).replace("﻿", "").trimEnd().split("\r\n");
    expect(lines).toHaveLength(2);
    const header = lines[0].split(",");
    expect(header.slice(0, 6)).toEqual([
      "guest_id", "guided_F01", "guided_F03", "guided_F08", "guided_score", "free_score",
    ]);
    expect(header).toContain("free_vital_signs");
    expect(header.slice(-3)).toEqual(["survey_rating", "survey_liked", "survey_disliked"]);
  });

  it("fills the scores, quotes text and defuses formulas", () => {
    const csv = buildResultsCsv(base);
    expect(csv).toContain("Guest-4K7Q,80,90,100,90,71.5,60,");
    expect(csv).toContain('"Clear, ""fast"""');
    expect(csv).toContain("'=HYPERLINK(1)");
  });

  it("leaves what was not done empty", () => {
    const csv = buildResultsCsv({
      guestId: "Guest-4K7Q",
      results: { guided: { F01: 80 }, free: null },
      survey: null,
    });
    // No guided mean until all three pages are checked.
    expect(csv).toMatch(/\r\nGuest-4K7Q,80,,,,,/);
  });

  it("names the file after the guest id", () => {
    expect(resultsFileName("Guest-4K7Q")).toBe("crf-lab-results-Guest-4K7Q.csv");
  });
});
