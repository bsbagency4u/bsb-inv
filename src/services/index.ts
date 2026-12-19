import { getClientRepositories } from "@/repositories/client";
import type { Repositories } from "@/repositories/types";
import { AuthService } from "./auth.service";
import { AuditService } from "./audit.service";
import { BusinessService } from "./business.service";
import { ProfileService } from "./profile.service";
import { DashboardService } from "./dashboard.service";
import { SearchService } from "./search.service";
import { ProductService } from "./product.service";
import { InventoryService } from "./inventory.service";
import { PartyService } from "./party.service";
import { TransactionService } from "./transaction.service";
import { LedgerService } from "./ledger.service";
import { ReportService } from "./report.service";
import { NotificationService } from "./notification.service";
import { StorageService } from "./storage.service";
import { GstEngine } from "./gst.service";
import { GstComplianceService } from "./compliance.service";
import { TeamService } from "./team.service";
import { AuthorizationService } from "./authorization.service";
import { AccountingService } from "./accounting.service";

export interface Services {
  repos: Repositories;
  auth: AuthService;
  audits: AuditService;
  businesses: BusinessService;
  profiles: ProfileService;
  dashboard: DashboardService;
  search: SearchService;
  products: ProductService;
  inventory: InventoryService;
  storage: StorageService;
  parties: PartyService;
  transactions: TransactionService;
  ledger: LedgerService;
  reports: ReportService;
  notifications: NotificationService;
  gst: GstEngine;
  compliance: GstComplianceService;
  team: TeamService;
  authorization: AuthorizationService;
  accounting: AccountingService;
}

function buildServices(repos: Repositories): Services {
  const audits = new AuditService(repos);
  const authorization = new AuthorizationService(repos);
  const businesses = new BusinessService(repos, audits, authorization);
  const profiles = new ProfileService(repos, audits);
  const notifications = new NotificationService(repos);
  const products = new ProductService(repos, audits, notifications, authorization);
  const inventory = new InventoryService(repos, audits, notifications, authorization);
  const parties = new PartyService(repos, audits, authorization);
  const accounting = new AccountingService(repos, audits, authorization);
  const transactions = new TransactionService(repos, audits, notifications, authorization, accounting);
  const ledger = new LedgerService(repos, authorization);
  return {
    repos,
    auth: new AuthService(repos.profiles),
    audits,
    businesses,
    profiles,
    dashboard: new DashboardService(repos, { inventory, businesses, authorization }),
    search: new SearchService(repos),
    products,
    inventory,
    storage: new StorageService(),
    parties,
    transactions,
    ledger,
    reports: new ReportService(repos),
    notifications,
    gst: new GstEngine(),
    compliance: new GstComplianceService(repos, audits, authorization),
    team: new TeamService(repos, audits),
    authorization,
    accounting,
  };
}

let clientServices: Services | null = null;

/** Client-side service container (singleton per runtime). */
export function getClientServices(): Services {
  if (!clientServices) {
    clientServices = buildServices(getClientRepositories());
  }
  return clientServices;
}

/** Build a fresh service container bound to explicit repositories (server, tests). */
export function createServices(repos: Repositories): Services {
  return buildServices(repos);
}
