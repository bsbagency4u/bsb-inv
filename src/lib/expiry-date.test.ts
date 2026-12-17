import { describe, expect, it } from "vitest";
import { formatExpiryMmYy, parseExpiryInput } from "./expiry-date";

describe("expiry-date", () => {
  it("parses MM-YY, MM/YY, and MMYY into last day of month ISO date", () => {
    expect(parseExpiryInput("08-27")).toBe("2027-08-31");
    expect(parseExpiryInput("08/27")).toBe("2027-08-31");
    expect(parseExpiryInput("0827")).toBe("2027-08-31");
    expect(parseExpiryInput("02-28")).toBe("2028-02-29"); // leap year
    expect(parseExpiryInput("02-27")).toBe("2027-02-28");
    expect(parseExpiryInput("2027-08-31")).toBe("2027-08-31");
    expect(parseExpiryInput("13-27")).toBeNull();
    expect(parseExpiryInput("")).toBeNull();
  });

  it("formats ISO dates back to MM-YY", () => {
    expect(formatExpiryMmYy("2027-08-31")).toBe("08-27");
    expect(formatExpiryMmYy("2028-02-29")).toBe("02-28");
    expect(formatExpiryMmYy("")).toBe("");
  });
});
