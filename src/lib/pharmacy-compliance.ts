/**
 * Pharmacy compliance & accounting group helpers (MARG ERP / SaaS standard).
 *
 * - Drug License numbers: DL1 (e.g. Form 20/20B) and DL2 (e.g. Form 21/21B)
 * - Accounting group: Sundry Creditor (default for suppliers / purchase) or
 *   Sundry Debtor (default for customers / sales)
 */

export type AccountGroup = "sundry_creditor" | "sundry_debtor";

export const ACCOUNT_GROUP_LABELS: Record<AccountGroup, string> = {
  sundry_creditor: "Sundry Creditor",
  sundry_debtor: "Sundry Debtor",
};

export interface PartyComplianceInfo {
  dl1: string;
  dl2: string;
  accountGroup: AccountGroup | null;
  cleanNotes: string;
}

export function defaultAccountGroupForParty(
  partyType: "supplier" | "customer"
): AccountGroup {
  return partyType === "supplier" ? "sundry_creditor" : "sundry_debtor";
}

export function extractPartyCompliance(
  notes: string | null | undefined,
  fallbackPartyType?: "supplier" | "customer"
): PartyComplianceInfo {
  const raw = notes ?? "";
  let dl1 = "";
  let dl2 = "";
  let accountGroup: AccountGroup | null = fallbackPartyType
    ? defaultAccountGroupForParty(fallbackPartyType)
    : null;
  const remaining: string[] = [];

  for (const line of raw.split(/\r?\n/)) {
    const dl1Match = /^DL1:\s*(.+)$/i.exec(line.trim());
    if (dl1Match) {
      dl1 = dl1Match[1].trim();
      continue;
    }
    const dl2Match = /^DL2:\s*(.+)$/i.exec(line.trim());
    if (dl2Match) {
      dl2 = dl2Match[1].trim();
      continue;
    }
    const accMatch = /^Account:\s*(.+)$/i.exec(line.trim());
    if (accMatch) {
      const val = accMatch[1].trim().toLowerCase();
      if (val.includes("creditor")) accountGroup = "sundry_creditor";
      else if (val.includes("debtor")) accountGroup = "sundry_debtor";
      continue;
    }
    remaining.push(line);
  }

  return {
    dl1,
    dl2,
    accountGroup,
    cleanNotes: remaining.join("\n").trim(),
  };
}

export function composePartyNotes(input: {
  dl1?: string | null;
  dl2?: string | null;
  accountGroup?: AccountGroup | null;
  notes?: string | null;
}): string | null {
  const parts: string[] = [];
  if (input.accountGroup) {
    parts.push(`Account: ${ACCOUNT_GROUP_LABELS[input.accountGroup]}`);
  }
  if (input.dl1?.trim()) {
    parts.push(`DL1: ${input.dl1.trim()}`);
  }
  if (input.dl2?.trim()) {
    parts.push(`DL2: ${input.dl2.trim()}`);
  }
  if (input.notes?.trim()) {
    parts.push(input.notes.trim());
  }
  return parts.length > 0 ? parts.join("\n") : null;
}

export interface PharmacyLicenseSettings {
  dl1: string;
  dl2: string;
}

export const PHARMACY_LICENSE_KEY = "pharmacy.license";
export const DEFAULT_PHARMACY_LICENSE: PharmacyLicenseSettings = {
  dl1: "",
  dl2: "",
};
