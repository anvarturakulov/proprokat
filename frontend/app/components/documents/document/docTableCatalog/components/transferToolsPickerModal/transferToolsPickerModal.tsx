'use client';
import { t } from '@/app/i18n/t';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocTableItem, DocumentModel } from '@/app/interfaces/document.interface';
import {
  TOOL_CATEGORY_LABELS,
  ToolCategory,
  toolCategoryLabel,
} from '@/app/interfaces/reference.interface';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import { numberValue } from '@/app/service/common/converters';
import { fetchTransferToolsPreview } from '@/app/service/documents/fetchTransferToolsPreview';
import {
  buildTransferPickerRowsFromPreview,
  getTransferIssueQty,
  syncTransferPickerSelectionsIntoDocument,
  TransferPickerSelectionRow,
} from '@/app/service/documents/applyTransferToolsPicker';
import { showMessage } from '@/app/service/common/showMessage';
import styles from './transferToolsPickerModal.module.css';

interface TransferToolsPickerModalProps {
  open: boolean;
  currentDocument: DocumentModel;
  allDocItems: DocTableItem[];
  token: string | undefined;
  enterpriseId: number | null | undefined;
  setMainData: Function | undefined;
  onClose: () => void;
}

type CategoryFilter = 'ALL' | ToolCategory;

const CATEGORY_FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'ALL', label: 'Барчаси' },
  { id: ToolCategory.ELECTRIC, label: TOOL_CATEGORY_LABELS[ToolCategory.ELECTRIC] },
  { id: ToolCategory.CONSTRUCTION, label: TOOL_CATEGORY_LABELS[ToolCategory.CONSTRUCTION] },
];

const formatQty = (value: number) => {
  const rounded = Math.round((Number(value) || 0) * 100) / 100;
  return String(rounded);
};

const clampQty = (value: number, remain: number) => {
  if (!Number.isFinite(value) || value < 0) return 0;
  const cap = Number(remain) || 0;
  return Math.min(value, cap);
};

export default function TransferToolsPickerModal({
  open,
  currentDocument,
  allDocItems,
  token,
  enterpriseId,
  setMainData,
  onClose,
}: TransferToolsPickerModalProps) {
  const { data: references } = useAllReferences(token);
  const [rows, setRows] = useState<TransferPickerSelectionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('ALL');
  const [qtyDrafts, setQtyDrafts] = useState<Record<number, string>>({});
  const searchRef = useRef<HTMLInputElement>(null);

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
    setLoadError(null);
    setApplyError(null);
    try {
      const preview = await fetchTransferToolsPreview(currentDocument, token, enterpriseId);
      setRows(buildTransferPickerRowsFromPreview(preview, allDocItems));
    } catch (error: any) {
      const message =
        error?.response?.data?.message || error?.message || 'Yuklashda xatolik';
      setLoadError(message);
      setRows([]);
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
      setCategory('ALL');
      setQtyDrafts({});
    }
  }, [open, loadPreview]);

  useEffect(() => {
    if (open && !loading) {
      searchRef.current?.focus();
    }
  }, [open, loading]);

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      const nameA = referenceMap.get(a.analiticId)?.name || `ID ${a.analiticId}`;
      const nameB = referenceMap.get(b.analiticId)?.name || `ID ${b.analiticId}`;
      return nameA.localeCompare(nameB, 'uz');
    });
  }, [rows, referenceMap]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortedRows.filter((row) => {
      if (category !== 'ALL' && row.toolCategory !== category) return false;
      if (!query) return true;
      const info = referenceMap.get(row.analiticId);
      const name = (info?.name || `ID ${row.analiticId}`).toLowerCase();
      const article = (info?.article || '').toLowerCase();
      return name.includes(query) || article.includes(query);
    });
  }, [sortedRows, search, category, referenceMap]);

  const cartRows = useMemo(
    () =>
      sortedRows.filter(
        (row) => (Number(row.transferQty) || 0) > 0 || qtyDrafts[row.analiticId] !== undefined,
      ),
    [sortedRows, qtyDrafts],
  );

  const dailyTotal = useMemo(
    () =>
      cartRows.reduce((sum, row) => {
        const qty = Number(row.transferQty) || 0;
        const tariff = Number(row.dailyTariff) || 0;
        return sum + qty * tariff;
      }, 0),
    [cartRows],
  );

  const clearQtyDraft = (analiticId: number) => {
    setQtyDrafts((prev) => {
      if (prev[analiticId] === undefined) return prev;
      const next = { ...prev };
      delete next[analiticId];
      return next;
    });
  };

  const setTransferQty = (analiticId: number, next: number) => {
    setRows((prev) =>
      prev.map((row) =>
        row.analiticId === analiticId
          ? { ...row, transferQty: clampQty(next, row.remainQty) }
          : row,
      ),
    );
  };

  const bumpQty = (analiticId: number, delta: number) => {
    clearQtyDraft(analiticId);
    setRows((prev) =>
      prev.map((row) => {
        if (row.analiticId !== analiticId) return row;
        const current = Number(row.transferQty) || 0;
        return { ...row, transferQty: clampQty(current + delta, row.remainQty) };
      }),
    );
  };

  const handleQtyInput = (analiticId: number, remain: number, value: string) => {
    const normalized = value.replace(',', '.');
    const loose = normalized === '' || normalized === '.' || normalized.endsWith('.');
    const parsed = loose ? Number(normalized === '.' ? '' : normalized) : Number(normalized);
    const finite = Number.isFinite(parsed) ? parsed : 0;
    const clamped = clampQty(finite, remain);
    setTransferQty(analiticId, clamped);
    setQtyDrafts((prev) => ({
      ...prev,
      [analiticId]: clamped === finite ? normalized : formatQty(clamped),
    }));
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (filteredRows.length === 1) {
      bumpQty(filteredRows[0].analiticId, 1);
    }
  };

  const handleFillAll = () => {
    setQtyDrafts({});
    setRows((prev) => prev.map((row) => ({ ...row, transferQty: row.remainQty })));
  };

  const handleApply = async () => {
    setApplying(true);
    setApplyError(null);
    try {
      const result = await syncTransferPickerSelectionsIntoDocument(
        currentDocument,
        rows,
        token,
        enterpriseId,
      );
      if ('error' in result) {
        setApplyError(result.error);
        return;
      }

      setMainData?.('currentDocument', {
        ...currentDocument,
        docTableItems: result.docTableItems,
      });

      const updatedCount = rows.filter((r) => (Number(r.transferQty) || 0) > 0).length;
      showMessage(
        `Ko'chirildi: ${updatedCount} qator`,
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
    if ((Number(row.transferQty) || 0) > 0) return true;
    return getTransferIssueQty(allDocItems, row.analiticId) > 0;
  });
  const catalogEmpty = !loading && !loadError && sortedRows.length === 0;
  const filterEmpty = !loading && !loadError && sortedRows.length > 0 && filteredRows.length === 0;

  return (
    <div className={styles.overlay}>
      <div className={styles.dialog}>
        <header className={styles.header}>
          <h3 className={styles.title}>{t("Складдаги ускуналарни танлаб олиш")}</h3>
          <p className={styles.subtitle}>
            {t("Склад қолдиғи бўйича ускуналар. Узатиш миқдорини киритинг.")}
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
                onKeyDown={handleSearchKeyDown}
                aria-label={t("Қидириш…")}
                disabled={loading}
              />
              <div className={styles.chips} role="tablist">
                {CATEGORY_FILTERS.map((item) => {
                  const active = category === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={active ? styles.chipActive : styles.chip}
                      onClick={() => setCategory(item.id)}
                    >
                      {t(item.label)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.gridScroll}>
              {loading && <div className={styles.empty}>Yuklanmoqda…</div>}
              {!loading && loadError && <div className={styles.error}>{loadError}</div>}
              {catalogEmpty && (
                <div className={styles.empty}>{t("Складда қолдиқли ускуналар йўқ")}</div>
              )}
              {filterEmpty && <div className={styles.empty}>{t("Топилмади")}</div>}
              {!loading && !loadError && filteredRows.length > 0 && (
                <div className={styles.grid}>
                  {filteredRows.map((row) => {
                    const info = referenceMap.get(row.analiticId);
                    const name = info?.name || `ID ${row.analiticId}`;
                    const categoryName = toolCategoryLabel(row.toolCategory);
                    const qty = Number(row.transferQty) || 0;
                    const stock = Number(row.remainQty) || 0;
                    const available = Math.max(0, Math.round((stock - qty) * 100) / 100);
                    const atMax = qty >= stock;
                    return (
                      <div
                        key={row.analiticId}
                        className={qty > 0 ? styles.cardInCart : styles.card}
                        onClick={() => bumpQty(row.analiticId, 1)}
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
                          {categoryName ? <span>{t(categoryName)}</span> : null}
                          {categoryName ? <span className={styles.dot}>·</span> : null}
                          <span>{t("Мавжуд: {{v0}}", { v0: formatQty(available) })}</span>
                        </div>
                        <div className={styles.cardBottom}>
                          <div className={styles.price}>
                            {numberValue(row.dailyTariff)} {t("сўм/кун")}
                          </div>
                          <button
                            type="button"
                            className={styles.plus}
                            disabled={atMax || applying}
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
                const qty = Number(row.transferQty) || 0;
                const atMax = qty >= (Number(row.remainQty) || 0);
                return (
                  <div key={row.analiticId} className={styles.cartLine}>
                    <div className={styles.cartLineMain}>
                      <div className={styles.cartName}>{name}</div>
                      <div className={styles.cartTariff}>
                        {numberValue(row.dailyTariff)} {t("сўм/кун")}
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
                        aria-label={t("Топширилади")}
                        onChange={(event) =>
                          handleQtyInput(row.analiticId, row.remainQty, event.target.value)
                        }
                        onBlur={() => clearQtyDraft(row.analiticId)}
                      />
                      <button
                        type="button"
                        className={styles.stepBtn}
                        disabled={applying || atMax}
                        onClick={() => bumpQty(row.analiticId, 1)}
                        aria-label="+"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className={styles.removeBtn}
                        disabled={applying}
                        onClick={() => setTransferQty(row.analiticId, 0)}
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
                <span>{t("Кунлик жами")}</span>
                <strong>
                  {numberValue(Math.round(dailyTotal * 100) / 100)} {t("сўм")}
                </strong>
              </div>
              <p className={styles.totalHint}>{t("Кунлик тариф бўйича")}</p>
              {applyError && <div className={styles.error}>{applyError}</div>}
              <button
                type="button"
                className={styles.btnQuiet}
                onClick={handleFillAll}
                disabled={loading || applying || rows.length === 0}
              >
                {t("Ҳаммасини тулдириш")}
              </button>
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
