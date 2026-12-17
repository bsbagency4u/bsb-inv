import { describe, expect, it } from "vitest";
import {
  composePartyNotes,
  defaultAccountGroupForParty,
  extractPartyCompliance,
} from "./pharmacy-compliance";

describe("pharmacy-compliance", () => {
  it("defaults supplier to Sundry Creditor and customer to Sundry Debtor", () => {
    expect(defaultAccountGroupForParty("supplier")).toBe("sundry_creditor");
    expect(defaultAccountGroupForParty("customer")).toBe("sundry_debtor");
  });

  it("composes and extracts DL1, DL2, Account Group, and clean notes", () => {
    const composed = composePartyNotes({
      accountGroup: "sundry_creditor",
      dl1: "MH-20B-111",
      dl2: "MH-21B-222",
      notes: "Deliver before 6 PM",
    });

    const parsed = extractPartyCompliance(composed, "supplier");
    expect(parsed).toEqual({
      accountGroup: "sundry_creditor",
      dl1: "MH-20B-111",
      dl2: "MH-21B-222",
      cleanNotes: "Deliver before 6 PM",
    });
  });
});
