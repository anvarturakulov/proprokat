import { t } from '@/app/i18n/t';
import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { useAppContext } from '@/app/context/app.context';
import { defaultDocumentTableItem } from '@/app/context/app.context.helpers.constants';
import { DocSTATUS, DocTableItem, DocumentModel } from '@/app/interfaces/document.interface';
import { ReferenceModel, TypeReference } from '@/app/interfaces/reference.interface';
import { numberValue } from '@/app/service/common/converters';
import {
  caretPosAfterTriadFormat,
  cleanNumericInput,
  countSignificantNumericChars,
  formatPartialNumberWithTriads,
} from '@/app/service/common/decimalInput';
import { getDataForSwr } from '@/app/service/common/getDataForSwr';
import { payrollLinesTotal } from '@/app/service/documents/payrollLines';
import styles from './payrollLinesTable.module.css';

const domain = process.env.NEXT_PUBLIC_DOMAIN;

function PayrollSumInput({
  value,
  disabled,
  onChange,
}: {
  value: number;
  disabled: boolean;
  onChange: (total: number) => void;
}): JSX.Element {
  const [isFocused, setIsFocused] = useState(false);
  const [displayValue, setDisplayValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaretRef = useRef<number | null>(null);

  useEffect(() => {
    if (pendingCaretRef.current === null || !inputRef.current) return;
    const pos = pendingCaretRef.current;
    pendingCaretRef.current = null;
    inputRef.current.setSelectionRange(pos, pos);
  }, [displayValue]);

  const shown = isFocused ? displayValue : value ? numberValue(value) : '';

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = event.target.value;
    if (inputValue === '') {
      setDisplayValue('');
      onChange(0);
      return;
    }

    const cleanValue = cleanNumericInput(inputValue);
    if (!/^\d*\.?\d*$/.test(cleanValue)) return;

    const caret = event.target.selectionStart ?? inputValue.length;
    const significantBefore = countSignificantNumericChars(inputValue.slice(0, caret));
    const formatted = formatPartialNumberWithTriads(cleanValue);
    pendingCaretRef.current = caretPosAfterTriadFormat(formatted, significantBefore);
    setDisplayValue(formatted);

    const parsed = Number(cleanValue);
    onChange(Number.isFinite(parsed) ? parsed : 0);
  };

  return (
    <input
      ref={inputRef}
      className={`${styles.field} ${styles.sum}`}
      type="text"
      inputMode="decimal"
      disabled={disabled}
      value={shown}
      onFocus={() => {
        setIsFocused(true);
        setDisplayValue(value ? formatPartialNumberWithTriads(String(value)) : '');
      }}
      onBlur={() => setIsFocused(false)}
      onChange={handleChange}
    />
  );
}

export const PayrollLinesTable = (): JSX.Element => {
  const { mainData, setMainData } = useAppContext();
  const currentDocument = mainData.document.currentDocument;
  const user = mainData.users?.user;
  const token = user?.token;
  const locked = currentDocument?.docStatus !== DocSTATUS.OPEN;
  const lines = currentDocument?.docTableItems || [];
  const linesTotal = payrollLinesTotal(lines);
  const enterpriseId =
    currentDocument?.enterpriseId ||
    mainData.reference?.selectedEnterpriseId ||
    user?.enterpriseId;

  const workersUrl = token
    ? enterpriseId
      ? `${domain}/api/references/byType/${TypeReference.WORKERS}?enterpriseId=${enterpriseId}`
      : `${domain}/api/references/byType/${TypeReference.WORKERS}`
    : null;
  const { data: workers } = useSWR(workersUrl, (url) => getDataForSwr(url, token));
  const workerOptions = ((workers || []) as ReferenceModel[])
    .filter((item) => !item.isFolder)
    .slice()
    .sort((left, right) => (left.name || '').localeCompare(right.name || ''));

  const updateDocument = (nextLines: DocTableItem[]) => {
    if (!setMainData || !currentDocument?.docValues) return;
    setMainData('currentDocument', {
      ...currentDocument,
      docTableItems: nextLines,
      docValues: {
        ...currentDocument.docValues,
        total: payrollLinesTotal(nextLines),
        usd: 0,
      },
    } as DocumentModel);
  };

  const patchLine = (index: number, patch: Partial<DocTableItem>) => {
    updateDocument(
      lines.map((line, lineIndex) => (lineIndex === index ? { ...line, ...patch } : line)),
    );
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <div className={styles.title}>{t("Тўлов ведомости")}</div>
        <span className={styles.chip}>{t("Жами")} {linesTotal.toLocaleString('ru-RU')}</span>
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t("Ходим")}</th>
              <th className={styles.colSum}>{t("Сумма")}</th>
              <th className={styles.colDel}></th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 && (
              <tr>
                <td className={styles.empty} colSpan={3}>
                  {t("Қаторлар йўқ")}
                </td>
              </tr>
            )}
            {lines.map((line, index) => (
              <tr key={index}>
                <td>
                  <select
                    className={styles.field}
                    value={Number(line.analiticId) || 0}
                    disabled={locked}
                    onChange={(event) =>
                      patchLine(index, { analiticId: Number(event.target.value) || 0 })
                    }
                  >
                    <option value={0}>{t("Ходимни танланг")}</option>
                    {workerOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <PayrollSumInput
                    value={Number(line.total) || 0}
                    disabled={locked}
                    onChange={(total) => patchLine(index, { total })}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className={styles.remove}
                    disabled={locked}
                    title={t("Ўчириш")}
                    onClick={() => updateDocument(lines.filter((_, lineIndex) => lineIndex !== index))}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!locked && (
        <button
          type="button"
          className={styles.add}
          onClick={() =>
            updateDocument([
              ...lines,
              {
                ...defaultDocumentTableItem,
                analiticId: 0,
                total: 0,
                lineKind: 'payroll',
              },
            ])
          }
        >
          <span className={styles.addPlus}>+</span>
          {t("Қатор қўшиш")}
        </button>
      )}
    </div>
  );
};
