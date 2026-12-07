'use client';
import { t } from '@/app/i18n/t';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DocTableItem, DocumentModel } from '@/app/interfaces/document.interface';
import { toolCategoryLabel } from '@/app/interfaces/reference.interface';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import { numberValue } from '@/app/service/common/converters';
import { fetchReceiveToolsPreview } from '@/app/service/documents/fetchReceiveToolsPreview';
import { getReceiveToolsReturnDateTime } from '@/app/service/documents/receiveToolsRent';
import {
  buildPickerRowsFromPreview,
  compareReceiveToolsPreviewRows,
  mergePickerSelectionsIntoDocument,
  PickerSelectionRow,
} from '@/app/service/documents/applyReceiveToolsPicker';
import { showMessage } from '@/app/service/common/showMessage';
import styles from './receiveToolsPickerModal.module.css';

interface ReceiveToolsPickerModalProps {
  open: boolean;
  currentDocument: DocumentModel;
  allDocItems: DocTableItem[];
  token: string | undefined;
  enterpriseId: number | null | undefined;
  setMainData: Function | undefined;
  onClose: () => void;
}

const formatDate = (ms?: number) => {
  if (!ms || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('ru-RU');
};

const rowKey = (row: PickerSelectionRow) =>
  `${row.sourceTransferDocId}:${row.analiticId}`;

const round2 = (n: number) => Math.round(n * 100) / 100;

export default function ReceiveToolsPickerModal({
  open,
  currentDocument,
  allDocItems,
  token,
  enterpriseId,
  setMainData,
  onClose,
}: ReceiveToolsPickerModalProps) {
  const { data: references } = useAllReferences(token);
  const [rows, setRows] = useState<PickerSelectionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  const referenceMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const ref of references || []) {
      if (ref.id) map.set(ref.id, ref.name || `ID ${ref.id}`);
    }
    return map;
  }, [references]);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setApplyError(null);
    try {
      const preview = await fetchReceiveToolsPreview(currentDocument, token, enterpriseId);
      const pickerRows = buildPickerRowsFromPreview(preview, allDocItems);
      setRows(pickerRows);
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
    }
  }, [open, loadPreview]);

  const sortedRows = useMemo(
    () => [...rows].sort(compareReceiveToolsPreviewRows),
    [rows],
  );

  const handleReturnQtyChange = (key: string, value: string) => {
    const parsed = value === '' ? 0 : Number(value);
    setRows((prev) =>
      prev.map((row) =>
        rowKey(row) === key
          ? { ...row, returnQty: Number.isFinite(parsed) ? parsed : 0 }
          : row,
      ),
    );
  };

  const isFullRemain = (row: PickerSelectionRow) => {
    const remain = Number(row.remainQty) || 0;
    const qty = Number(row.returnQty) || 0;
    return remain > 0 && Math.abs(qty - remain) < 0.0001;
  };

  const handleFullRemainToggle = (key: string, checked: boolean) => {
    setRows((prev) =>
      prev.map((row) =>
        rowKey(row) === key
          ? { ...row, returnQty: checked ? row.remainQty : 0 }
          : row,
      ),
    );
  };

  const handleFillAll = () => {
    setRows((prev) => prev.map((row) => ({ ...row, returnQty: row.remainQty })));
  };

  const handleApply = () => {
    const returnDateTime =
      Number(currentDocument?.docValues?.returnDateTime) ||
      Number(currentDocument?.date) ||
      0;

    const result = mergePickerSelectionsIntoDocument(
      currentDocument,
      sortedRows,
      returnDateTime,
    );
    if ('error' in result) {
      setApplyError(result.error);
      return;
    }

    setMainData?.('currentDocument', {
      ...currentDocument,
      docTableItems: result.docTableItems,
    });

    const updatedCount = rows.filter((r) => (Number(r.returnQty) || 0) > 0).length;
    showMessage(
      `Ko'chirildi: ${updatedCount} qator`,
      'success',
      setMainData,
    );
    onClose();
  };

  const hasSelection = rows.some((row) => (Number(row.returnQty) || 0) > 0);
  const returnDateTime = getReceiveToolsReturnDateTime(currentDocument);

  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter') return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const tag = target.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
    event.preventDefault();
    event.stopPropagation();
    if (loading || !hasSelection) return;
    handleApply();
  };

  if (!open) return null;

  return (
    <div className={styles.overlay}>
      <div className={styles.dialog} onKeyDown={handleDialogKeyDown}>
        <h3 className={styles.title}>{t("Мижоздаги ускуналарни танлаб олиш")}</h3>
        <p className={styles.subtitle}>
          {t("Мижозга топширилган сана бўйича партиялар. Олиш миқдорини киритинг.")}
        </p>

        <div className={styles.body}>
          {loading && <div className={styles.empty}>Yuklanmoqda…</div>}
          {!loading && loadError && <div className={styles.error}>{loadError}</div>}
          {!loading && !loadError && sortedRows.length === 0 && (
            <div className={styles.empty}>{t("Мижозда ochiq ускунalar yo&apos;q")}</div>
          )}
          {!loading && !loadError && sortedRows.length > 0 && (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.colName}>{t("Номи")}</th>
                  <th className={styles.colNum}>{t("Тури")}</th>
                  <th className={styles.colNum}>{t("Тариф")}</th>
                  <th className={styles.colNum}>{t("Олинган сана")}</th>
                  <th className={styles.colNum}>{t("Қайтариш санаси")}</th>
                  <th className={styles.colNum}>{t("Қолдиқ")}</th>
                  <th className={styles.colCheck}>{t("Тўлиқ")}</th>
                  <th className={styles.colQty}>{t("Кайтарилди")}</th>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((row) => {
                  const key = rowKey(row);
                  const name = referenceMap.get(row.analiticId) || `ID ${row.analiticId}`;
                  const category = toolCategoryLabel(row.toolCategory);
                  const shownTariff = row.tariffIsDaily
                    ? Number(row.dailyTariff) || 0
                    : round2((Number(row.hourlyTariff) || 0) * 24);
                  return (
                    <tr key={key}>
                      <td className={styles.colName}>
                        {name}
                        <span className={styles.docRef}>№{row.transferDocNumber}</span>
                      </td>
                      <td className={styles.colNum}>{category ? t(category) : '—'}</td>
                      <td className={styles.colNum}>{numberValue(shownTariff)} {t("сўм")}</td>
                      <td className={styles.colNum}>{formatDate(row.settlementDate)}</td>
                      <td className={styles.colNum}>{formatDate(returnDateTime)}</td>
                      <td className={styles.colNum}>{row.remainQty}</td>
                      <td className={styles.colCheck}>
                        <input
                          type="checkbox"
                          className={styles.fullCheck}
                          checked={isFullRemain(row)}
                          aria-label={t("Тўлиқ")}
                          onChange={(e) => handleFullRemainToggle(key, e.target.checked)}
                        />
                      </td>
                      <td className={styles.colQty}>
                        <input
                          type="text"
                          inputMode="decimal"
                          className={styles.qtyInput}
                          value={row.returnQty || ''}
                          onChange={(e) => handleReturnQtyChange(key, e.target.value)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {applyError && <div className={styles.error}>{applyError}</div>}
        </div>

        <div className={styles.footer}>
          <button
            type="button"
            className={styles.btn}
            onClick={handleFillAll}
            disabled={loading || rows.length === 0}
          >
            {t("Ҳаммасини тулдириш")}
          </button>
          <div className={styles.footerEnd}>
            <button type="button" className={styles.btn} onClick={onClose}>
              {t("Бекор қилиш")}
            </button>
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={handleApply}
              disabled={loading || !hasSelection}
            >
              {t("Ҳужжатга кучириш")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
