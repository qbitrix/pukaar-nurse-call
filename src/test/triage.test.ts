import { describe, expect, it } from "vitest";
import { applySafetyOverride, canSend, fallbackClassification } from "@/lib/triage";

const base = { detected_language: "en-IN", english_translation: "x", category: "Other" as const, urgency: "GREEN" as const, short_summary: "x" };

describe("triage safety", () => {
  it("forces RED on Hindi chest pain even if AI says GREEN", () => {
    expect(applySafetyOverride("सीने में दर्द हो रहा है", base).urgency).toBe("RED");
  });
  it("forces RED on Kannada chest pain", () => {
    expect(applySafetyOverride("ಎದೆ ನೋವು", base).urgency).toBe("RED");
  });
  it("keeps GREEN for water", () => {
    expect(applySafetyOverride("पानी चाहिए", base).urgency).toBe("GREEN");
  });
  it("AI failure falls back to AMBER / Other", () => {
    const f = fallbackClassification("need help please", "en-IN");
    expect(f.urgency).toBe("AMBER");
    expect(f.category).toBe("Other");
  });
});

describe("rate limit", () => {
  it("allows 3 requests in 5 minutes, blocks the 4th", () => {
    const now = 1_000_000;
    expect(canSend([now - 1000, now - 2000], now)).toBe(true);
    expect(canSend([now - 1000, now - 2000, now - 3000], now)).toBe(false);
    expect(canSend([now - 6 * 60_000, now - 2000, now - 3000], now)).toBe(true);
  });
});
