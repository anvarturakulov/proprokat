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
  formatRentHours,
  getReceiveToolsRentHours,
  getReceiveToolsReturnDateTime,
} from '@/app/service/documents/receiveToolsRent';
import { PrintCopiesWithTearOff } from '../printCopies/printCopies';

export type ReceiveToolsPrintDocumentProps = {
  document: DocumentModel;
  clientName?: string;
  warehouseName?: string;
  delivererName?: string;
  contractBasis?: string;
  toolNames: Record<number, string>;
  copyCount?: number;
};

const cellStyle = { border: '1.5px solid #000', padding: 6 };

const ReceiveToolsPrintDocument = forwardRef<HTMLDivElement, ReceiveToolsPrintDocumentProps>(
  (
    {
      document,
      clientName,
      warehouseName,
      delivererName,
      contractBasis,
      toolNames,
      copyCount = 1,
    },
    ref,
  ) => {
    const returnItems = getReturnItems(document.docTableItems || []);
    const brakItems = getBrakItems(document.docTableItems || []);
    const saleItems = getSaleItems(document.docTableItems || []);
    const tovarItems = getTovarItems(document.docTableItems || []);
    const totalRent = getTotalRentFromReturnRows(document.docTableItems);
    const returnDateTime = getReceiveToolsReturnDateTime(document);
    const compact = copyCount >= 2;

    const renderSimpleTable = (title: string, rows: DocTableItem[]) => (
      <>
        <h3 style={{ marginTop: compact ? 8 : undefined }}>{title}</h3>
        {rows.length === 0 ? (
          <p>—</p>
        ) : (
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              marginBottom: compact ? 8 : 16,
            }}
          >
            <thead>
              <tr>
                <th style={cellStyle}>№</th>
                <th style={cellStyle}>{t("Номи")}</th>
                <th style={cellStyle}>{t("Миқдор")}</th>
                <th style={cellStyle}>{t("Сумма")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item, idx) => (
                <tr key={idx}>
                  <td style={cellStyle}>{idx + 1}</td>
                  <td style={cellStyle}>
                    {toolNames[item.analiticId] || item.analiticId}
                  </td>
                  <td style={cellStyle}>{item.count}</td>
                  <td style={cellStyle}>
                    {numberValue(item.costTotal ?? item.total ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </>
    );

    const renderReturnTable = () => (
      <>
        <h3 style={{ marginTop: compact ? 8 : undefined }}>{t("Возврат")}</h3>
        {returnItems.length === 0 ? (
          <p>—</p>
        ) : (
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              marginBottom: compact ? 8 : 16,
            }}
          >
            <thead>
              <tr>
                <th style={cellStyle}>№</th>
                <th style={cellStyle}>{t("Номи")}</th>
                <th style={cellStyle}>{t("Миқдор")}</th>
                <th style={cellStyle}>{t("Соат")}</th>
                <th style={cellStyle}>{t("Тариф")}</th>
                <th style={cellStyle}>{t("Ижара")}</th>
                <th style={cellStyle}>{t("Нархи")}</th>
                <th style={cellStyle}>{t("Суммаси")}</th>
              </tr>
            </thead>
            <tbody>
              {returnItems.map((item, idx) => (
                <tr key={idx}>
                  <td style={cellStyle}>{idx + 1}</td>
                  <td style={cellStyle}>
                    {toolNames[item.analiticId] || item.analiticId}
                  </td>
                  <td style={cellStyle}>{item.count}</td>
                  <td style={cellStyle}>
                    {formatRentHours(getReceiveToolsRentHours(item, returnDateTime))}
                  </td>
                  <td style={cellStyle}>{numberValue(item.hourlyTariff ?? 0)}</td>
                  <td style={cellStyle}>{numberValue(item.rentSum ?? 0)}</td>
                  <td style={cellStyle}>{numberValue(item.price ?? 0)}</td>
                  <td style={cellStyle}>{numberValue(item.total ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </>
    );

    const renderTovarTable = () => {
      if (tovarItems.length === 0) return null;
      return (
        <>
          <h3 style={{ marginTop: compact ? 8 : undefined }}>{t("Мижозга товар сотиш")}</h3>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              marginBottom: compact ? 8 : 16,
            }}
          >
            <thead>
              <tr>
                <th style={cellStyle}>№</th>
                <th style={cellStyle}>{t("Номи")}</th>
                <th style={cellStyle}>{t("Миқдор")}</th>
                <th style={cellStyle}>{t("Нарх")}</th>
                <th style={cellStyle}>{t("Сумма")}</th>
              </tr>
            </thead>
            <tbody>
              {tovarItems.map((item, idx) => (
                <tr key={idx}>
                  <td style={cellStyle}>{idx + 1}</td>
                  <td style={cellStyle}>
                    {toolNames[item.analiticId] || item.analiticId}
                  </td>
                  <td style={cellStyle}>{item.count}</td>
                  <td style={cellStyle}>{numberValue(item.price ?? 0)}</td>
                  <td style={cellStyle}>{numberValue(item.total ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
        <h2 style={{ textAlign: 'center', fontSize: compact ? 16 : undefined, margin: '0 0 8px' }}>
          {t("Акт приёма ускуналар")}
        </h2>
        <p>
          № {document.id} {t("&nbsp;|&nbsp; Дата:")}{' '}
          {formatDisplayDateTime(returnDateTime)}
        </p>
        <p>{t("Клиент:")} {clientName || '—'}</p>
        <p>{t("Склад:")} {warehouseName || '—'}</p>
        <p>{t("Асос:")} {contractBasis || '—'}</p>
        <p>{t("Ижарадан даромад:")} {numberValue(totalRent)} {t("сўм")}</p>
        <p>{t("Накд:")} {numberValue(document.docValues?.initialPayment ?? 0)}</p>
        <p>{t("Пластик:")} {numberValue(document.docValues?.cashFromPartner ?? 0)}</p>
        <p>
          USD: {numberValue(document.docValues?.usd ?? 0)} {t("(курс:")}{' '}
          {numberValue(document.docValues?.currency ?? 0)})
        </p>
        <p>{t("Кайтим:")} {numberValue(document.docValues?.changeToClient ?? 0)}</p>
        <p>{t("Насияга:")} {numberValue(document.docValues?.debtSum ?? 0)}</p>
        {Number(document.docValues?.deliverySum || 0) > 0 && (
          <p>
            {t("Доставка:")} {numberValue(document.docValues?.deliverySum ?? 0)} {t("сўм")}
            {delivererName ? ` (${delivererName})` : ''}
          </p>
        )}
        {Number(document.docValues?.defectCost || 0) > 0 && (
          <p>
            {t("Брак буйича харажатлар:")} {numberValue(document.docValues?.defectCost ?? 0)} {t("сўм")}
          </p>
        )}

        {renderReturnTable()}
        {renderSimpleTable('Брак', brakItems)}
        {renderSimpleTable('Мижозга сотиш', saleItems)}
        {renderTovarTable()}

        <div
          style={{
            marginTop: compact ? 48 : 64,
            paddingBottom: compact ? 16 : 0,
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>{t("Сдал: _______________")}</span>
          <span>{t("Принял: _______________")}</span>
        </div>
      </div>
    );

    return (
      <PrintCopiesWithTearOff ref={ref} copyCount={copyCount} renderCopy={renderCopy} />
    );
  },
);

ReceiveToolsPrintDocument.displayName = 'ReceiveToolsPrintDocument';

export default ReceiveToolsPrintDocument;
