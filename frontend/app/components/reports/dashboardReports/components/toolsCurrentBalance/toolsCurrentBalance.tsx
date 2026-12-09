'use client';
import { t } from '@/app/i18n/t';

import { useCallback, useMemo, useState } from 'react';
import {
  ToolsCurrentBalanceProps,
  ToolsCurrentBalanceRow,
  ToolsCurrentBalanceValues,
} from './toolsCurrentBalance.props';
import styles from './toolsCurrentBalance.module.css';
import { useAppContext } from '@/app/context/app.context';
import { useEnterpriseName } from '../../hooks/useEnterpriseName';
import { getInformation } from '@/app/service/reports/getInformation';
import { numberValue } from '@/app/service/common/converters';
import { formatDisplayDateTime } from '@/app/utils/formatDisplayDate';
import { formatDateTimeForInput, parseDateTimeInputValue } from '@/app/utils/datetimeInput';
import { nowMs } from '@/app/utils/serverNow';
import { AtClientDetailsModal } from './AtClientDetailsModal';

function toDatetimeLocalValue(ms: number): string {
  return formatDateTimeForInput(ms);
}

function fromDatetimeLocalValue(value: string): number {
  return parseDateTimeInputValue(value) ?? 0;
}

const QTY_EPS = 1e-9;

function sumRows(rows: ToolsCurrentBalanceRow[]) {
  return rows.reduce(
    (acc, row) => {
      acc.warehouseQty += Number(row.warehouseQty) || 0;
      acc.atClientQty += Number(row.atClientQty) || 0;
      acc.totalQty += Number(row.totalQty) || 0;
      acc.warehouseSum += Number(row.warehouseSum) || 0;
      return acc;
    },
    {
      warehouseQty: 0,
      atClientQty: 0,
      totalQty: 0,
      warehouseSum: 0,
    },
  );
}

function filterTree(
  nodes: ToolsCurrentBalanceRow[],
  showZeros: boolean,
): ToolsCurrentBalanceRow[] {
  const result: ToolsCurrentBalanceRow[] = [];
  for (const node of nodes) {
    if (node.isFolder) {
      const children = filterTree(node.children ?? [], showZeros);
      if (children.length === 0) continue;
      result.push({ ...node, ...sumRows(children), children });
      continue;
    }
    if (showZeros || Math.abs(Number(node.totalQty) || 0) > QTY_EPS) {
      result.push(node);
    }
  }
  return result;
}

function collectFolderIds(nodes: ToolsCurrentBalanceRow[]): number[] {
  const ids: number[] = [];
  for (const node of nodes) {
    if (!node.isFolder) continue;
    ids.push(node.toolId);
    ids.push(...collectFolderIds(node.children ?? []));
  }
  return ids;
}

export const ToolsCurrentBalance = ({
  data,
  className,
  ...props
}: ToolsCurrentBalanceProps): JSX.Element => {
  const { mainData, setMainData } = useAppContext();
  const enterpriseName = useEnterpriseName();

  const [asOfLocal, setAsOfLocal] = useState(() =>
    toDatetimeLocalValue(nowMs()),
  );
  const [showZeros, setShowZeros] = useState(false);
  const [expandedState, setExpandedState] = useState<{
    rows: ToolsCurrentBalanceRow[] | undefined;
    ids: Set<number>;
  }>({ rows: undefined, ids: new Set() });
  const [detailRow, setDetailRow] = useState<ToolsCurrentBalanceRow | null>(
    null,
  );

  const report = Array.isArray(data)
    ? data.find(
        (item: { reportType?: string }) =>
          item?.reportType === 'TOOLSCURRENTBALANCE',
      )
    : null;
  const values = report?.values as ToolsCurrentBalanceValues | undefined;

  const asOfMs = useMemo(() => {
    if (values?.balanceDate) return Number(values.balanceDate);
    return fromDatetimeLocalValue(asOfLocal);
  }, [values?.balanceDate, asOfLocal]);

  const loadData = useCallback(() => {
    const asOf = fromDatetimeLocalValue(asOfLocal);
    if (!asOf) {
      return;
    }

    getInformation(setMainData, mainData, asOf);
  }, [asOfLocal, mainData, setMainData]);

  const openAtClientDetails = (row: ToolsCurrentBalanceRow) => {
    if (Math.abs(Number(row.atClientQty) || 0) <= 1e-9) return;
    setDetailRow(row);
  };

  const visibleRows = useMemo(
    () => filterTree(values?.rows ?? [], showZeros),
    [values?.rows, showZeros],
  );

  const visibleTotals = useMemo(() => sumRows(visibleRows), [visibleRows]);

  const expanded =
    expandedState.rows === values?.rows
      ? expandedState.ids
      : new Set(collectFolderIds(values?.rows ?? []));

  const toggleFolder = (folderId: number) => {
    setExpandedState((prev) => {
      const next =
        prev.rows === values?.rows
          ? new Set(prev.ids)
          : new Set(collectFolderIds(values?.rows ?? []));
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return { rows: values?.rows, ids: next };
    });
  };

  let leafIndex = 0;
  const renderRows = (
    nodes: ToolsCurrentBalanceRow[],
    depth: number,
  ): JSX.Element[] => {
    const rendered: JSX.Element[] = [];
    for (const row of nodes) {
      const indent = (
        <span
          className={styles.indent}
          style={{ width: depth * 16, display: 'inline-block' }}
        />
      );

      if (row.isFolder) {
        const isOpen = expanded.has(row.toolId);
        const hasChildren = Boolean(row.children?.length);
        rendered.push(
          <tr key={`folder-${row.toolId}`} className={styles.folderRow}>
            <td className={`${styles.center} ${styles.indexCol}`} />
            <td />
            <td className={styles.nameCell}>
              {indent}
              {hasChildren ? (
                <button
                  type="button"
                  className={styles.expandBtn}
                  onClick={() => toggleFolder(row.toolId)}
                  aria-label={isOpen ? 'collapse' : 'expand'}
                >
                  {isOpen ? '−' : '+'}
                </button>
              ) : (
                <span className={styles.expandBtn} style={{ visibility: 'hidden' }}>
                  +
                </span>
              )}
              {row.toolName}
            </td>
            <td className={styles.numeric}>
              {numberValue(Number(row.warehouseQty) || 0)}
            </td>
            <td className={styles.numeric}>
              {numberValue(Number(row.atClientQty) || 0)}
            </td>
            <td className={styles.numeric}>
              {numberValue(Number(row.totalQty) || 0)}
            </td>
            <td className={styles.numeric}>
              {numberValue(Number(row.warehouseSum) || 0)}
            </td>
          </tr>,
        );
        if (hasChildren && isOpen) {
          rendered.push(...renderRows(row.children ?? [], depth + 1));
        }
        continue;
      }

      leafIndex += 1;
      const hasAtClient = Math.abs(Number(row.atClientQty) || 0) > QTY_EPS;
      rendered.push(
        <tr
          key={row.toolId}
          className={hasAtClient ? styles.clickableRow : undefined}
          onClick={() => openAtClientDetails(row)}
          title={hasAtClient ? t('Мижоздаги қолдиқни кўриш') : undefined}
        >
          <td className={`${styles.center} ${styles.indexCol}`}>{leafIndex}</td>
          <td>{row.article || '-'}</td>
          <td className={styles.nameCell}>
            {indent}
            <span className={styles.expandBtn} style={{ visibility: 'hidden' }}>
              +
            </span>
            {row.toolName}
          </td>
          <td className={styles.numeric}>
            {numberValue(Number(row.warehouseQty) || 0)}
          </td>
          <td className={styles.numeric}>
            {numberValue(Number(row.atClientQty) || 0)}
          </td>
          <td className={styles.numeric}>
            {numberValue(Number(row.totalQty) || 0)}
          </td>
          <td className={styles.numeric}>
            {numberValue(Number(row.warehouseSum) || 0)}
          </td>
        </tr>,
      );
    }
    return rendered;
  };

  return (
    <div className={styles.container} {...props}>
      <div className={styles.title}>
        {t("Ускуналар — жорий қолдиқ")}
        {enterpriseName && <span> - {enterpriseName}</span>}
      </div>

      {values?.balanceDate ? (
        <div className={styles.subtitle}>
          {t("Қолдиқ вақти:")} {formatDisplayDateTime(values.balanceDate)}
          {values.warehouseId
            ? t(" · Умум склад: {{v0}}", { v0: values.warehouseName })
            : ` · ${values.warehouseName || 'Умум булим топилмади'}`}
        </div>
      ) : (
        <div className={styles.subtitle}>
          {t("Танланган сана-вақтда ускуналар қолдиғи (омборда — умум склад, мижозда)")}
        </div>
      )}

      <div className={styles.filters}>
        <div className={styles.dateField}>
          <label className={styles.dateLabel} htmlFor="toolsBalanceAsOf">
            {t("Сана ва вақт")}
          </label>
          <input
            id="toolsBalanceAsOf"
            type="datetime-local"
            className={styles.dateInput}
            value={asOfLocal}
            onChange={(e) => setAsOfLocal(e.target.value)}
          />
        </div>
        <div className={styles.checkboxField}>
          <span className={styles.checkboxLabel}>{t("Кўрсатиш")}</span>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={showZeros}
              onChange={(e) => setShowZeros(e.target.checked)}
            />
            {t("Нольларини кўрсатиш")}
          </label>
        </div>
        <button
          type="button"
          className={styles.refreshButton}
          onClick={loadData}
        >
          {t("Ок")}
        </button>
      </div>

      {!values && (
        <div className={styles.emptyMessage}>{t("Маълумотлар юкланмоқда")}</div>
      )}

      {values && visibleRows.length === 0 && (
        <div className={styles.emptyMessage}>
          {t("Қолдиқли ускуналар топилмади")}
        </div>
      )}

      {values && visibleRows.length > 0 && (
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={`${styles.center} ${styles.indexCol}`}>№</th>
              <th className={styles.articleCol}>{t("Артикул")}</th>
              <th className={styles.nameCol}>{t("Ускуна")}</th>
              <th className={`${styles.numeric} ${styles.qtyCol}`}>{t("Омборда")}</th>
              <th className={`${styles.numeric} ${styles.qtyCol}`}>{t("Мижозда")}</th>
              <th className={`${styles.numeric} ${styles.qtyCol}`}>{t("Жами")}</th>
              <th className={`${styles.numeric} ${styles.sumCol}`}>{t("Сумма (омбор)")}</th>
            </tr>
          </thead>
          <tbody>
            {renderRows(visibleRows, 0)}
            <tr className={styles.summaryRow}>
              <td colSpan={3} className={styles.center}>
                {t("Жами")}
              </td>
              <td className={styles.numeric}>
                {numberValue(visibleTotals.warehouseQty)}
              </td>
              <td className={styles.numeric}>
                {numberValue(visibleTotals.atClientQty)}
              </td>
              <td className={styles.numeric}>
                {numberValue(visibleTotals.totalQty)}
              </td>
              <td className={styles.numeric}>
                {numberValue(visibleTotals.warehouseSum)}
              </td>
            </tr>
          </tbody>
        </table>
      )}

      {detailRow && (
        <AtClientDetailsModal
          isOpen={!!detailRow}
          onClose={() => setDetailRow(null)}
          toolId={detailRow.toolId}
          toolName={detailRow.toolName}
          article={detailRow.article}
          warehouseQty={Number(detailRow.warehouseQty) || 0}
          atClientQty={Number(detailRow.atClientQty) || 0}
          asOf={asOfMs}
        />
      )}
    </div>
  );
};
