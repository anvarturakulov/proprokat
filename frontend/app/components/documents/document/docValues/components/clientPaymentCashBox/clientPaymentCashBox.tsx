import { useLang } from '@/app/i18n/LanguageProvider';
import { t } from '@/app/i18n/t';
import { useEffect, useRef } from 'react';
import { useAppContext } from '@/app/context/app.context';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import { DocSTATUS, DocumentType } from '@/app/interfaces/document.interface';
import { ReferenceModel, TypeSECTION } from '@/app/interfaces/reference.interface';
import {
  enterpriseSectionStorages,
  splitUserPaymentStorages,
} from '@/app/service/documents/userPaymentStorages';
import { InputInForm } from '../../../inputs/inputInForm/inputInForm';
import styles from '../../docValues.module.css';

export const ClientPaymentCashBox = (): JSX.Element => {
  useLang();
  const { mainData, setMainData } = useAppContext();
  const mainDataRef = useRef(mainData);
  mainDataRef.current = mainData;
  const token = mainData.users.user?.token;
  const { data: references } = useAllReferences(token);
  const doc = mainData.document.currentDocument;
  const documentType = doc?.documentType || mainData.document.contentName;
  const plasticBankFromEnterprise =
    documentType === DocumentType.TransferToolsToClient ||
    documentType === DocumentType.ReceiveToolsFromClient ||
    documentType === DocumentType.TransferSubleaseToolsToClient ||
    documentType === DocumentType.ReceiveSubleaseToolsFromClient;
  const paymentRefs = references as ReferenceModel[] | undefined;
  const { cash, foreign, plastic: allowedPlastic, bank: allowedBank } =
    splitUserPaymentStorages(
      paymentRefs,
      mainData.users.user?.allowedStorageIds,
    );
  const enterpriseId =
    doc?.enterpriseId ?? mainData.users.user?.enterpriseId ?? null;
  const plastic = plasticBankFromEnterprise
    ? enterpriseSectionStorages(paymentRefs, enterpriseId, TypeSECTION.PLASTIK)
    : allowedPlastic;
  const bank = plasticBankFromEnterprise
    ? enterpriseSectionStorages(paymentRefs, enterpriseId, TypeSECTION.BANK)
    : allowedBank;
  const status = doc?.docStatus;
  const editable = !status || status === DocSTATUS.OPEN;
  const onlyPlasticId = plastic.length === 1 ? Number(plastic[0].id) : 0;
  const currentPlasticId = Number(doc?.docValues?.plasticStorageId) || 0;
  const onlyBankId = bank.length === 1 ? Number(bank[0].id) : 0;
  const currentBankId = Number(doc?.docValues?.bankStorageId) || 0;

  useEffect(() => {
    if (!editable || !setMainData || !onlyPlasticId) return;
    const current = mainDataRef.current.document.currentDocument;
    if (!current?.docValues) return;
    if (Number(current.docValues.plasticStorageId) === onlyPlasticId) return;
    setMainData('currentDocument', {
      ...current,
      docValues: {
        ...current.docValues,
        plasticStorageId: onlyPlasticId,
      },
    });
  }, [editable, onlyPlasticId, currentPlasticId, setMainData]);

  useEffect(() => {
    if (!editable || !setMainData || !onlyBankId) return;
    const current = mainDataRef.current.document.currentDocument;
    if (!current?.docValues) return;
    if (Number(current.docValues.bankStorageId) === onlyBankId) return;
    setMainData('currentDocument', {
      ...current,
      docValues: {
        ...current.docValues,
        bankStorageId: onlyBankId,
      },
    });
  }, [editable, onlyBankId, currentBankId, setMainData]);

  const setPlasticId = (value: string) => {
    const current = mainDataRef.current.document.currentDocument;
    if (!editable || !setMainData || !current?.docValues) return;
    const id = Number(value);
    setMainData('currentDocument', {
      ...current,
      docValues: {
        ...current.docValues,
        plasticStorageId: Number.isFinite(id) && id > 0 ? id : null,
      },
    });
  };

  const setBankId = (value: string) => {
    const current = mainDataRef.current.document.currentDocument;
    if (!editable || !setMainData || !current?.docValues) return;
    const id = Number(value);
    setMainData('currentDocument', {
      ...current,
      docValues: {
        ...current.docValues,
        bankStorageId: Number.isFinite(id) && id > 0 ? id : null,
      },
    });
  };

  return (
    <div className={styles.cashBox}>
      <div>
        <InputInForm
          nameControl="initialPayment"
          type="number"
          label="Накд"
          labelPosition="top"
          visible={true}
        />
        {cash.length === 1 && (
          <div className={styles.cashStorageName}>{cash[0].name}</div>
        )}
      </div>
      <div>
        <InputInForm
          nameControl="cashFromPartner"
          type="number"
          label="Пластик"
          labelPosition="top"
          visible={true}
        />
        {plastic.length > 1 && (
          <select
            className={styles.plasticSelect}
            value={currentPlasticId || ''}
            disabled={!editable}
            onChange={(event) => setPlasticId(event.target.value)}
          >
            <option value="">{t("Картани танланг")}</option>
            {plastic.map((card) => (
              <option key={card.id} value={card.id}>
                {card.name}
              </option>
            ))}
          </select>
        )}
        {plastic.length === 1 && (
          <div className={styles.cashStorageName}>{plastic[0].name}</div>
        )}
      </div>
      <div>
        <InputInForm
          nameControl="bankPayment"
          type="number"
          label="Банк"
          labelPosition="top"
          visible={true}
        />
        {bank.length > 1 && (
          <select
            className={styles.plasticSelect}
            value={currentBankId || ''}
            disabled={!editable}
            onChange={(event) => setBankId(event.target.value)}
          >
            <option value="">{t("Ҳисобни танланг")}</option>
            {bank.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        )}
        {bank.length === 1 && (
          <div className={styles.cashStorageName}>{bank[0].name}</div>
        )}
      </div>
      <InputInForm
        nameControl="currency"
        type="number"
        label="Курс"
        labelPosition="top"
        visible={true}
      />
      <div>
        <InputInForm
          nameControl="usd"
          type="number"
          label="USD"
          labelPosition="top"
          visible={true}
        />
        {foreign.length === 1 && (
          <div className={styles.cashStorageName}>{foreign[0].name}</div>
        )}
      </div>
      <InputInForm
        nameControl="changeToClient"
        type="number"
        label="Кайтим"
        labelPosition="top"
        visible={true}
      />
    </div>
  );
};
