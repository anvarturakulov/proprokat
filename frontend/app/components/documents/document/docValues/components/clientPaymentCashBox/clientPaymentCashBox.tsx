import { useLang } from '@/app/i18n/LanguageProvider';
import { t } from '@/app/i18n/t';
import { useEffect, useRef } from 'react';
import { useAppContext } from '@/app/context/app.context';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import { DocSTATUS } from '@/app/interfaces/document.interface';
import { ReferenceModel } from '@/app/interfaces/reference.interface';
import { splitUserPaymentStorages } from '@/app/service/documents/userPaymentStorages';
import { InputInForm } from '../../../inputs/inputInForm/inputInForm';
import styles from '../../docValues.module.css';

export const ClientPaymentCashBox = (): JSX.Element => {
  useLang();
  const { mainData, setMainData } = useAppContext();
  const mainDataRef = useRef(mainData);
  mainDataRef.current = mainData;
  const token = mainData.users.user?.token;
  const { data: references } = useAllReferences(token);
  const { cash, foreign, plastic } = splitUserPaymentStorages(
    references as ReferenceModel[] | undefined,
    mainData.users.user?.allowedStorageIds,
  );

  const doc = mainData.document.currentDocument;
  const status = doc?.docStatus;
  const editable = !status || status === DocSTATUS.OPEN;
  const onlyPlasticId = plastic.length === 1 ? Number(plastic[0].id) : 0;
  const currentPlasticId = Number(doc?.docValues?.plasticStorageId) || 0;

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
