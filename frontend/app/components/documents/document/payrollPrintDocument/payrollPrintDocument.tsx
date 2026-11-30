'use client';
import { t } from '@/app/i18n/t';

import React, { forwardRef } from 'react';
import { DocumentModel } from '@/app/interfaces/document.interface';
import { formatDisplayDate } from '@/app/utils/formatDisplayDate';
import { numberValue } from '@/app/service/common/converters';
import { filterPayrollLines, payrollLinesTotal } from '@/app/service/documents/payrollLines';

export type PayrollPrintDocumentProps = {
  document: DocumentModel;
  cashName?: string;
  workerNames: Record<number, string>;
};

const cellStyle = { border: '1px solid #000', padding: '6px 8px' };

const PayrollPrintDocument = forwardRef<HTMLDivElement, PayrollPrintDocumentProps>(
  ({ document, cashName, workerNames }, ref) => {
    const lines = filterPayrollLines(document.docTableItems);
    const total = payrollLinesTotal(lines);
    const docNumber = document.id ? String(document.id) : 'янги';

    return (
      <div ref={ref} style={{ padding: 24, color: '#000', fontFamily: 'sans-serif' }}>
        <h2 style={{ textAlign: 'center', margin: '0 0 8px' }}>{t("Тўлов ведомости")}</h2>
        <div style={{ marginBottom: 12, fontSize: 14 }}>
          <div>{t("Ҳужжат №")} {docNumber}</div>
          <div>{t("Сана:")} {formatDisplayDate(Number(document.date))}</div>
          <div>{t("Касса:")} {cashName || '—'}</div>
          {document.docValues?.comment ? <div>{t("Изоҳ:")} {document.docValues.comment}</div> : null}
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr>
              <th style={{ ...cellStyle, width: 40 }}>№</th>
              <th style={cellStyle}>{t("Ходим")}</th>
              <th style={{ ...cellStyle, width: 140 }}>{t("Сумма")}</th>
              <th style={{ ...cellStyle, width: 160 }}>{t("Имзо")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td style={cellStyle} colSpan={4}>
                  {t("Қаторлар йўқ")}
                </td>
              </tr>
            ) : (
              lines.map((line, index) => (
                <tr key={index}>
                  <td style={cellStyle}>{index + 1}</td>
                  <td style={cellStyle}>
                    {workerNames[Number(line.analiticId)] || '—'}
                  </td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>
                    {numberValue(Number(line.total))}
                  </td>
                  <td style={{ ...cellStyle, height: 36 }}></td>
                </tr>
              ))
            )}
            <tr>
              <td style={cellStyle} colSpan={2}>
                <strong>{t("Жами")}</strong>
              </td>
              <td style={{ ...cellStyle, textAlign: 'right' }}>
                <strong>{numberValue(total)}</strong>
              </td>
              <td style={cellStyle}></td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  },
);

PayrollPrintDocument.displayName = 'PayrollPrintDocument';

export default PayrollPrintDocument;
