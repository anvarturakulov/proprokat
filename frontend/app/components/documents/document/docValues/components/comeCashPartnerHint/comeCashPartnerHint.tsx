'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';
import { useLang } from '@/app/i18n/LanguageProvider';
import { t } from '@/app/i18n/t';
import { useAppContext } from '@/app/context/app.context';
import { DocumentType } from '@/app/interfaces/document.interface';
import { ReferenceModel } from '@/app/interfaces/reference.interface';
import { Schet } from '@/app/interfaces/report.interface';
import { numberValue } from '@/app/service/common/converters';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import {
  getRentalExpectedIncome,
  RentalExpectedIncomeToolRow,
} from '@/app/service/reports/getRentalExpectedIncome';
import { formatDisplayDate } from '@/app/utils/formatDisplayDate';
import styles from '../../docValues.module.css';

const roundBalance = (value: number): number => Math.round(value * 10) / 10;

/** Остатки читаются как date < targetDate, поэтому метка — начало секунды документа. */
const documentAsOf = (documentDate: number | undefined | null): number =>
  documentDate && documentDate > 0 ? documentDate : Date.now();

const formatQty = (count: number): string => {
  const rounded = Math.round(count * 100) / 100;
  return String(rounded);
};

type BatchLine = {
  key: string;
  label: string;
  qty: string;
  amount: number;
};

const toBatchLines = (tools: RentalExpectedIncomeToolRow[]): BatchLine[] =>
  [...tools]
    .sort((a, b) => {
      const byDate = Number(a.settlementDate) - Number(b.settlementDate);
      if (byDate !== 0) return byDate;
      const byDoc = Number(a.transferDocId) - Number(b.transferDocId);
      if (byDoc !== 0) return byDoc;
      return Number(a.toolId) - Number(b.toolId);
    })
    .map((tool, index) => {
      const issued = formatDisplayDate(Number(tool.settlementDate));
      const name = tool.toolName || `ID ${tool.toolId}`;
      return {
        key: `${tool.transferDocId}-${tool.toolId}-${tool.settlementDate}-${index}`,
        label: issued ? `${name} ${issued}` : name,
        qty: formatQty(Number(tool.count) || 0),
        amount: roundBalance(Number(tool.rentSum) || 0),
      };
    });

const hintTone = (value: number): string => {
  if (value > 0) return styles.partnerHintOwedToUs;
  if (value < 0) return styles.partnerHintWeOwe;
  return '';
};

export const ComeCashPartnerHint = (): JSX.Element | null => {
  useLang();
  const { mainData } = useAppContext();
  const { currentDocument, contentName } = mainData.document;
  const user = mainData.users.user;
  const token = user?.token;
  const { data: references, isLoading: referencesLoading } = useAllReferences(token);

  const isComeCash = contentName === DocumentType.ComeCashFromClients;
  const isDepartment = Boolean(currentDocument?.docValues?.isDepartment);
  const isSupplier = Boolean(currentDocument?.docValues?.isPartner);
  const senderId = Number(currentDocument?.docValues?.senderId) || 0;
  const receiverId = Number(currentDocument?.docValues?.receiverId) || 0;
  const analiticId = Number(currentDocument?.docValues?.analiticId) || 0;
  const show = isComeCash && !isDepartment && senderId > 0;

  const receiver = references?.find((item: ReferenceModel) => item.id === receiverId);
  const analitic = references?.find((item: ReferenceModel) => item.id === analiticId);
  const isOffice = Boolean(receiver?.refValues?.isOffice);
  const needsForeignEnterprise = !isSupplier && isOffice && analiticId > 0;
  const foreignEnterpriseId =
    analitic?.enterpriseId != null ? Number(analitic.enterpriseId) : null;
  const documentEnterpriseId =
    currentDocument?.enterpriseId ?? user?.enterpriseId ?? null;
  const enterpriseId =
    needsForeignEnterprise && foreignEnterpriseId != null
      ? foreignEnterpriseId
      : documentEnterpriseId;
  const enterpriseReady =
    !referencesLoading &&
    (!needsForeignEnterprise || foreignEnterpriseId != null || !analitic);

  const [balance, setBalance] = useState<number | null>(null);
  const [batches, setBatches] = useState<BatchLine[]>([]);
  const [loading, setLoading] = useState(false);

  const documentDate = Number(currentDocument?.date) || 0;
  const schet = isSupplier ? Schet.S60 : Schet.S40;

  useEffect(() => {
    if (!show || !token || !enterpriseReady) {
      setBalance(null);
      setBatches([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const asOf = documentAsOf(documentDate);
    const params = new URLSearchParams({
      schet,
      endDate: String(asOf),
      firstSubcontoId: String(senderId),
    });
    if (enterpriseId != null) {
      params.set('enterpriseId', String(enterpriseId));
    }
    const url = `${process.env.NEXT_PUBLIC_DOMAIN}/api/reports/priceAndBalance?${params.toString()}`;
    const balanceReq = axios.get(url, { headers: { Authorization: `Bearer ${token}` } });
    const incomeReq = isSupplier
      ? Promise.resolve(null)
      : getRentalExpectedIncome(asOf, enterpriseId, token, senderId);

    Promise.all([balanceReq, incomeReq])
      .then(([balanceResponse, income]) => {
        if (cancelled) return;
        setBalance(Number(balanceResponse.data?.balance ?? 0));
        if (!income) {
          setBatches([]);
          return;
        }
        const client =
          income.clients?.find((row) => Number(row.clientId) === senderId) ??
          income.clients?.[0];
        setBatches(toBatchLines(client?.tools ?? []));
      })
      .catch(() => {
        if (!cancelled) {
          setBalance(null);
          setBatches([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [show, token, enterpriseReady, isSupplier, schet, documentDate, senderId, enterpriseId]);

  if (!show) return null;

  if (loading || !enterpriseReady) {
    return <p className={styles.partnerHint}>…</p>;
  }

  if (balance == null) {
    return <p className={styles.partnerHint}>—</p>;
  }

  if (isSupplier) {
    const rounded = roundBalance(balance);
    if (rounded === 0) {
      return <p className={styles.partnerHint}>0</p>;
    }
    const theyOweUs = rounded > 0;
    const label = theyOweUs ? t('Бизга қарздор') : t('Биз қарздормиз');
    return (
      <p className={`${styles.partnerHint} ${theyOweUs ? styles.partnerHintOwedToUs : styles.partnerHintWeOwe}`}>
        {label}: {numberValue(Math.abs(rounded))}
      </p>
    );
  }

  const debt = roundBalance(balance);
  const income = roundBalance(batches.reduce((sum, line) => sum + line.amount, 0));
  const discount = roundBalance(
    Math.max(0, Number(currentDocument?.docValues?.discount) || 0),
  );
  const end = roundBalance(debt + income - discount);

  return (
    <div className={styles.partnerHintBlock}>
      <p className={`${styles.partnerHint} ${hintTone(debt)}`}>
        {t('Қарз')}: {numberValue(debt)}
      </p>
      {batches.length > 0 && (
        <div className={styles.partnerHintBatches}>
          {batches.map((line) => (
            <div key={line.key} className={styles.partnerHintBatch}>
              <span className={styles.partnerHintBatchName}>{line.label}</span>
              <span className={styles.partnerHintBatchSum}>
                ×{line.qty} {numberValue(line.amount)}
              </span>
            </div>
          ))}
          <div className={styles.partnerHintTotal}>
            <span>{t('Жами')}</span>
            <span>{numberValue(income)}</span>
          </div>
        </div>
      )}
      <p className={`${styles.partnerHintFormula} ${hintTone(end)}`}>
        {discount > 0
          ? `${numberValue(debt)} + ${numberValue(income)} − ${numberValue(discount)} = ${numberValue(end)}`
          : `${numberValue(debt)} + ${numberValue(income)} = ${numberValue(end)}`}
      </p>
    </div>
  );
};
