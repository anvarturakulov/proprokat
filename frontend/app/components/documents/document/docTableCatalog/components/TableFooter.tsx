import { useLang } from '@/app/i18n/LanguageProvider';
import { t } from '@/app/i18n/t';
import React, { memo, useMemo } from 'react';
import cn from 'classnames';
import { DocTableItem, DocumentType } from '@/app/interfaces/document.interface';
import styles from '../docTableCatalog.module.css';
import { numberValue } from '@/app/service/common/converters';

interface TableFooterProps {
  items: DocTableItem[];
  className?: string;
  documentType?: DocumentType;
  /** В получении дневной итог выдачи не совпадает с суммой возврата. */
  showDailyRent?: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const TableFooter = memo<TableFooterProps>(({ items, className, documentType, showDailyRent = true }) => { useLang();
  const totals = useMemo(() => {
    if (!items || items.length === 0) {
      return {
        totalQuantity: 0,
        totalSum: 0,
        totalDailyRent: 0,
        itemsCount: 0,
      };
    }

    const totalQuantity = items.reduce((sum, item) => sum + (item.count || 0), 0);
    const clientDailyIssue =
      documentType === DocumentType.TransferToolsToClient ||
      documentType === DocumentType.OrderToolsToClient ||
      documentType === DocumentType.TransferSubleaseToolsToClient;
    const totalDailyRent = items.reduce((sum, item) => {
      const daily =
        Number(item.dailyRent) > 0
          ? Number(item.dailyRent)
          : clientDailyIssue
            ? round2((Number(item.dailyTariff) || 0) * (Number(item.count) || 0))
            : round2((Number(item.hourlyTariff) || 0) * (Number(item.count) || 0) * 24);
      return sum + daily;
    }, 0);
    const rawTotal = items.reduce((sum, item) => sum + (item.total || 0), 0);
    const totalSum =
      documentType === DocumentType.TransferSubleaseToolsToClient
        ? totalDailyRent
        : rawTotal;
    const itemsCount = items.length;

    return {
      totalQuantity,
      totalSum,
      totalDailyRent,
      itemsCount,
    };
  }, [items, documentType]);

  return (
    <div className={cn(styles.footerBox, className)}>
      <div className={styles.footerContent}>
        <div className={styles.footerStats}>
          <div className={styles.footerStatItem}>
            <span className={styles.footerStatLabel}>{t("ТОВАРЛАР:")}</span>
            <span className={styles.footerStatValue}>{totals.itemsCount}</span>
          </div>
          
          <div className={styles.footerStatItem}>
            <span className={styles.footerStatLabel}>{t("ЖАМИ СОН:")}</span>
            <span className={styles.footerStatValue}>{numberValue(totals.totalQuantity)}</span>
          </div>
          
          <div className={styles.footerStatItem}>
            <span className={styles.footerStatLabel}>{t("ЖАМИ СУММА:")}</span>
            <span className={styles.footerStatValueMain}>{numberValue(totals.totalSum)} {t("сум")}</span>
          </div>

          {showDailyRent && (
            <div className={styles.footerStatItem}>
              <span className={styles.footerStatLabel}>{t("КУНЛИК ЖАМИ:")}</span>
              <span className={styles.footerStatValueMain}>{numberValue(totals.totalDailyRent)} {t("сум")}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

TableFooter.displayName = 'TableFooter';

export default TableFooter;
