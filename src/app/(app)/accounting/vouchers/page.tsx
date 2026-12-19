"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, ExternalLink, HelpCircle, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Combobox } from "@/components/ui/combobox";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingState } from "@/components/states/loading-state";
import { useToast } from "@/components/ui/toast";
import { normalizeError } from "@/lib/errors";
import { formatCurrency, formatDate } from "@/lib/utils";
import { customerOutstanding, supplierOutstanding } from "@/lib/party-ledger";
import {
  buildInitialBillLines,
  computePartyUnallocatedAdvance,
  summarizeBillAllocations,
  syncVoucherAmountWithAllocations,
  toAllocationRequests,
  type BillAllocationLine,
} from "@/lib/bill-allocation";
import { BillAllocationTable } from "@/components/accounting/bill-allocation-table";
import type { VoucherType } from "@/types/accounting";

type PayeeKind = "supplier" | "customer" | "employee" | "other" | "ledger";

interface LineDraft {
  accountId: string;
  debit: string;
  credit: string;
  description: string;
}

const PAYMENT_MODES = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank Transfer" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
  { value: "cheque", label: "Cheque" },
  { value: "neft", label: "NEFT" },
  { value: "rtgs", label: "RTGS" },
  { value: "imps", label: "IMPS" },
];

export default function VouchersPage() {
  const { business, user } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();

  // Core voucher header state
  const [voucherType, setVoucherType] = React.useState<VoucherType>("payment");
  const [voucherDate, setVoucherDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [referenceNo, setReferenceNo] = React.useState("");
  const [narration, setNarration] = React.useState("");

  // Party-wise Payment / Receipt state
  const [payeeType, setPayeeType] = React.useState<PayeeKind>("supplier");
  const [selectedPartyId, setSelectedPartyId] = React.useState<string | null>(null);
  const [cashOrBankAccountId, setCashOrBankAccountId] = React.useState<string>("");
  const [paymentMode, setPaymentMode] = React.useState<string>("cash");
  const [voucherAmount, setVoucherAmount] = React.useState<string>("");
  const [voucherAmountAutoSynced, setVoucherAmountAutoSynced] = React.useState(false);
  const [advanceAccepted, setAdvanceAccepted] = React.useState(false);
  const [billLinesOverride, setBillLinesOverride] = React.useState<BillAllocationLine[] | null>(null);
  const [otherPayeeName, setOtherPayeeName] = React.useState("");
  const [linkedRefDocId, setLinkedRefDocId] = React.useState<string>("");

  // General Double-Entry lines (Journal / Contra / Expense / Fixed Asset / Debit & Credit Notes / Ledger Payee)
  const [lines, setLines] = React.useState<LineDraft[]>([
    { accountId: "", debit: "0", credit: "0", description: "" },
    { accountId: "", debit: "0", credit: "0", description: "" },
  ]);

  const accountsQuery = useQuery({
    queryKey: ["accounting-coa", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listAccounts(business!.id),
  });

  const entriesQuery = useQuery({
    queryKey: ["accounting-vouchers", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listJournalEntries(business!.id),
  });

  const partyDataQuery = useQuery({
    queryKey: ["voucher-party-books", business?.id],
    enabled: Boolean(business),
    queryFn: async () => {
      const services = getClientServices();
      const [customers, suppliers, salesInvoices, purchaseInvoices, salesReturns, purchaseReturns, payments] =
        await Promise.all([
          services.parties.listCustomers(business!.id),
          services.parties.listSuppliers(business!.id),
          services.transactions.listSalesInvoices(business!.id),
          services.transactions.listPurchaseInvoices(business!.id),
          services.transactions.listSalesReturns(business!.id),
          services.transactions.listPurchaseReturns(business!.id),
          services.transactions.listPayments(business!.id),
        ]);
      return {
        customers,
        suppliers,
        salesInvoices,
        purchaseInvoices,
        salesReturns,
        purchaseReturns,
        payments,
      };
    },
  });

  const currency = business?.currency ?? "INR";
  const accounts = React.useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const cashAndBankAccounts = React.useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.systemRole === "cash_in_hand" ||
          a.systemRole === "bank_default" ||
          a.subgroup.toLowerCase().includes("cash") ||
          a.subgroup.toLowerCase().includes("bank")
      ),
    [accounts]
  );

  const effectiveCashBankId =
    cashOrBankAccountId ||
    cashAndBankAccounts.find((a) =>
      paymentMode === "cash" ? a.systemRole === "cash_in_hand" : a.systemRole === "bank_default"
    )?.id ||
    cashAndBankAccounts[0]?.id ||
    "";

  const isPartyPayment = voucherType === "payment" && payeeType === "supplier";
  const isPartyReceipt = voucherType === "receipt" || (voucherType === "payment" && payeeType === "customer");
  const activePartyKind: "supplier" | "customer" =
    voucherType === "receipt"
      ? "customer"
      : voucherType === "purchase"
        ? "supplier"
        : voucherType === "sales"
          ? "customer"
          : voucherType === "debit_note"
            ? "supplier"
            : voucherType === "credit_note"
              ? "customer"
              : payeeType === "customer"
                ? "customer"
                : "supplier";

  const partyOptions = React.useMemo(() => {
    if (!partyDataQuery.data) return [];
    if (activePartyKind === "supplier") {
      return partyDataQuery.data.suppliers.map((s) => ({
        value: s.id,
        label: s.name,
        description: [s.gstin ? `GSTIN: ${s.gstin}` : null, s.phone].filter(Boolean).join(" · ") || undefined,
      }));
    }
    return partyDataQuery.data.customers.map((c) => ({
      value: c.id,
      label: c.name,
      description: [c.gstin ? `GSTIN: ${c.gstin}` : null, c.phone].filter(Boolean).join(" · ") || undefined,
    }));
  }, [partyDataQuery.data, activePartyKind]);

  const selectedSupplier = React.useMemo(
    () => partyDataQuery.data?.suppliers.find((s) => s.id === selectedPartyId) ?? null,
    [partyDataQuery.data, selectedPartyId]
  );
  const selectedCustomer = React.useMemo(
    () => partyDataQuery.data?.customers.find((c) => c.id === selectedPartyId) ?? null,
    [partyDataQuery.data, selectedPartyId]
  );

  // Compute pending bills & advance balance for selected party
  const partyPendingBills = React.useMemo(() => {
    if (!partyDataQuery.data || !selectedPartyId) return [];
    const { salesInvoices, purchaseInvoices, salesReturns, purchaseReturns, payments, customers, suppliers } =
      partyDataQuery.data;

    if (activePartyKind === "supplier") {
      const nameMap = new Map(suppliers.map((s) => [s.id, s.name]));
      const rows = supplierOutstanding(purchaseInvoices, payments, purchaseReturns, nameMap).filter(
        (r) => r.partyId === selectedPartyId
      );
      return buildInitialBillLines(rows);
    } else {
      const nameMap = new Map(customers.map((c) => [c.id, c.name]));
      const rows = customerOutstanding(salesInvoices, payments, salesReturns, nameMap).filter(
        (r) => r.partyId === selectedPartyId
      );
      return buildInitialBillLines(rows);
    }
  }, [partyDataQuery.data, selectedPartyId, activePartyKind]);

  const activeBillLines = billLinesOverride ?? partyPendingBills;

  const partyAdvance = React.useMemo(() => {
    if (!partyDataQuery.data || !selectedPartyId) return { totalAdvance: 0, unallocatedPayments: [] };
    return computePartyUnallocatedAdvance(selectedPartyId, activePartyKind, partyDataQuery.data.payments);
  }, [partyDataQuery.data, selectedPartyId, activePartyKind]);

  const parsedVoucherAmount = Number(voucherAmount) || 0;
  const allocationSummary = React.useMemo(
    () => summarizeBillAllocations(parsedVoucherAmount, activeBillLines),
    [parsedVoucherAmount, activeBillLines]
  );

  const totalDr = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCr = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const linesBalanced = totalDr > 0 && Math.abs(totalDr - totalCr) < 0.01;

  const postedSourceMap = React.useMemo(() => {
    const set = new Set<string>();
    for (const e of entriesQuery.data ?? []) {
      if (e.status === "posted" && e.sourceId && e.sourceType) {
        set.add(`${e.sourceType}:${e.sourceId}`);
      }
    }
    return set;
  }, [entriesQuery.data]);

  const handleVoucherTypeChange = (nextType: VoucherType) => {
    setVoucherType(nextType);
    setSelectedPartyId(null);
    setBillLinesOverride(null);
    setVoucherAmount("");
    setVoucherAmountAutoSynced(false);
    setAdvanceAccepted(false);
    setLinkedRefDocId("");
    if (nextType === "payment") setPayeeType("supplier");
    if (nextType === "receipt") setPayeeType("customer");
  };

  const handleBillLinesChange = (nextBills: BillAllocationLine[]) => {
    setBillLinesOverride(nextBills);
    const synced = syncVoucherAmountWithAllocations(
      parsedVoucherAmount,
      voucherAmountAutoSynced,
      nextBills
    );
    setVoucherAmountAutoSynced(synced.isAutoSynced);
    if (synced.nextVoucherAmount !== parsedVoucherAmount) {
      setVoucherAmount(synced.nextVoucherAmount > 0 ? String(synced.nextVoucherAmount) : "");
      setAdvanceAccepted(false);
    } else if (nextBills.every((b) => b.adjustmentAmount === 0) && voucherAmountAutoSynced) {
      setVoucherAmount("");
      setAdvanceAccepted(false);
    }
  };

  const handleVoucherAmountChange = (raw: string) => {
    setVoucherAmount(raw);
    setVoucherAmountAutoSynced(false);
    setAdvanceAccepted(false);
  };

  const applyTemplate = (kind: "supplier_payment" | "customer_receipt" | "shop_expense" | "contra_deposit") => {
    const byRole = (role: string, fallbackCode?: string) =>
      accounts.find((a) => a.systemRole === role || (fallbackCode && a.code === fallbackCode))?.id || accounts[0]?.id || "";
    const amt = totalDr > 0 ? String(totalDr) : "1000";

    if (kind === "supplier_payment") {
      handleVoucherTypeChange("payment");
      setPayeeType("supplier");
      setNarration("Payment to supplier against bill");
      return;
    }
    if (kind === "customer_receipt") {
      handleVoucherTypeChange("receipt");
      setPayeeType("customer");
      setNarration("Payment received from customer");
      return;
    }
    if (kind === "shop_expense") {
      handleVoucherTypeChange("expense");
      setNarration("Shop expense paid");
      setLines([
        { accountId: byRole("rent", "5200"), debit: amt, credit: "0", description: "Expense (Rent / Bill / Salary)" },
        { accountId: byRole("cash_in_hand", "1110"), debit: "0", credit: amt, description: "Paid from Cash" },
      ]);
      return;
    }
    handleVoucherTypeChange("contra");
    setNarration("Cash deposited into Bank");
    setLines([
      { accountId: byRole("bank_default", "1120"), debit: amt, credit: "0", description: "Deposited to Bank" },
      { accountId: byRole("cash_in_hand", "1110"), debit: "0", credit: amt, description: "Cash out" },
    ]);
  };

  const handleSavePartyPaymentOrReceipt = async () => {
    if (!business || !user) return;
    if (!selectedPartyId) {
      toastError("Select Party", `Choose a ${activePartyKind} first.`);
      return;
    }
    if (parsedVoucherAmount <= 0) {
      toastError("Invalid Amount", "Enter a positive payment/receipt amount.");
      return;
    }
    if (!allocationSummary.isValid) {
      toastError("Invalid Allocation", allocationSummary.errors[0] ?? "Check bill allocations.");
      return;
    }
    if (allocationSummary.unallocatedAmount > 0 && !advanceAccepted) {
      toastError(
        "Confirm Advance / On-Account",
        "Please confirm treating the unallocated amount as Advance / On-Account before posting."
      );
      return;
    }

    const direction = voucherType === "receipt" ? "in" : "out";
    const allocations = toAllocationRequests(activeBillLines, activePartyKind);

    try {
      const payment = await getClientServices().transactions.createPayment(business.id, user.id, {
        direction,
        partyType: activePartyKind,
        partyId: selectedPartyId,
        amount: parsedVoucherAmount,
        mode: paymentMode,
        reference: referenceNo.trim() || null,
        paymentDate: voucherDate,
        notes: narration.trim() || null,
        allocations,
        cashOrBankAccountId: effectiveCashBankId || undefined,
      });

      toastSuccess(
        `${direction === "in" ? "Receipt" : "Payment"} ${payment.documentNo ?? ""} posted & ${allocations.length} bill(s) adjusted.`
      );
      setVoucherAmount("");
      setVoucherAmountAutoSynced(false);
      setAdvanceAccepted(false);
      setReferenceNo("");
      setNarration("");
      setBillLinesOverride(null);
      await Promise.all([entriesQuery.refetch(), partyDataQuery.refetch()]);
    } catch (err) {
      toastError("Could not post voucher", normalizeError(err).userMessage);
    }
  };

  const submitJournalVoucher = async (status: "draft" | "pending_approval" | "posted") => {
    if (!business || !user) return;
    try {
      const finalNarration =
        otherPayeeName.trim() && voucherType === "payment"
          ? `${otherPayeeName.trim()}${narration.trim() ? ` — ${narration.trim()}` : ""}`
          : narration.trim() || null;

      await getClientServices().accounting.createVoucher(business.id, user.id, {
        voucherType,
        voucherDate,
        referenceNo: referenceNo.trim() || null,
        narration: finalNarration,
        status,
        lines: lines.map((l) => ({
          accountId: l.accountId || accounts[0]?.id || "",
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
          partyType:
            (voucherType === "debit_note" || voucherType === "credit_note") && selectedPartyId
              ? activePartyKind
              : null,
          partyId:
            (voucherType === "debit_note" || voucherType === "credit_note") && selectedPartyId
              ? selectedPartyId
              : null,
          description: l.description.trim() || null,
        })),
      });
      setNarration("");
      setReferenceNo("");
      setOtherPayeeName("");
      toastSuccess(`Voucher saved (${status}).`);
      entriesQuery.refetch();
    } catch (err) {
      toastError("Voucher error", normalizeError(err).userMessage);
    }
  };

  const showPartyPaymentFlow = isPartyPayment || isPartyReceipt;
  const showSourceInvoiceFlow = voucherType === "sales" || voucherType === "purchase";
  const showNoteFlow = voucherType === "debit_note" || voucherType === "credit_note";
  const showLinesFlow = !showPartyPaymentFlow && !showSourceInvoiceFlow;

  const sourceInvoicesForParty = React.useMemo(() => {
    if (!partyDataQuery.data) return [];
    if (voucherType === "sales" || voucherType === "credit_note") {
      return partyDataQuery.data.salesInvoices
        .filter((i) => i.status !== "draft" && i.status !== "cancelled" && (!selectedPartyId || i.customerId === selectedPartyId))
        .slice(0, 20);
    }
    if (voucherType === "purchase" || voucherType === "debit_note") {
      return partyDataQuery.data.purchaseInvoices
        .filter((i) => i.status !== "draft" && i.status !== "cancelled" && (!selectedPartyId || i.supplierId === selectedPartyId))
        .slice(0, 20);
    }
    return [];
  }, [partyDataQuery.data, voucherType, selectedPartyId]);

  return (
    <div>
      <PageHeader
        title="Accounting Vouchers"
        description="Dynamic party-wise, bill-wise & double-entry vouchers unified with Sales, Purchase, Payments & Ledgers."
      />

      <div className="space-y-6 p-6">
        {/* Preserved Easy Voucher Guide & 1-Click Templates */}
        <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900/50 dark:bg-blue-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <HelpCircle className="size-4 text-primary" />
              Easy Voucher Guide & 1-Click Templates
            </div>
            <Link href="/payments" className="text-xs font-medium text-primary hover:underline">
              People → Payments (Classic View) →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("supplier_payment")}>
              1. Supplier Payment (Bill Pay)
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("customer_receipt")}>
              2. Customer Receipt (Paisa Aaya)
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("shop_expense")}>
              3. Shop Expense (Rent / Bijli / Salary)
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("contra_deposit")}>
              4. Cash → Bank Deposit (Contra)
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-2">
            <div>
              <strong>Simple Rule:</strong> <strong>Debit</strong> = जहाँ पैसा आया / खर्च हुआ / Supplier का बकाया घटा।
            </div>
            <div>
              <strong>Credit</strong> = जहाँ से पैसा गया (Cash/Bank) / कमाई हुई। Party Payment/Receipt अपने-आप बिल adjust करता है।
            </div>
          </div>
        </div>

        {/* Dynamic Voucher Form */}
        <div className="space-y-5 rounded-lg border border-border bg-surface p-5">
          {/* Row 1: Voucher Type + Date + Ref + Narration */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Voucher Type" htmlFor="v-type">
              <Select
                id="v-type"
                value={voucherType}
                onChange={(e) => handleVoucherTypeChange(e.target.value as VoucherType)}
              >
                <option value="payment">Payment Voucher</option>
                <option value="receipt">Receipt Voucher</option>
                <option value="contra">Contra Voucher</option>
                <option value="journal">Journal Voucher</option>
                <option value="sales">Sales Voucher (Linked Invoice)</option>
                <option value="purchase">Purchase Voucher (Linked Bill)</option>
                <option value="debit_note">Debit Note</option>
                <option value="credit_note">Credit Note</option>
                <option value="expense">Expense Voucher</option>
                <option value="fixed_asset_purchase">Fixed Asset Voucher</option>
              </Select>
            </Field>

            <Field label="Voucher Date" htmlFor="v-date">
              <Input
                id="v-date"
                type="date"
                value={voucherDate}
                onChange={(e) => setVoucherDate(e.target.value)}
              />
            </Field>

            <Field label="Reference / UTR / Cheque No." htmlFor="v-ref">
              <Input
                id="v-ref"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="Bill / UTR / Cheque #"
              />
            </Field>

            <Field label="Narration" htmlFor="v-nar">
              <Input
                id="v-nar"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Remarks / Description…"
              />
            </Field>
          </div>

          {/* Payment / Receipt Party & Mode Section */}
          {(voucherType === "payment" || voucherType === "receipt") ? (
            <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-5">
              {voucherType === "payment" ? (
                <Field label="Payee Type" htmlFor="v-payee">
                  <Select
                    id="v-payee"
                    value={payeeType}
                    onChange={(e) => {
                      setPayeeType(e.target.value as PayeeKind);
                      setSelectedPartyId(null);
                      setBillLinesOverride(null);
                    }}
                  >
                    <option value="supplier">Supplier (Bill Payment)</option>
                    <option value="customer">Customer (Refund)</option>
                    <option value="employee">Employee</option>
                    <option value="other">Other Party</option>
                    <option value="ledger">Ledger Account</option>
                  </Select>
                </Field>
              ) : null}

              {showPartyPaymentFlow ? (
                <Field
                  label={activePartyKind === "supplier" ? "Select Supplier" : "Select Customer"}
                  className={voucherType === "receipt" ? "lg:col-span-2" : ""}
                >
                  <Combobox
                    options={partyOptions}
                    value={selectedPartyId}
                    onValueChange={(val) => {
                      setSelectedPartyId(val);
                      setBillLinesOverride(null);
                      setVoucherAmountAutoSynced(false);
                      setAdvanceAccepted(false);
                    }}
                    placeholder={`Search ${activePartyKind}…`}
                    emptyText={`No ${activePartyKind}s found.`}
                  />
                </Field>
              ) : (
                <Field label="Payee / Employee Name" htmlFor="v-other-payee">
                  <Input
                    id="v-other-payee"
                    value={otherPayeeName}
                    onChange={(e) => setOtherPayeeName(e.target.value)}
                    placeholder="Employee / Party name"
                  />
                </Field>
              )}

              {showPartyPaymentFlow ? (
                <>
                  <Field label="Payment Mode" htmlFor="v-mode">
                    <Select
                      id="v-mode"
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </Select>
                  </Field>

                  <Field label={voucherType === "receipt" ? "Receipt Account (Cash / Bank)" : "Payment Account (Cash / Bank)"} htmlFor="v-cb-acc">
                    <Select
                      id="v-cb-acc"
                      value={effectiveCashBankId}
                      onChange={(e) => setCashOrBankAccountId(e.target.value)}
                    >
                      {cashAndBankAccounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                      ))}
                    </Select>
                  </Field>

                  <Field label={voucherType === "receipt" ? "Receipt Amount (₹)" : "Payment Amount (₹)"} htmlFor="v-amt" required>
                    <Input
                      id="v-amt"
                      type="number"
                      step="0.01"
                      min="0"
                      value={voucherAmount}
                      onChange={(e) => handleVoucherAmountChange(e.target.value)}
                      placeholder="0.00"
                      className="font-semibold tabular-nums"
                    />
                    {voucherAmountAutoSynced && parsedVoucherAmount > 0 ? (
                      <p className="mt-1 text-[11px] text-primary">Auto-filled from bill adjustment</p>
                    ) : null}
                  </Field>
                </>
              ) : null}
            </div>
          ) : null}

          {/* Party Summary Panel */}
          {showPartyPaymentFlow && selectedPartyId ? (
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:grid-cols-4">
              <div>
                <span className="text-muted-foreground">{activePartyKind === "supplier" ? "Supplier" : "Customer"}</span>
                <div className="font-semibold text-foreground">
                  {selectedSupplier?.name ?? selectedCustomer?.name ?? "—"}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">GSTIN</span>
                <div className="font-mono font-medium">
                  {selectedSupplier?.gstin ?? selectedCustomer?.gstin ?? "Unregistered"}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Pending Bills Outstanding</span>
                <div className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {formatCurrency(
                    partyPendingBills.reduce((s, b) => s + b.outstandingAmount, 0),
                    currency
                  )}{" "}
                  ({partyPendingBills.length} bills)
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Unallocated Advance</span>
                <div className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(partyAdvance.totalAdvance, currency)}
                </div>
              </div>
            </div>
          ) : null}

          {/* Bill-wise Adjustment Table (opens automatically when party is selected and amount > 0 or pending bills exist) */}
          {showPartyPaymentFlow && selectedPartyId && (parsedVoucherAmount > 0 || partyPendingBills.length > 0) ? (
            <BillAllocationTable
              voucherAmount={parsedVoucherAmount}
              bills={activeBillLines}
              onChange={handleBillLinesChange}
              currency={currency}
              advanceBalance={partyAdvance.totalAdvance}
              partyLabel={activePartyKind === "supplier" ? "Supplier" : "Customer"}
              isAmountAutoSynced={voucherAmountAutoSynced}
              advanceAccepted={advanceAccepted}
              onAdvanceAcceptedChange={setAdvanceAccepted}
            />
          ) : null}

          {/* Party Payment / Receipt Submit Bar */}
          {showPartyPaymentFlow ? (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
              {partyAdvance.unallocatedPayments.length > 0 && partyPendingBills.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    if (!business || !user) return;
                    const firstAdv = partyAdvance.unallocatedPayments[0];
                    const allocs = toAllocationRequests(activeBillLines, activePartyKind);
                    if (allocs.length === 0) {
                      toastError("Select Bills", "Allocate an amount in the table above to apply your existing advance.");
                      return;
                    }
                    try {
                      await getClientServices().transactions.allocateExistingAdvance(
                        business.id,
                        user.id,
                        firstAdv.payment.id,
                        allocs
                      );
                      toastSuccess(`Applied advance (${formatCurrency(firstAdv.unallocated, currency)}) to selected bills.`);
                      setBillLinesOverride(null);
                      await Promise.all([entriesQuery.refetch(), partyDataQuery.refetch()]);
                    } catch (err) {
                      toastError("Advance adjustment error", normalizeError(err).userMessage);
                    }
                  }}
                >
                  Apply Existing Advance ({formatCurrency(partyAdvance.totalAdvance, currency)})
                </Button>
              ) : null}
              <Button
                type="button"
                onClick={handleSavePartyPaymentOrReceipt}
                disabled={
                  !selectedPartyId ||
                  parsedVoucherAmount <= 0 ||
                  !allocationSummary.isValid ||
                  (allocationSummary.unallocatedAmount > 0 && !advanceAccepted)
                }
              >
                Post {voucherType === "receipt" ? "Receipt" : "Payment"} & Reconcile Bills
              </Button>
            </div>
          ) : null}

          {/* Sales / Purchase Linked Source Invoice Workflow (Zero Duplication) */}
          {showSourceInvoiceFlow ? (
            <div className="space-y-4 border-t border-border pt-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <Field label={voucherType === "sales" ? "Filter by Customer" : "Filter by Supplier"} className="w-80">
                  <Combobox
                    options={partyOptions}
                    value={selectedPartyId}
                    onValueChange={setSelectedPartyId}
                    placeholder="All parties (or search)…"
                  />
                </Field>
                <Link href={voucherType === "sales" ? "/sales/invoices/new" : "/purchase/invoices/new"}>
                  <Button variant="outline" size="sm">
                    <ExternalLink className="size-3.5" />
                    Create New {voucherType === "sales" ? "Sales Invoice" : "Purchase Bill"}
                  </Button>
                </Link>
              </div>

              <div className="overflow-x-auto rounded border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Document No.</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Accounting Status</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sourceInvoicesForParty.map((doc) => {
                      const srcType = voucherType === "sales" ? "sales_invoice" : "purchase_invoice";
                      const docNo = "invoiceNo" in doc ? doc.invoiceNo : doc.billNo;
                      const isPosted = postedSourceMap.has(`${srcType}:${doc.id}`);
                      return (
                        <TableRow key={doc.id}>
                          <TableCell className="font-mono text-xs font-medium">{docNo}</TableCell>
                          <TableCell className="text-xs">{formatDate(doc.invoiceDate)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(doc.total, currency)}</TableCell>
                          <TableCell>
                            <Badge variant={isPosted ? "success" : "warning"}>
                              {isPosted ? "Posted in GL" : "Unposted"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {!isPosted ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  if (!business || !user) return;
                                  try {
                                    if (voucherType === "sales" && "invoiceNo" in doc) {
                                      await getClientServices().accounting.postSalesInvoice(business.id, user.id, doc);
                                    } else if (voucherType === "purchase" && "billNo" in doc) {
                                      await getClientServices().accounting.postPurchaseInvoice(business.id, user.id, doc);
                                    }
                                    toastSuccess(`Posted ${docNo} to accounting.`);
                                    entriesQuery.refetch();
                                  } catch (err) {
                                    toastError("Posting failed", normalizeError(err).userMessage);
                                  }
                                }}
                              >
                                Post to Accounting
                              </Button>
                            ) : (
                              <Link
                                href={`/${voucherType === "sales" ? "sales" : "purchase"}/invoices/${doc.id}/edit`}
                                className="text-xs text-primary hover:underline"
                              >
                                View Source
                              </Link>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : null}

          {/* Debit / Credit Note Party + Source Reference */}
          {showNoteFlow ? (
            <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
              <Field label={voucherType === "debit_note" ? "Supplier" : "Customer"}>
                <Combobox
                  options={partyOptions}
                  value={selectedPartyId}
                  onValueChange={setSelectedPartyId}
                  placeholder={`Search ${activePartyKind}…`}
                />
              </Field>
              <Field label="Original Invoice / Bill Reference" htmlFor="v-orig-ref">
                <Select
                  id="v-orig-ref"
                  value={linkedRefDocId}
                  onChange={(e) => {
                    setLinkedRefDocId(e.target.value);
                    const found = sourceInvoicesForParty.find((d) => d.id === e.target.value);
                    if (found) {
                      setReferenceNo("invoiceNo" in found ? found.invoiceNo : found.billNo);
                    }
                  }}
                >
                  <option value="">Select original bill (optional)…</option>
                  {sourceInvoicesForParty.map((d) => (
                    <option key={d.id} value={d.id}>
                      {"invoiceNo" in d ? d.invoiceNo : d.billNo} ({formatCurrency(d.total, currency)})
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex items-end">
                <Link href={voucherType === "debit_note" ? "/purchase/returns" : "/sales/returns"}>
                  <Button type="button" variant="outline" size="sm">
                    <ExternalLink className="size-3.5" />
                    Inventory {voucherType === "debit_note" ? "Purchase Return" : "Sales Return"}
                  </Button>
                </Link>
              </div>
            </div>
          ) : null}

          {/* General Double-Entry Lines (Journal / Contra / Expense / Fixed Asset / Debit & Credit Note / Non-Party Payment) */}
          {showLinesFlow ? (
            <div className="space-y-3 border-t border-border pt-4">
              <div className="hidden grid-cols-12 gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:grid">
                <div className="col-span-5">Account (खाता चुनें)</div>
                <div className="col-span-2">Debit (₹)</div>
                <div className="col-span-2">Credit (₹)</div>
                <div className="col-span-2">Note / Bill No.</div>
                <div className="col-span-1" />
              </div>
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <Select
                      value={line.accountId || accounts[0]?.id || ""}
                      onChange={(e) =>
                        setLines((curr) => curr.map((item, i) => (i === idx ? { ...item, accountId: e.target.value } : item)))
                      }
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="Debit"
                      value={line.debit}
                      onChange={(e) =>
                        setLines((curr) =>
                          curr.map((item, i) =>
                            i === idx
                              ? { ...item, debit: e.target.value, credit: Number(e.target.value) > 0 ? "0" : item.credit }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="Credit"
                      value={line.credit}
                      onChange={(e) =>
                        setLines((curr) =>
                          curr.map((item, i) =>
                            i === idx
                              ? { ...item, credit: e.target.value, debit: Number(e.target.value) > 0 ? "0" : item.debit }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      placeholder="Line note"
                      value={line.description}
                      onChange={(e) =>
                        setLines((curr) => curr.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item)))
                      }
                    />
                  </div>
                  <div className="flex items-center sm:col-span-1">
                    {lines.length > 2 ? (
                      <Button variant="ghost" size="sm" onClick={() => setLines((c) => c.filter((_, i) => i !== idx))}>
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setLines((c) => [...c, { accountId: "", debit: "0", credit: "0", description: "" }])}
                  >
                    <Plus className="size-4" />
                    Add Line
                  </Button>
                  <Badge variant={linesBalanced ? "success" : "destructive"}>
                    Dr {formatCurrency(totalDr, currency)} | Cr {formatCurrency(totalCr, currency)}
                  </Badge>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => submitJournalVoucher("draft")}>
                    Save Draft
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => submitJournalVoucher("pending_approval")}>
                    Submit Approval
                  </Button>
                  <Button type="button" size="sm" onClick={() => submitJournalVoucher("posted")} disabled={!linesBalanced}>
                    Post Voucher
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Voucher Register */}
        {entriesQuery.isLoading ? (
          <LoadingState label="Loading vouchers…" />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Voucher No.</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Narration</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(entriesQuery.data ?? []).map((entry) => {
                  const amt = entry.lines.reduce((s, l) => s + l.debit, 0);
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>{formatDate(entry.voucherDate)}</TableCell>
                      <TableCell className="font-mono text-xs">{entry.voucherNo}</TableCell>
                      <TableCell><Badge variant="secondary">{entry.voucherType}</Badge></TableCell>
                      <TableCell className="text-xs">{entry.narration ?? "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(amt, currency)}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            entry.status === "posted"
                              ? "success"
                              : entry.status === "reversed"
                                ? "destructive"
                                : "warning"
                          }
                        >
                          {entry.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {entry.status === "draft" || entry.status === "pending_approval" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                if (!business || !user) return;
                                await getClientServices().accounting.approveAndPost(business.id, user.id, entry.id);
                                entriesQuery.refetch();
                              }}
                            >
                              <Check className="size-3.5" />
                              Post
                            </Button>
                          ) : null}
                          {entry.status === "posted" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                if (!business || !user) return;
                                await getClientServices().accounting.reverseEntry(business.id, user.id, entry.id, "Manual reversal");
                                entriesQuery.refetch();
                              }}
                            >
                              <RotateCcw className="size-3.5" />
                              Reverse
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
