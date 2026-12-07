'use client';
import { t } from '@/app/i18n/t';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocTableItem, DocumentModel } from '@/app/interfaces/document.interface';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import { numberValue } from '@/app/service/common/converters';
import { fetchSaleTovarPreview } from '@/app/service/documents/fetchSaleTovarPreview';
import {
  buildSaleTovarPickerRowsFromPreview,
  SaleTovarPickerSelectionRow,
  syncSaleTovarPickerSelectionsIntoDocument,
} from '@/app/service/documents/applySaleTovarPicker';
import { showMessage } from '@/app/service/common/showMessage';
import styles from '../transferToolsPickerModal/transferToolsPickerModal.module.css';

interface SaleTovarPickerModalProps {
  open: boolean;
  currentDocument: DocumentModel;
  allDocItems: DocTableItem[];
  token: string | undefined;
  enterpriseId: number | null | undefined;
  setMainData: Function | undefined;
  onClose: () => void;
}

const formatQty = (value: number) => {
  const rounded = Math.round((Number(value) || 0) * 100) / 100;
  return String(rounded);
};

const clampQty = (value: number, remain: number) => {
  if (!Number.isFinite(value) || value < 0) return 0;
  const cap = Number(remain) || 0;
  return Math.min(value, cap);
};

const hasSalePrice = (row: SaleTovarPickerSelectionRow) =>
  (Number(row.salePrice) || 0) > 0;

const referenceName = (
  analiticId: number,
  referenceMap: Map<number, { name: string; article: string }>,
) => referenceMap.get(analiticId)?.name || `ID ${analiticId}`;

const compareByReferenceName = (
  a: SaleTovarPickerSelectionRow,
  b: SaleTovarPickerSelectionRow,
  referenceMap: Map<number, { name: string; article: string }>,
) =>
  referenceName(a.analiticId, referenceMap).localeCompare(
    referenceName(b.analiticId, referenceMap),
    'uz',
  );

const initialCartOrder = (
  source: SaleTovarPickerSelectionRow[],
  docItems: DocTableItem[],
) => {
  const selected = new Set(
    source
      .filter((row) => (Number(row.saleQty) || 0) > 0)
      .map((row) => row.analiticId),
  );
  const order: number[] = [];
  const seen = new Set<number>();
  for (const item of docItems) {
    const id = Number(item.analiticId) || 0;
    if (!id || !selected.has(id) || seen.has(id)) continue;
    order.push(id);
    seen.add(id);
  }
  for (const row of source) {
    if (!selected.has(row.analiticId) || seen.has(row.analiticId)) continue;
    order.push(row.analiticId);
    seen.add(row.analiticId);
  }
  return order;
};

export default function SaleTovarPickerModal({
  open,
  currentDocument,
  allDocItems,
  token,
  enterpriseId,
  setMainData,
  onClose,
}: SaleTovarPickerModalProps) {
  const { data: references } = useAllReferences(token);
  const [rows, setRows] = useState<SaleTovarPickerSelectionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [qtyDrafts, setQtyDrafts] = useState<Record<number, string>>({});
  const [cartOrder, setCartOrder] = useState<number[]>([]);
  const cartDirtyRef = useRef(false);
  const rowsRef = useRef<SaleTovarPickerSelectionRow[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  rowsRef.current = rows;

  const referenceMap = useMemo(() => {
    const map = new Map<number, { name: string; article: string }>();
    for (const ref of references || []) {
      if (ref.id) {
        map.set(ref.id, {
          name: ref.name || `ID ${ref.id}`,
          article: (ref.article || '').trim(),
        });
      }
    }
    return map;
  }, [references]);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    cartDirtyRef.current = false;
    setLoadError(null);
    setApplyError(null);
    try {
      const preview = await fetchSaleTovarPreview(currentDocument, token, enterpriseId);
      const built = buildSaleTovarPickerRowsFromPreview(preview, allDocItems);
      rowsRef.current = built;
      setRows(built);
      if (!cartDirtyRef.current) {
        setCartOrder(initialCartOrder(built, allDocItems));
      }
    } catch (error: any) {
      const message =
        error?.response?.data?.message || error?.message || 'Yuklashda xatolik';
      setLoadError(message);
      rowsRef.current = [];
      setRows([]);
      setCartOrder([]);
    } finally {
      setLoading(false);
    }
  }, [currentDocument, allDocItems, enterpriseId, token]);

  useEffect(() => {
    if (open) {
      loadPreview();
    } else {
      setRows([]);
      setLoadError(null);
      setApplyError(null);
      setSearch('');
      setQtyDrafts({});
      setCartOrder([]);
      cartDirtyRef.current = false;
    }
  }, [open, loadPreview]);

  useEffect(() => {
    if (open && !loading) {
      searchRef.current?.focus();
    }
  }, [open, loading]);

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => compareByReferenceName(a, b, referenceMap));
  }, [rows, referenceMap]);

  useEffect(() => {
    if (!open || loading || cartDirtyRef.current) return;
    const selected = initialCartOrder(rowsRef.current, allDocItems);
    setCartOrder((current) => {
      if (
        current.length === selected.length &&
        current.every((id, index) => id === selected[index])
      ) {
        return current;
      }
      return selected;
    });
  }, [open, loading, allDocItems]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortedRows.filter((row) => {
      if (!query) return true;
      const info = referenceMap.get(row.analiticId);
      const name = (info?.name || `ID ${row.analiticId}`).toLowerCase();
      const article = (info?.article || '').toLowerCase();
      return name.includes(query) || article.includes(query);
    });
  }, [sortedRows, search, referenceMap]);

  const unitPrice = useCallback(
    (row: SaleTovarPickerSelectionRow) => {
      const existing = allDocItems.find(
        (item) => item.analiticId === row.analiticId && Number(item.price) > 0,
      );
      if (existing) return Number(existing.price);
      return Number(row.salePrice) || 0;
    },
    [allDocItems],
  );

  const cartRows = useMemo(() => {
    const byId = new Map(rows.map((row) => [row.analiticId, row]));
    const visible = (row: SaleTovarPickerSelectionRow) =>
      (Number(row.saleQty) || 0) > 0 || qtyDrafts[row.analiticId] !== undefined;
    const ordered: SaleTovarPickerSelectionRow[] = [];
    const seen = new Set<number>();
    for (const id of cartOrder) {
      const row = byId.get(id);
      if (!row || !visible(row)) continue;
      ordered.push(row);
      seen.add(id);
    }
    for (const row of rows) {
      if (seen.has(row.analiticId) || !visible(row)) continue;
      ordered.push(row);
    }
    return ordered;
  }, [rows, cartOrder, qtyDrafts]);

  const saleTotal = useMemo(
    () =>
      cartRows.reduce((sum, row) => {
        const qty = Number(row.saleQty) || 0;
        return sum + qty * unitPrice(row);
      }, 0),
    [cartRows, unitPrice],
  );

  const clearQtyDraft = (analiticId: number) => {
    setQtyDrafts((prev) => {
      if (prev[analiticId] === undefined) return prev;
      const next = { ...prev };
      delete next[analiticId];
      return next;
    });
  };

  const rememberCart = (analiticId: number, prevQty: number, nextQty: number) => {
    if (prevQty <= 0 && nextQty > 0) {
      cartDirtyRef.current = true;
      setCartOrder((order) => (order.includes(analiticId) ? order : [...order, analiticId]));
      return;
    }
    if (prevQty > 0 && nextQty <= 0) {
      cartDirtyRef.current = true;
      setCartOrder((order) => order.filter((id) => id !== analiticId));
    }
  };

  const setSaleQty = (analiticId: number, next: number, keepZeroInCart = false) => {
    const current = rowsRef.current.find((row) => row.analiticId === analiticId);
    if (!current) return;
    const prevQty = Number(current.saleQty) || 0;
    let saleQty = clampQty(next, current.remainQty);
    if (!hasSalePrice(current) && saleQty > prevQty) {
      saleQty = prevQty;
    }
    cartDirtyRef.current = true;
    const nextRows = rowsRef.current.map((row) =>
      row.analiticId === analiticId ? { ...row, saleQty } : row,
    );
    rowsRef.current = nextRows;
    setRows(nextRows);
    if (keepZeroInCart && saleQty <= 0) return;
    rememberCart(analiticId, prevQty, saleQty);
  };

  const bumpQty = (analiticId: number, delta: number) => {
    clearQtyDraft(analiticId);
    const current = rowsRef.current.find((row) => row.analiticId === analiticId);
    if (!current) return;
    const prevQty = Number(current.saleQty) || 0;
    if (delta > 0 && !hasSalePrice(current)) return;
    const saleQty = clampQty(prevQty + delta, current.remainQty);
    cartDirtyRef.current = true;
    const nextRows = rowsRef.current.map((row) =>
      row.analiticId === analiticId ? { ...row, saleQty } : row,
    );
    rowsRef.current = nextRows;
    setRows(nextRows);
    rememberCart(analiticId, prevQty, saleQty);
  };

  const handleQtyInput = (analiticId: number, remain: number, value: string) => {
    const current = rowsRef.current.find((row) => row.analiticId === analiticId);
    const prevQty = Number(current?.saleQty) || 0;
    const normalized = value.replace(',', '.');
    const loose = normalized === '' || normalized === '.' || normalized.endsWith('.');
    const parsed = loose ? Number(normalized === '.' ? '' : normalized) : Number(normalized);
    const finite = Number.isFinite(parsed) ? parsed : 0;
    let clamped = clampQty(finite, remain);
    if (current && !hasSalePrice(current) && clamped > prevQty) {
      clamped = prevQty;
    }
    setSaleQty(analiticId, clamped, true);
    setQtyDrafts((prev) => ({
      ...prev,
      [analiticId]: clamped === finite ? normalized : formatQty(clamped),
    }));
  };

  const handleApply = () => {
    setApplying(true);
    setApplyError(null);
    try {
      const byId = new Map(rows.map((row) => [row.analiticId, row]));
      const seen = new Set<number>();
      const selections: SaleTovarPickerSelectionRow[] = [];
      for (const id of cartOrder) {
        const row = byId.get(id);
        if (!row || seen.has(id)) continue;
        selections.push(row);
        seen.add(id);
      }
      for (const row of rows) {
        if (seen.has(row.analiticId)) continue;
        const qty = Number(row.saleQty) || 0;
        const inDocument = allDocItems.some((item) => item.analiticId === row.analiticId);
        if (qty > 0 || inDocument) {
          selections.push(row);
          seen.add(row.analiticId);
        }
      }

      const result = syncSaleTovarPickerSelectionsIntoDocument(currentDocument, selections);
      if ('error' in result) {
        setApplyError(result.error);
        return;
      }

      setMainData?.('currentDocument', {
        ...currentDocument,
        docTableItems: result.docTableItems,
      });

      const updatedCount = rows.filter((row) => (Number(row.saleQty) || 0) > 0).length;
      showMessage(
        t("Ҳужжатга кўчирилди: {{v0}}", { v0: updatedCount }),
        'success',
        setMainData,
      );
      onClose();
    } catch (error: any) {
      setApplyError(error?.message || 'Xatolik yuz berdi');
    } finally {
      setApplying(false);
    }
  };

  if (!open) return null;

  const canApply = rows.some((row) => {
    if ((Number(row.saleQty) || 0) > 0) return true;
    return allDocItems.some((item) => item.analiticId === row.analiticId);
  });

  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter') return;
    const target = event.target as HTMLElement | null;
    const button = target?.closest('button');
    const plusButton = Boolean(button?.classList.contains(styles.plus));
    if (button && !plusButton) return;

    if (!loading && !applying && canApply) {
      event.preventDefault();
      handleApply();
      return;
    }

    if (
      target === searchRef.current &&
      filteredRows.length === 1 &&
      hasSalePrice(filteredRows[0]) &&
      !loading &&
      !applying
    ) {
      event.preventDefault();
      bumpQty(filteredRows[0].analiticId, 1);
    }
  };

  const catalogEmpty = !loading && !loadError && sortedRows.length === 0;
  const filterEmpty = !loading && !loadError && sortedRows.length > 0 && filteredRows.length === 0;

  return (
    <div className={styles.overlay}>
      <div className={styles.dialog} onKeyDown={handleDialogKeyDown}>
        <header className={styles.header}>
          <h3 className={styles.title}>{t("Складдаги товарларни танлаб олиш")}</h3>
          <p className={styles.subtitle}>
            {t("Склад қолдиғи бўйича товарлар. Нарх — Сотиш нархи.")}
          </p>
        </header>

        <div className={styles.workspace}>
          <section className={styles.catalog}>
            <div className={styles.toolbar}>
              <input
                ref={searchRef}
                type="search"
                className={styles.search}
                placeholder={t("Қидириш…")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label={t("Қидириш…")}
                disabled={loading}
              />
            </div>

            <div className={styles.gridScroll}>
              {loading && <div className={styles.empty}>Yuklanmoqda…</div>}
              {!loading && loadError && <div className={styles.error}>{loadError}</div>}
              {catalogEmpty && (
                <div className={styles.empty}>{t("Складда қолдиқли товарлар йўқ")}</div>
              )}
              {filterEmpty && <div className={styles.empty}>{t("Топилмади")}</div>}
              {!loading && !loadError && filteredRows.length > 0 && (
                <div className={styles.grid}>
                  {filteredRows.map((row) => {
                    const info = referenceMap.get(row.analiticId);
                    const name = info?.name || `ID ${row.analiticId}`;
                    const qty = Number(row.saleQty) || 0;
                    const stock = Number(row.remainQty) || 0;
                    const available = Math.max(0, Math.round((stock - qty) * 100) / 100);
                    const priced = hasSalePrice(row);
                    const atMax = qty >= stock;
                    return (
                      <div
                        key={row.analiticId}
                        className={
                          !priced
                            ? `${styles.card} ${styles.cardDisabled}`
                            : qty > 0
                              ? styles.cardInCart
                              : styles.card
                        }
                        onClick={() => {
                          if (priced) bumpQty(row.analiticId, 1);
                        }}
                      >
                        <div className={styles.cardTop}>
                          <div className={styles.cardName}>{name}</div>
                          {qty > 0 && (
                            <span className={styles.badge}>
                              {t("Саватча")}: {formatQty(qty)}
                            </span>
                          )}
                        </div>
                        <div className={styles.cardMeta}>
                          <span>{t("Мавжуд: {{v0}}", { v0: formatQty(available) })}</span>
                        </div>
                        <div className={styles.cardBottom}>
                          {priced ? (
                            <div className={styles.price}>
                              {numberValue(row.salePrice)} {t("сўм")}
                            </div>
                          ) : (
                            <div className={styles.priceMissing}>{t("Нарх йўқ")}</div>
                          )}
                          <button
                            type="button"
                            className={styles.plus}
                            disabled={!priced || atMax || applying}
                            aria-label="+"
                            onClick={(event) => {
                              event.stopPropagation();
                              bumpQty(row.analiticId, 1);
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <aside className={styles.cart}>
            <div className={styles.cartHead}>{t("Саватча")}</div>
            <div className={styles.cartBody}>
              {cartRows.length === 0 && (
                <div className={styles.cartEmpty}>{t("Саватча буш")}</div>
              )}
              {cartRows.map((row) => {
                const info = referenceMap.get(row.analiticId);
                const name = info?.name || `ID ${row.analiticId}`;
                const qty = Number(row.saleQty) || 0;
                const price = unitPrice(row);
                const atMax = qty >= (Number(row.remainQty) || 0);
                const lineTotal = Math.round(qty * price * 100) / 100;
                return (
                  <div key={row.analiticId} className={styles.cartLine}>
                    <div className={styles.cartLineMain}>
                      <div className={styles.cartName}>{name}</div>
                      <div className={styles.cartTariff}>
                        {numberValue(price)} {t("сўм")} · {numberValue(lineTotal)} {t("сўм")}
                      </div>
                    </div>
                    <div className={styles.stepper}>
                      <button
                        type="button"
                        className={styles.stepBtn}
                        disabled={applying || qty <= 0}
                        onClick={() => bumpQty(row.analiticId, -1)}
                        aria-label="-"
                      >
                        −
                      </button>
                      <input
                        type="text"
                        inputMode="decimal"
                        className={styles.qtyInput}
                        value={qtyDrafts[row.analiticId] ?? formatQty(qty)}
                        disabled={applying}
                        aria-label={t("Миқдор")}
                        onChange={(event) =>
                          handleQtyInput(row.analiticId, row.remainQty, event.target.value)
                        }
                        onBlur={() => {
                          clearQtyDraft(row.analiticId);
                          const qty =
                            Number(
                              rowsRef.current.find((item) => item.analiticId === row.analiticId)
                                ?.saleQty,
                            ) || 0;
                          if (qty <= 0) {
                            cartDirtyRef.current = true;
                            setCartOrder((order) => order.filter((id) => id !== row.analiticId));
                          }
                        }}
                      />
                      <button
                        type="button"
                        className={styles.stepBtn}
                        disabled={applying || atMax || !hasSalePrice(row)}
                        onClick={() => bumpQty(row.analiticId, 1)}
                        aria-label="+"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className={styles.removeBtn}
                        disabled={applying}
                        onClick={() => setSaleQty(row.analiticId, 0)}
                        aria-label={t("Ўчириш")}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={styles.cartFoot}>
              <div className={styles.totalRow}>
                <span>{t("Жами")}</span>
                <strong>
                  {numberValue(Math.round(saleTotal * 100) / 100)} {t("сўм")}
                </strong>
              </div>
              <p className={styles.totalHint}>{t("Сотиш нархи бўйича")}</p>
              {applyError && <div className={styles.error}>{applyError}</div>}
              <div className={styles.cartActions}>
                <button type="button" className={styles.btn} onClick={onClose} disabled={applying}>
                  {t("Бекор қилиш")}
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={handleApply}
                  disabled={loading || applying || !canApply}
                >
                  {t("Ҳужжатга кучириш")}
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
