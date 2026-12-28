'use client';
import { t } from '@/app/i18n/t';

import React, { forwardRef } from 'react';
import {
  DocumentModel,
  DocTableItem,
  getReturnItems,
  getBrakItems,
  getSaleItems,
  getTovarItems,
} from '@/app/interfaces/document.interface';
import { formatDisplayDateTime } from '@/app/utils/formatDisplayDate';
import { numberValue } from '@/app/service/common/converters';
import { getTotalRentFromReturnRows } from '@/app/service/documents/fillReceiveToolsTable';
import {
  formatReceiveRentDays,
  getReceiveToolsReturnDateTime,
  receiveClientLineAmounts,
} from '@/app/service/documents/receiveToolsRent';
import { PrintCopiesWithTearOff } from '../printCopies/printCopies';

const cellBorder = { border: '1.5px solid #000', padding: 6 } as const;
const cellCenter = { ...cellBorder, textAlign: 'center' as const };
const cellRight = { ...cellBorder, textAlign: 'right' as const };
const thCenter = { ...cellBorder, textAlign: 'center' as const };

export type ReceiveToolsPrintDocumentProps = {
  document: DocumentModel;
  clientName?: string;
  clientPhones?: string;
  delivererName?: string;
  contractBasis?: string;
  toolNames: Record<number, string>;
  copyCount?: number;
  printedBy?: string;
  printedAt?: number;
  electricResponsibleName?: string;
  constructionResponsibleName?: string;
};

const ReceiveToolsPrintDocument = forwardRef<HTMLDivElement, ReceiveToolsPrintDocumentProps>(
  (
    {
      document,
      clientName,
      clientPhones,
      delivererName,
      contractBasis,
      toolNames,
      copyCount = 1,
      printedBy,
      printedAt,
      electricResponsibleName,
      constructionResponsibleName,
    },
    ref,
  ) => {
    const returnItems = getReturnItems(document.docTableItems || []);
    const brakItems = getBrakItems(document.docTableItems || []);
    const saleItems = getSaleItems(document.docTableItems || []);
    const tovarItems = getTovarItems(document.docTableItems || []);
    const returnDateTime = getReceiveToolsReturnDateTime(document);
    const totalRent = getTotalRentFromReturnRows(document.docTableItems, returnDateTime);
    const compact = copyCount >= 2;

    const deliverySum = Number(document.docValues?.deliverySum || 0);
    const defectCost = Number(document.docValues?.defectCost || 0);

    const returnLines = returnItems.map((item) => {
      const line = item.tariffIsDaily
        ? receiveClientLineAmounts(item, returnDateTime)
        : null;
      return {
        item,
        line,
        sum: line ? line.total : Number(item.total) || 0,
      };
    });
    const electricLines = returnLines.filter((row) => row.item.toolCategory === 'ELECTRIC');
    const constructionLines = returnLines.filter((row) => row.item.toolCategory !== 'ELECTRIC');

    const usdAmount = Number(document.docValues?.usd) || 0;
    const currency = Number(document.docValues?.currency) || 0;
    const usdInSum = usdAmount * currency;
    const nakdTotal = (Number(document.docValues?.initialPayment) || 0) + usdInSum;
    const plastic = Number(document.docValues?.cashFromPartner) || 0;
    const bank = Number(document.docValues?.bankPayment) || 0;
    const changeToClient = Number(document.docValues?.changeToClient) || 0;
    const debtSum = Number(document.docValues?.debtSum) || 0;

    const paymentParts: string[] = [];
    if (nakdTotal > 0) {
      paymentParts.push(`Накд: ${numberValue(nakdTotal)} сўм`);
    }
    if (plastic > 0) {
      paymentParts.push(`Пластик: ${numberValue(plastic)} сўм`);
    }
    if (bank > 0) {
      paymentParts.push(`Банк: ${numberValue(bank)} сўм`);
    }
    if (changeToClient > 0) {
      paymentParts.push(`Кайтим: ${numberValue(changeToClient)} сўм`);
    }
    if (debtSum > 0) {
      paymentParts.push(`Насияга: ${numberValue(debtSum)} сўм`);
    }

    const tableStyle = {
      width: '100%',
      borderCollapse: 'collapse' as const,
      marginTop: compact ? 8 : 16,
    };

    const renderAmountTable = (
      title: string,
      rows: DocTableItem[],
      withPrice: boolean,
    ) => {
      if (rows.length === 0) return null;
      const totalCount = rows.reduce((s, i) => s + (Number(i.count) || 0), 0);
      const totalSum = rows.reduce(
        (s, i) => s + (Number(withPrice ? i.total : (i.costTotal ?? i.total)) || 0),
        0,
      );
      return (
        <>
          <h3 style={{ marginTop: compact ? 12 : 24 }}>{title}</h3>
          <table style={{ ...tableStyle, marginTop: 8 }}>
            <thead>
              <tr>
                <th style={thCenter}>№</th>
                <th style={thCenter}>{t("Номи")}</th>
                <th style={thCenter}>{t("Миқдор")}</th>
                {withPrice && <th style={thCenter}>{t("Нарх")}</th>}
                <th style={thCenter}>{t("Сумма")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item, idx) => (
                <tr key={idx}>
                  <td style={cellCenter}>{idx + 1}</td>
                  <td style={cellBorder}>
                    {toolNames[item.analiticId] || item.analiticId}
                  </td>
                  <td style={cellCenter}>{item.count}</td>
                  {withPrice && (
                    <td style={cellRight}>{numberValue(item.price ?? 0)}</td>
                  )}
                  <td style={cellRight}>
                    {numberValue(
                      withPrice ? (item.total ?? 0) : (item.costTotal ?? item.total ?? 0),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td style={cellBorder} colSpan={2}>
                  {t("Жами")}
                </td>
                <td style={cellCenter}>{numberValue(totalCount)}</td>
                {withPrice && <td style={cellRight} />}
                <td style={cellRight}>{numberValue(totalSum)}</td>
              </tr>
            </tfoot>
          </table>
        </>
      );
    };

    const renderSignatures = (senderName?: string, recipientName?: string) => (
      <>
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
          <span>
            {t('Жунатувчи:')} _______________{senderName ? ` ${senderName}` : ''}
          </span>
          <span>
            {t('Олувчи:')} _______________{recipientName ? ` ${recipientName}` : ''}
          </span>
        </div>
      </>
    );

    const renderReturnTable = (
      title: string,
      lines: typeof returnLines,
      recipientName?: string,
    ) => {
      if (lines.length === 0) return null;
      const returnCount = lines.reduce((s, row) => s + (Number(row.item.count) || 0), 0);
      const returnSum = lines.reduce((s, row) => s + row.sum, 0);
      return (
        <>
          <h3 style={{ marginTop: compact ? 12 : 24 }}>{title}</h3>
          <table style={{ ...tableStyle, marginTop: 8 }}>
            <thead>
              <tr>
                <th style={thCenter}>№</th>
                <th style={thCenter}>{t("Номи")}</th>
                <th style={thCenter}>{t("Миқдор")}</th>
                <th style={thCenter}>{t("Кун")}</th>
                <th style={thCenter}>{t("Кунлик тариф")}</th>
                <th style={thCenter}>{t("Соат")}</th>
                <th style={thCenter}>{t("Соатлик тариф")}</th>
                <th style={thCenter}>{t("Ижара")}</th>
                <th style={thCenter}>{t("Чегирма")}</th>
                <th style={thCenter}>{t("Суммаси")}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map(({ item, line, sum }, idx) => (
                <tr key={idx}>
                  <td style={cellCenter}>{idx + 1}</td>
                  <td style={cellBorder}>
                    {toolNames[item.analiticId] || item.analiticId}
                  </td>
                  <td style={cellCenter}>{item.count}</td>
                  <td style={cellCenter}>
                    {formatReceiveRentDays(item, returnDateTime)}
                  </td>
                  <td style={cellRight}>{numberValue(item.dailyTariff ?? 0)}</td>
                  <td style={cellCenter}>{line ? line.billedHours : '—'}</td>
                  <td style={cellRight}>{numberValue(item.hourlyTariff ?? 0)}</td>
                  <td style={cellRight}>
                    {numberValue(line ? line.unitRent : (item.rentSum ?? 0))}
                  </td>
                  <td style={cellRight}>{numberValue(item.price ?? 0)}</td>
                  <td style={cellRight}>{numberValue(sum)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td style={cellBorder} colSpan={2}>
                  {t("Жами")}
                </td>
                <td style={cellCenter}>{numberValue(returnCount)}</td>
                <td style={cellRight} />
                <td style={cellRight} />
                <td style={cellRight} />
                <td style={cellRight} />
                <td style={cellRight} />
                <td style={cellRight} />
                <td style={cellRight}>{numberValue(returnSum)}</td>
              </tr>
            </tfoot>
          </table>
          {renderSignatures(clientName, recipientName)}
        </>
      );
    };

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
          {t("Ускуналарни қайтариш ва ҳисоб-китоб қилиш далолатномаси")}
        </h2>
        <p style={{ textAlign: 'center' }}>{t("Асос:")} {contractBasis || '—'}</p>
        <p>{t("Руйхатга куйиш санаси:")} {formatDisplayDateTime(document.date)}</p>
        <p>{t("Қайтариш санаси:")} {formatDisplayDateTime(returnDateTime)}</p>
        <p>
          {t('Берувчи: "PRO PROKAT" Хусусий корхонаси ( Тел.: 94-123-37-00, 90-578-37-00 )')}
        </p>
        <p>
          {t("Олувчи мижоз:")} {clientName || '—'}
          {clientPhones ? <> {t("Тел.:")} {clientPhones}</> : null}
        </p>
        {(document.docValues?.driver || document.docValues?.driverPhone) && (
          <p>
            {t("Хайдовчи:")} {document.docValues?.driver || '—'}
            {document.docValues?.driverPhone ? (
              <> {t("Тел.:")} {document.docValues.driverPhone}</>
            ) : null}
          </p>
        )}
        <p>
          {t("Ижарадан даромад:")} {numberValue(totalRent)} {t("сўм")}
          <span style={{ marginLeft: 40 }}>
            {t("Доставка:")} {numberValue(deliverySum)} {t("сўм")}
            {deliverySum > 0 && delivererName ? ` (${delivererName})` : ''}
          </span>
          {defectCost > 0 && (
            <span style={{ marginLeft: 40 }}>
              {t("Брак буйича харажатлар:")} {numberValue(defectCost)} {t("сўм")}
            </span>
          )}
        </p>

        {renderReturnTable(t("Электро инструмент"), electricLines, electricResponsibleName)}
        {renderReturnTable(t("Строй инструменты"), constructionLines, constructionResponsibleName)}
        {renderAmountTable(t("Брак"), brakItems, false)}
        {renderAmountTable(t("Мижозга сотиш"), saleItems, true)}
        {renderAmountTable(t("Мижозга товар сотиш"), tovarItems, true)}

        {paymentParts.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <p style={{ marginBottom: 4 }}>{t("Мижоз туловлари")}</p>
            <p>{paymentParts.join('   |   ')}</p>
          </div>
        )}
        {returnLines.length === 0 && renderSignatures(clientName)}
      </div>
    );

    return (
      <PrintCopiesWithTearOff ref={ref} copyCount={copyCount} renderCopy={renderCopy} />
    );
  },
);

ReceiveToolsPrintDocument.displayName = 'ReceiveToolsPrintDocument';

export default ReceiveToolsPrintDocument;
