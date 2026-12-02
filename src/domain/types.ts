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
  createdAt: number;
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
