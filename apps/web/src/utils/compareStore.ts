import { useEffect, useState } from 'react';
import { CATEGORY_LABELS, PublicProductDto } from '../services/catalogApi';

const COMPARE_STORAGE_KEY = 'dacn2_compare_selection_v1';
const COMPARE_CHANGE_EVENT = 'dacn2:compare-selection-changed';
export const MAX_COMPARE_PRODUCTS = 3;

function readStoredCompareList(): PublicProductDto[] {
  try {
    const raw = localStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as PublicProductDto[]).slice(0, MAX_COMPARE_PRODUCTS)
      : [];
  } catch {
    return [];
  }
}

function writeStoredCompareList(items: PublicProductDto[]): void {
  try {
    localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors cleanly
  }
  window.dispatchEvent(new CustomEvent(COMPARE_CHANGE_EVENT));
}

export interface CompareToggleResult {
  ok: boolean;
  action: 'added' | 'removed' | 'rejected';
  message: string;
}

/**
 * Toggles a product in the persisted same-category compare tray (max 3 items, `D-043`).
 */
export function toggleCompareSelection(product: PublicProductDto): CompareToggleResult {
  const current = readStoredCompareList();
  const exists = current.some((item) => item.id === product.id);

  if (exists) {
    const next = current.filter((item) => item.id !== product.id);
    writeStoredCompareList(next);
    return {
      ok: true,
      action: 'removed',
      message: `Đã bỏ "${product.name}" khỏi bàn cân AI.`,
    };
  }

  if (current.length > 0 && current[0].category !== product.category) {
    return {
      ok: false,
      action: 'rejected',
      message: `Bàn cân chỉ so sánh sản phẩm CÙNG NGÀNH (${CATEGORY_LABELS[current[0].category]}). Hãy bỏ chọn nhóm cũ trước khi thêm ${CATEGORY_LABELS[product.category]}.`,
    };
  }

  if (current.length >= MAX_COMPARE_PRODUCTS) {
    return {
      ok: false,
      action: 'rejected',
      message: `Tối đa ${MAX_COMPARE_PRODUCTS} sản phẩm trong một lần so sánh. Hãy bỏ bớt 1 sản phẩm trước.`,
    };
  }

  writeStoredCompareList([...current, product]);
  return {
    ok: true,
    action: 'added',
    message: `Đã thêm "${product.name}" vào bàn cân (${current.length + 1}/${MAX_COMPARE_PRODUCTS}).`,
  };
}

export function removeCompareSelection(productId: string): void {
  const current = readStoredCompareList();
  writeStoredCompareList(current.filter((item) => item.id !== productId));
}

export function clearCompareSelection(): void {
  writeStoredCompareList([]);
}

export function setCompareSelectionList(items: PublicProductDto[]): void {
  if (items.length === 0) {
    writeStoredCompareList([]);
    return;
  }
  const targetCategory = items[0].category;
  const normalized = items
    .filter((item) => item.category === targetCategory)
    .slice(0, MAX_COMPARE_PRODUCTS);
  writeStoredCompareList(normalized);
}

/**
 * Shared React hook synchronizing the Bàn cân AI product tray across pages (`Catalog`, `PDP`, `/compare`).
 */
export function useCompareSelection() {
  const [items, setItems] = useState<PublicProductDto[]>(() =>
    readStoredCompareList(),
  );

  useEffect(() => {
    const sync = () => setItems(readStoredCompareList());
    window.addEventListener(COMPARE_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(COMPARE_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    items,
    activeCategory: items.length > 0 ? items[0].category : null,
    isSelected: (productId: string) => items.some((p) => p.id === productId),
    toggle: toggleCompareSelection,
    remove: removeCompareSelection,
    clear: clearCompareSelection,
    setList: setCompareSelectionList,
  };
}
