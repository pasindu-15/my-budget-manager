export type MonthId = string; // 'YYYY-MM'
export type CategoryKind = 'variable' | 'fixed';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  /** First month this category no longer appears in. */
  archivedFrom?: MonthId;
}

export interface Month {
  id: MonthId;
  createdAt: number;
}

/** A category's limit in one month. id = `${monthId}:${categoryId}`. */
export interface MonthLine {
  id: string;
  monthId: MonthId;
  categoryId: string;
  limit: number;
  sortOrder: number;
}

export interface Expense {
  id: string;
  monthId: MonthId;
  date: string; // 'YYYY-MM-DD'
  categoryId: string;
  amount: number;
  amountExpr?: string;
  note?: string;
  /** Set on expenses saved from a bill, e.g. 'keells:1000001:2026-11-14'. */
  billRef?: string;
  createdAt: number;
  updatedAt: number;
}

/** A learned "this bill item goes to this category" (spec FR-41). */
export interface ItemRule {
  id: string; // 'code:935008' or 'name:chicken full breast skinless'
  categoryId: string;
  label: string; // the item's description, for showing in Manage
  updatedAt: number;
}

export interface Meta {
  key: 'meta';
  schemaVersion: 1;
  onboarded: boolean;
  lastBackupAt?: number;
  backupBannerDismissedAt?: number;
  persistedStorage?: boolean;
}
