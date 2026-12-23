'use client';
import { t } from '@/app/i18n/t';
import { useLang } from '@/app/i18n/LanguageProvider';

import { useState } from 'react';
import cn from 'classnames';
import styles from './clientCollection.module.css';
import { useAppContext } from '@/app/context/app.context';
import {
  ClientCollectionDetailsResponse,
  ClientCollectionToolRow,
} from '@/app/service/reports/getClientCollection';
import { getDocument } from '@/app/components/journals/journal/helpers/journal.functions';
import { getDescriptionDocument } from '@/app/service/documents/getDescriptionDocument';
import { numberValue } from '@/app/service/common/converters';
import {
  formatDisplayDate,
  formatDisplayDateTime,
} from '@/app/utils/formatDisplayDate';

/** Описания, которые проводки получают автоматически. Комментарии людей не переводятся. */
const SYSTEM_DESCRIPTIONS = new Set([
  'ускуна ижарасидан тушум',
  'ускуналарни ижарасидан даромад',
  'кайтим',
  'товар сотувидан тушум',
  'ускуна сотувидан тушум',
  'етказиб бериш хақи',
  'брак буйича харажат',
  'мижозга сотишдан даромад',
]);

const DISCOUNT_PREFIX = 'чегирма:';

function translateDescription(description: string): string {
  if (SYSTEM_DESCRIPTIONS.has(description)) return t(description);
  if (description.startsWith(DISCOUNT_PREFIX)) {
    return `${t('чегирма')}:${description.slice(DISCOUNT_PREFIX.length)}`;
  }
  return description;
}

/** Часовой расчёт от суток и больше дополнительно показывается в днях. */
function billedPeriod(tool: ClientCollectionToolRow): string {
  if (tool.rentBasis === 'day') {
    return `${numberValue(tool.billedUnits)} ${t('кун')}`;
  }
  const hours = `${numberValue(tool.billedUnits)} ${t('соат')}`;
  return tool.billedUnits >= 24
    ? `${hours} (≈ ${numberValue(tool.billedUnits / 24)} ${t('кун')})`
    : hours;
}

const documentTitle = (documentType: string, docId: number) =>
  `${t(getDescriptionDocument(documentType) || documentType)} №${docId}`;

type ClientDetailsProps = {
  details: ClientCollectionDetailsResponse;
};

export const ClientDetails = ({ details }: ClientDetailsProps): JSX.Element => {
  useLang();
  const { mainData, setMainData } = useAppContext();
  const token = mainData.users.user?.token;
  const contentName = mainData.document.contentName;
  const [showHistory, setShowHistory] = useState(false);
  const [openedRow, setOpenedRow] = useState<string | null>(null);

  const documentRow = (docId: number, rowKey: string) => ({
    className: styles.documentRow,
    title: t('Хужжатни очиш'),
    // Якорь только на нажатой строке: один документ встречается в нескольких таблицах
    'data-report-doc-anchor': openedRow === rowKey ? docId : undefined,
    onClick: () => {
      if (!docId) return;
      setOpenedRow(rowKey);
      getDocument(docId, setMainData, token, mainData, contentName);
    },
  });

  return (
    <div className={styles.details}>
      <div className={styles.sectionTitle}>{t('Қарз қаердан пайдо бўлган')}</div>
      {details.advance > 0 && (
        <div className={styles.note}>
          {t('Мижоз аванси')}: <b>{numberValue(details.advance)}</b>
        </div>
      )}
      {details.unpaid.length === 0 ? (
        <div className={styles.note}>{t('Тўланмаган ҳужжат йўқ')}</div>
      ) : (
        <table className={styles.detailTable}>
          <thead>
            <tr>
              <th>{t('Сана')}</th>
              <th>{t('Хужжат')}</th>
              <th>{t('Ҳисобланган')}</th>
              <th>{t('Тўланган')}</th>
              <th>{t('Қолдиқ')}</th>
              <th>{t('Изох')}</th>
            </tr>
          </thead>
          <tbody>
            {details.unpaid.map((doc) => (
              <tr key={doc.docId} {...documentRow(doc.docId, `unpaid-${doc.docId}`)}>
                <td>{formatDisplayDate(doc.date)}</td>
                <td>{documentTitle(doc.documentType, doc.docId)}</td>
                <td className={styles.amount}>{numberValue(doc.charged)}</td>
                <td className={styles.amount}>{numberValue(doc.paid)}</td>
                <td className={cn(styles.amount, styles.strong)}>
                  {numberValue(doc.remaining)}
                </td>
                <td>
                  {doc.comment}
                  {doc.debtComment && (
                    <div className={styles.debtComment}>
                      {t('Насия')}: {doc.debtComment}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className={styles.sectionTitle}>{t('Мижоз қўлида нима бор')}</div>
      {details.tools.length === 0 ? (
        <div className={styles.note}>{t('Мижозда ускуна йўқ')}</div>
      ) : (
        <table className={styles.detailTable}>
          <thead>
            <tr>
              <th>{t('Ускуна')}</th>
              <th>{t('Сони')}</th>
              <th>{t('Берилган сана')}</th>
              <th>{t('Муддат')}</th>
              <th>{t('Тариф')}</th>
              <th>{t('Ҳисобланган ижара')}</th>
            </tr>
          </thead>
          <tbody>
            {details.tools.map((tool, index) => (
              <tr
                key={`${tool.transferDocId}-${tool.toolId}-${index}`}
                {...documentRow(tool.transferDocId, `tool-${index}`)}
              >
                <td>
                  {tool.toolName}
                  {tool.isSublease && (
                    <span className={styles.badge}>{t('Субаренда')}</span>
                  )}
                </td>
                <td className={styles.amount}>{numberValue(tool.count)}</td>
                <td>{formatDisplayDateTime(tool.settlementDate)}</td>
                <td className={styles.amount}>{billedPeriod(tool)}</td>
                <td className={styles.amount}>
                  {tool.rentBasis === 'day'
                    ? `${numberValue(tool.dailyTariff)} / ${t('кун')}`
                    : `${numberValue(tool.hourlyTariff)} / ${t('соат')}`}
                </td>
                <td className={cn(styles.amount, styles.strong)}>
                  {numberValue(tool.rentSum)}
                </td>
              </tr>
            ))}
            <tr className={styles.strong}>
              <td colSpan={5}>{t('Жами')}</td>
              <td className={styles.amount}>{numberValue(details.rentOnHand)}</td>
            </tr>
          </tbody>
        </table>
      )}

      <button
        type="button"
        className={styles.historyButton}
        onClick={() => setShowHistory((value) => !value)}
      >
        {showHistory ? t('Тарихни яшириш') : t('Бутун тарих')}
      </button>

      {showHistory &&
        (details.history.length === 0 ? (
          <div className={styles.note}>{t('Маълумот топилмади')}</div>
        ) : (
          <table className={styles.detailTable}>
            <thead>
              <tr>
                <th>{t('Сана')}</th>
                <th>{t('Хужжат')}</th>
                <th>{t('Изох')}</th>
                <th>{t('Ҳисобланган')}</th>
                <th>{t('Тўланган')}</th>
                <th>{t('Қолдиқ')}</th>
              </tr>
            </thead>
            <tbody>
              {details.history.map((row) => (
                <tr
                  key={row.entryId}
                  {...documentRow(row.docId, `history-${row.entryId}`)}
                >
                  <td>{formatDisplayDate(row.date)}</td>
                  <td>{documentTitle(row.documentType, row.docId)}</td>
                  <td>
                    {[row.subject, translateDescription(row.description)]
                      .filter(Boolean)
                      .join(' · ')}
                  </td>
                  <td className={styles.amount}>
                    {row.charge ? numberValue(row.charge) : ''}
                  </td>
                  <td className={styles.amount}>
                    {row.payment ? numberValue(row.payment) : ''}
                  </td>
                  <td className={cn(styles.amount, styles.strong)}>
                    {numberValue(row.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
    </div>
  );
};
