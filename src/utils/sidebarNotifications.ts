import type { ActiveMenuPage } from '../types/productionPlanning.ts';

export const SEEN_SIDEBAR_ITEMS_STORAGE_KEY = 'kartonyar_seen_sidebar_items_v1';

export type SeenItemsByPage = Partial<Record<ActiveMenuPage, string[]>>;
export type SeenSidebarItemsByUser = Record<string, SeenItemsByPage>;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const ALL_PAGES: readonly ActiveMenuPage[] = [
  'member_management',
  'system_backup',
  'activity_logs',
  'commercial_dashboard',
  'commercial_teams',
  'commercial_commissions',
  'production_planning',
  'order_approval',
  'completed_orders',
  'planning_dashboard',
  'planning_management',
  'sheet_management',
  'carton_management',
  'shipping_management',
];

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSeenSidebarItems(storage: StorageLike | null = getDefaultStorage()): SeenSidebarItemsByUser {
  if (!storage) return {};
  try {
    const raw = storage.getItem(SEEN_SIDEBAR_ITEMS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const clean: SeenSidebarItemsByUser = {};
    for (const [userKey, pagesObj] of Object.entries(parsed as Record<string, unknown>)) {
      if (userKey === '__proto__' || userKey === 'constructor' || userKey === 'prototype') continue;
      if (!pagesObj || typeof pagesObj !== 'object' || Array.isArray(pagesObj)) continue;
      const cleanPages: SeenItemsByPage = {};
      for (const page of ALL_PAGES) {
        const val = (pagesObj as Record<string, unknown>)[page];
        if (Array.isArray(val)) {
          cleanPages[page] = val.filter((item): item is string => typeof item === 'string');
        }
      }
      clean[userKey] = cleanPages;
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveSeenSidebarItems(
  store: SeenSidebarItemsByUser,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(SEEN_SIDEBAR_ITEMS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeUnreadCount(
  currentItemKeys: readonly string[],
  seenItemKeys?: readonly string[]
): number {
  if (currentItemKeys.length === 0) return 0;
  const seenSet = new Set(seenItemKeys ?? []);
  const counted = new Set<string>();
  let unread = 0;
  for (const key of currentItemKeys) {
    if (!seenSet.has(key) && !counted.has(key)) {
      counted.add(key);
      unread += 1;
    }
  }
  return unread;
}

export function computeAllUnreadCounts(
  pageItemKeys: Record<ActiveMenuPage, readonly string[]>,
  userSeenMap: SeenItemsByPage | undefined,
  activePage: ActiveMenuPage
): Record<ActiveMenuPage, number> {
  const result = {} as Record<ActiveMenuPage, number>;
  for (const page of ALL_PAGES) {
    result[page] =
      page === activePage ? 0 : computeUnreadCount(pageItemKeys[page] ?? [], userSeenMap?.[page]);
  }
  return result;
}

export function markPageItemsAsSeen(
  store: SeenSidebarItemsByUser,
  userKey: string,
  page: ActiveMenuPage,
  currentItemKeys: readonly string[]
): SeenSidebarItemsByUser {
  const uniqueKeys = Array.from(new Set(currentItemKeys));
  const existing = store[userKey]?.[page];
  if (
    existing &&
    existing.length === uniqueKeys.length &&
    uniqueKeys.every((key, index) => existing[index] === key)
  ) {
    return store;
  }

  return {
    ...store,
    [userKey]: {
      ...(store[userKey] ?? {}),
      [page]: uniqueKeys,
    },
  };
}
