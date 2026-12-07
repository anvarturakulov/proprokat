'use client';
import { t } from '@/app/i18n/t';

import React, { forwardRef } from 'react';
import { DocumentModel } from '@/app/interfaces/document.interface';
import { formatDisplayDateTime } from '@/app/utils/formatDisplayDate';
import { numberValue } from '@/app/service/common/converters';
import { PrintCopiesWithTearOff } from '../printCopies/printCopies';

const cellBorder = { border: '1.5px solid #000', padding: 6 } as const;
const cellCenter = { ...cellBorder, textAlign: 'center' as const };
const cellRight = { ...cellBorder, textAlign: 'right' as const };
const thCenter = { ...cellBorder, textAlign: 'center' as const };

export type SaleTovarPrintDocumentProps = {
  document: DocumentModel;
  warehouseName?: string;
  clientName?: string;
  clientPhones?: string;
  itemNames: Record<number, string>;
  itemUnits: Record<number, string>;
  copyCount?: number;
  printedBy?: string;
  printedAt?: number;
};

const SaleTovarPrintDocument = forwardRef<HTMLDivElement, SaleTovarPrintDocumentProps>(
  (
    {
      document,
      warehouseName,
      clientName,
      clientPhones,
      itemNames,
      itemUnits,
      copyCount = 1,
      printedBy,
      printedAt,
    },
    ref,
  ) => {
    const items = (document.docTableItems || []).filter(
      (item) => Number(item.analiticId) > 0 && (Number(item.count) || 0) > 0,
    );
    const totalQty = items.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
    const totalSum = items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);

    const usdAmount = Number(document.docValues?.usd) || 0;
    const currency = Number(document.docValues?.currency) || 0;
    const usdInSum = usdAmount * currency;
    const nakdTotal = (Number(document.docValues?.initialPayment) || 0) + usdInSum;
    const plastic = Number(document.docValues?.cashFromPartner) || 0;
    const bank = Number(document.docValues?.bankPayment) || 0;
    const changeToClient = Number(document.docValues?.changeToClient) || 0;

    const paymentParts: string[] = [];
    if (nakdTotal > 0) {
      paymentParts.push(`${t('Нақд')}: ${numberValue(nakdTotal)} ${t('сўм')}`);
    }
    if (plastic > 0) {
      paymentParts.push(`${t('Пластик')}: ${numberValue(plastic)} ${t('сўм')}`);
    }
    if (bank > 0) {
      paymentParts.push(`${t('Банк')}: ${numberValue(bank)} ${t('сўм')}`);
    }
    if (changeToClient > 0) {
      paymentParts.push(`${t('Қайтим')}: ${numberValue(changeToClient)} ${t('сўм')}`);
    }

    const compact = copyCount >= 2;
    const comment = document.docValues?.comment?.trim();
    const docNumber = Number(document.id) > 0 ? `№ ${document.id}` : '';

    const renderCopy = () => (
      <div
        style={{
          padding: compact ? 12 : 24,
          fontFamily: 'Arial, sans-serif',
          fontSize: compact ? 11 : 14,
        }}
      >
        {(printedBy || printedAt) && (
          <div
            style={{
              textAlign: 'right',
              fontSize: compact ? 9 : 11,
              lineHeight: 1.3,
              marginBottom: 4,
            }}
          >
            {printedBy ? <div>{printedBy}</div> : null}
            {printedAt ? <div>{formatDisplayDateTime(printedAt)}</div> : null}
          </div>
        )}
        <h2
          style={{
            textAlign: 'center',
            fontSize: compact ? 18 : 28,
            fontWeight: 700,
            margin: '0 0 12px',
          }}
        >
          {t('Товар сотуви накладнойси')}
        </h2>
        <p style={{ textAlign: 'center', margin: '0 0 12px' }}>
          {docNumber ? <span>{docNumber} </span> : null}
          {formatDisplayDateTime(document.date)}
        </p>
        <p>
          {t('Берувчи: "PRO PROKAT" Хусусий корхонаси ( Тел.: 94-123-37-00, 90-578-37-00 )')}
        </p>
        <p>
          {t('Жунатувчи склад:')} {warehouseName || '—'}
        </p>
        <p>
          {t('Мижоз:')} {clientName || '—'}
          {clientPhones ? <> {t('Тел.:')} {clientPhones}</> : null}
        </p>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
          <thead>
            <tr>
              <th style={thCenter}>№</th>
              <th style={thCenter}>{t('Номи')}</th>
              <th style={thCenter}>{t('Ўлчов бирлиги')}</th>
              <th style={thCenter}>{t('Миқдор')}</th>
              <th style={thCenter}>{t('Нарх')}</th>
              <th style={thCenter}>{t('Сумма')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={index}>
                <td style={cellCenter}>{index + 1}</td>
                <td style={cellBorder}>{itemNames[item.analiticId] || item.analiticId}</td>
                <td style={cellCenter}>{itemUnits[item.analiticId] || t('шт')}</td>
                <td style={cellCenter}>{numberValue(item.count)}</td>
                <td style={cellRight}>{numberValue(item.price ?? 0)}</td>
                <td style={cellRight}>{numberValue(item.total ?? 0)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td style={cellBorder} colSpan={3}>
                {t('Жами')}
              </td>
              <td style={cellCenter}>{numberValue(totalQty)}</td>
              <td style={cellRight} />
              <td style={cellRight}>{numberValue(totalSum)}</td>
            </tr>
          </tfoot>
        </table>
        {paymentParts.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <p style={{ marginBottom: 4 }}>{t('Мижоз туловлари')}</p>
            <p>{paymentParts.join('   |   ')}</p>
          </div>
        )}
        {comment ? (
          <p style={{ marginTop: 12 }}>
            {t('Изоҳ:')} {comment}
          </p>
        ) : null}
        <div
          aria-hidden
          style={{
            height: '10mm',
            minHeight: '10mm',
            lineHeight: '10mm',
            fontSize: 1,
            overflow: 'hidden',
          }}
        >
          &nbsp;
        </div>
        <div
          style={{
            paddingBottom: compact ? 16 : 0,
            display: 'flex',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <span>{t('Жунатувчи:')} _______________</span>
          <span>
            {t('Олувчи:')} _______________{clientName ? ` ${clientName}` : ''}
          </span>
        </div>
      </div>
    );

    return <PrintCopiesWithTearOff ref={ref} copyCount={copyCount} renderCopy={renderCopy} />;
  },
);

SaleTovarPrintDocument.displayName = 'SaleTovarPrintDocument';

export default SaleTovarPrintDocument;
