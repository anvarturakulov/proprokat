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
import styles from '../../docValues.module.css';

const roundBalance = (value: number): number => Math.round(value * 10) / 10;

/** Начало следующего года: остатки читаются как date < targetDate, поэтому входят все проводки года. */
const endOfDocumentYear = (documentDate: number | undefined | null): number => {
  const base = documentDate && documentDate > 0 ? documentDate : Date.now();
  const year = new Date(base).getFullYear();
  return new Date(year + 1, 0, 1).getTime();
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
  const [loading, setLoading] = useState(false);

  const endDate = endOfDocumentYear(currentDocument?.date);
  const schet = isSupplier ? Schet.S60 : Schet.S40;

  useEffect(() => {
    if (!show || !token || !enterpriseReady) {
      setBalance(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({
      schet,
      endDate: String(endDate),
      firstSubcontoId: String(senderId),
    });
    if (enterpriseId != null) {
      params.set('enterpriseId', String(enterpriseId));
    }
    const url = `${process.env.NEXT_PUBLIC_DOMAIN}/api/reports/priceAndBalance?${params.toString()}`;
    axios
      .get(url, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => {
        if (!cancelled) setBalance(Number(response.data?.balance ?? 0));
      })
      .catch(() => {
        if (!cancelled) setBalance(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [show, token, enterpriseReady, schet, endDate, senderId, enterpriseId]);

  if (!show) return null;

  if (loading || !enterpriseReady) {
    return <p className={styles.partnerHint}>…</p>;
  }

  if (balance == null) {
    return <p className={styles.partnerHint}>—</p>;
  }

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
};
