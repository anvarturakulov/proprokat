'use client';
import { t } from '@/app/i18n/t';

import React, { forwardRef } from 'react';
import {
  DocumentModel,
  DocTableItem,
  getIncomeItems,
  getSaleItems,
} from '@/app/interfaces/document.interface';
import { formatDisplayDateTime } from '@/app/utils/formatDisplayDate';
import { numberValue } from '@/app/service/common/converters';
import { PrintCopiesWithTearOff } from '../printCopies/printCopies';

const cellBorder = { border: '1.5px solid #000', padding: 6 } as const;
const cellCenter = { ...cellBorder, textAlign: 'center' as const };
const cellRight = { ...cellBorder, textAlign: 'right' as const };
const thCenter = { ...cellBorder, textAlign: 'center' as const };

export type TransferToolsPrintDocumentProps = {
  document: DocumentModel;
  clientName?: string;
  clientPhones?: string;
  contractBasis?: string;
  toolNames: Record<number, string>;
  copyCount?: number;
  printedBy?: string;
  printedAt?: number;
  electricResponsibleName?: string;
  constructionResponsibleName?: string;
};

const TransferToolsPrintDocument = forwardRef<HTMLDivElement, TransferToolsPrintDocumentProps>(
  ({
    document,
    clientName,
    clientPhones,
    contractBasis,
    toolNames,
    copyCount = 1,
    printedBy,
    printedAt,
    electricResponsibleName,
    constructionResponsibleName,
  }, ref) => {
    const filled = (document.docTableItems || []).filter((i) => Number(i.analiticId) > 0);
    const toolItems = getIncomeItems(filled);
    const saleItems = getSaleItems(filled);
    const deliverySum = Number(document.docValues?.deliverySum || 0);
    const defectCost = Number(document.docValues?.defectCost || 0);
    const saleTotal = saleItems.reduce((s, i) => s + (Number(i.total) || 0), 0);

    const electricItems = toolItems.filter((item) => item.toolCategory === 'ELECTRIC');
    const constructionItems = toolItems.filter((item) => item.toolCategory !== 'ELECTRIC');
    const totalDailyRent = toolItems.reduce((s, i) => s + (Number(i.dailyRent) || 0), 0);

    const settlementDate = document.docValues?.settlementDate
      ? formatDisplayDateTime(Number(document.docValues.settlementDate))
      : '—';

    const usdAmount = Number(document.docValues?.usd) || 0;
    const currency = Number(document.docValues?.currency) || 0;
    const usdInSum = usdAmount * currency;
    const nakdTotal = (Number(document.docValues?.initialPayment) || 0) + usdInSum;
    const plastic = Number(document.docValues?.cashFromPartner) || 0;
    const bank = Number(document.docValues?.bankPayment) || 0;
    const changeToClient = Number(document.docValues?.changeToClient) || 0;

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

    const compact = copyCount >= 2;
    const hasToolTables = electricItems.length > 0 || constructionItems.length > 0;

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

    const renderToolTable = (
      title: string,
      items: DocTableItem[],
      showHourlyTariff: boolean,
      senderName?: string,
    ) => {
      if (items.length === 0) return null;
      const count = items.reduce((s, i) => s + (Number(i.count) || 0), 0);
      const dailyRent = items.reduce((s, i) => s + (Number(i.dailyRent) || 0), 0);
      const cost = items.reduce((s, i) => s + (Number(i.costTotal) || 0), 0);
      return (
        <>
          <h3 style={{ marginTop: compact ? 12 : 24 }}>{title}</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
            <thead>
              <tr>
                <th style={thCenter}>№</th>
                <th style={thCenter}>{t("Номи")}</th>
                <th style={thCenter}>{t("Миқдор")}</th>
                <th style={thCenter}>{t("Кунлик тариф")}</th>
                {showHourlyTariff && (
                  <th style={thCenter}>{t("Соатлик тариф")}</th>
                )}
                <th style={thCenter}>{t("Кунлик ижара")}</th>
                <th style={thCenter}>{t("Ускуна нархи")}</th>
                <th style={thCenter}>{t("Берилаётган ускуналар киймати")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={idx}>
                  <td style={cellBorder}>{idx + 1}</td>
                  <td style={cellBorder}>
                    {toolNames[item.analiticId] || item.analiticId}
                  </td>
                  <td style={cellCenter}>{item.count}</td>
                  <td style={cellRight}>
                    {numberValue(
                      item.tariffIsDaily || Number(item.dailyTariff) > 0
                        ? Number(item.dailyTariff) || 0
                        : (Number(item.hourlyTariff) || 0) * 24,
                    )}
                  </td>
                  {showHourlyTariff && (
                    <td style={cellRight}>
                      {numberValue(item.hourlyTariff ?? 0)}
                    </td>
                  )}
                  <td style={cellRight}>
                    {numberValue(item.dailyRent ?? 0)}
                  </td>
                  <td style={cellRight}>
                    {numberValue(item.costPrice ?? 0)}
                  </td>
                  <td style={cellRight}>
                    {numberValue(item.costTotal ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td style={cellBorder} colSpan={2}>
                  {t("Жами")}
                </td>
                <td style={cellCenter}>{numberValue(count)}</td>
                <td style={cellRight} />
                {showHourlyTariff && <td style={cellRight} />}
                <td style={cellRight}>{numberValue(dailyRent)}</td>
                <td style={cellRight} />
                <td style={cellRight}>{numberValue(cost)}</td>
              </tr>
            </tfoot>
          </table>
          {renderSignatures(senderName, clientName)}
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
          {t("Ускуналарни топшириш кабул килиш далолатномаси")}
        </h2>
        <p style={{ textAlign: 'center' }}>{t("Асос:")} {contractBasis || '—'}</p>
        <p>{t("Руйхатга куйиш санаси:")} {formatDisplayDateTime(document.date)}</p>
        <p>{t("Ижарани хисоблаш санаси:")} {settlementDate}</p>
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
          {t("Кунлик ижара:")} {numberValue(totalDailyRent)} {t("сўм")}
          <span style={{ marginLeft: 40 }}>
            {t("Доставка:")} {numberValue(deliverySum)} {t("сўм")}
          </span>
          {defectCost > 0 && (
            <span style={{ marginLeft: 40 }}>
              {t("Брак буйича харажатлар:")} {numberValue(defectCost)} {t("сўм")}
            </span>
          )}
        </p>
        {renderToolTable(t("Электро инструмент"), electricItems, true, electricResponsibleName)}
        {renderToolTable(t("Строй инструменты"), constructionItems, false, constructionResponsibleName)}
        {saleItems.length > 0 && (
          <>
            <h3 style={{ marginTop: compact ? 12 : 24 }}>
              {t("Ускуналарга кушимча бериладиган товарлар")}
            </h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
              <thead>
                <tr>
                  <th style={thCenter}>№</th>
                  <th style={thCenter}>{t("Номи")}</th>
                  <th style={thCenter}>{t("Миқдор")}</th>
                  <th style={thCenter}>{t("Нарх")}</th>
                  <th style={thCenter}>{t("Сумма")}</th>
                </tr>
              </thead>
              <tbody>
                {saleItems.map((item, idx) => (
                  <tr key={idx}>
                    <td style={cellBorder}>{idx + 1}</td>
                    <td style={cellBorder}>
                      {toolNames[item.analiticId] || item.analiticId}
                    </td>
                    <td style={cellCenter}>{item.count}</td>
                    <td style={cellRight}>
                      {numberValue(item.price ?? 0)}
                    </td>
                    <td style={cellRight}>
                      {numberValue(item.total ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ marginTop: 8 }}>{t("Жами товар:")} {numberValue(saleTotal)} {t("сўм")}</p>
          </>
        )}
        {paymentParts.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <p style={{ marginBottom: 4 }}>{t("Мижоз туловлари")}</p>
            <p>{paymentParts.join('   |   ')}</p>
          </div>
        )}
        {!hasToolTables && renderSignatures(undefined, clientName)}
      </div>
    );

    return (
      <PrintCopiesWithTearOff ref={ref} copyCount={copyCount} renderCopy={renderCopy} />
    );
  },
);

TransferToolsPrintDocument.displayName = 'TransferToolsPrintDocument';

export default TransferToolsPrintDocument;
