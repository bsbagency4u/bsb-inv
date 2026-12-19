"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, AlertTriangle } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/states/loading-state";
import { formatCurrency } from "@/lib/utils";
import { defaultPeriod } from "@/reports/stock-math";

export default function AccountingDashboardPage() {
  const { business } = useSession();
  const period = React.useMemo(() => defaultPeriod(), []);
  const currency = business?.currency ?? "INR";

  const query = useQuery({
    queryKey: ["accounting-dashboard", business?.id, period],
    enabled: Boolean(business),
    queryFn: async () => {
      const svc = getClientServices().accounting;
      const [accounts, entries, tb, pnl, bs] = await Promise.all([
        svc.listAccounts(business!.id),
        svc.listJournalEntries(business!.id),
        svc.trialBalance(business!.id, period.from, period.to),
        svc.profitAndLoss(business!.id, period.from, period.to),
        svc.balanceSheet(business!.id, period.to),
      ]);
      return { accounts, entries, tb, pnl, bs };
    },
  });

  return (
    <div>
      <PageHeader
        title="Accounting & Finance"
        description="Double-entry general ledger, vouchers, banking reconciliation, and financial statements."
        actions={
          <div className="flex gap-2">
            <Link href="/accounting/vouchers"><Button size="sm">New Voucher</Button></Link>
            <Link href="/accounting/reports"><Button variant="outline" size="sm">Financial Reports</Button></Link>
          </div>
        }
      />

      <div className="space-y-6 p-6">
        {query.isLoading || !query.data ? (
          <LoadingState label="Loading accounting summary…" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-4">
              {query.data.tb.isBalanced && query.data.bs.isBalanced ? (
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="size-3.5" />
                  Trial Balance & Balance Sheet Balanced
                </Badge>
              ) : (
                <Badge variant="destructive" className="gap-1">
                  <AlertTriangle className="size-3.5" />
                  Out of Balance — Check Opening/Entries
                </Badge>
              )}
              <Badge variant="secondary">{query.data.accounts.length} Ledger Accounts</Badge>
              <Badge variant="secondary">{query.data.entries.length} Journal Entries</Badge>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-border bg-surface p-4">
                <p className="text-xs text-muted-foreground">Total Assets</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(query.data.bs.totalAssets, currency)}</p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-4">
                <p className="text-xs text-muted-foreground">Total Liabilities</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(query.data.bs.totalLiabilities, currency)}</p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-4">
                <p className="text-xs text-muted-foreground">Period Income</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(query.data.pnl.totalIncome, currency)}</p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-4">
                <p className="text-xs text-muted-foreground">Net Profit / (Loss)</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(query.data.pnl.netProfit, currency)}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {[
                { title: "Chart of Accounts", desc: "Manage Assets, Liabilities, Equity, Income & Expense accounts", href: "/accounting/coa" },
                { title: "Vouchers & Journal Entries", desc: "Post Payment, Receipt, Contra, Journal, Debit/Credit Notes", href: "/accounting/vouchers" },
                { title: "Banking & Reconciliation", desc: "Import CSV bank statements & match ledger entries", href: "/accounting/banking" },
                { title: "General Ledger", desc: "Inspect account-wise chronological Dr/Cr & running balance", href: "/accounting/ledgers" },
                { title: "Financial Statements", desc: "Trial Balance, P&L, Balance Sheet & Export", href: "/accounting/reports" },
                { title: "Period Locks & FY Control", desc: "Lock/unlock Indian Financial Years (Apr–Mar)", href: "/accounting/settings" },
              ].map((card) => (
                <Link
                  key={card.href}
                  href={card.href}
                  className="group flex items-center justify-between rounded-lg border border-border bg-surface p-4 transition hover:border-primary"
                >
                  <div>
                    <div className="font-semibold text-foreground group-hover:text-primary">{card.title}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{card.desc}</div>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
