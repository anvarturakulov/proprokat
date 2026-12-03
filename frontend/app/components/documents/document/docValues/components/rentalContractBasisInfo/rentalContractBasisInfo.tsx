'use client';
import { t } from '@/app/i18n/t';

import useSWR from 'swr';
import { useAppContext } from '@/app/context/app.context';
import { DocumentType } from '@/app/interfaces/document.interface';
import {
  formatRentalContractBasis,
  formatRentalContractBasisUz,
} from '@/app/interfaces/rentalContract.interface';
import { rentalContractsApi } from '@/app/service/rentalContracts/rentalContracts.service';
import { MISSING_RENTAL_CONTRACT_WARNING } from '../../../selects/selectReferenceInForm/utils/validateIndividualClientForTools';
import styles from './rentalContractBasisInfo.module.css';

const MISSING_CONTRACT_TEXT = 'Шартнома топилмади';

interface RentalContractBasisInfoProps {
  warnings?: string[];
}

export const RentalContractBasisInfo = ({
  warnings = [],
}: RentalContractBasisInfoProps): JSX.Element | null => {
  const { mainData } = useAppContext();
  const { currentDocument, contentName } = mainData.document;
  const token = mainData.users.user?.token;

  const isTransfer = contentName === DocumentType.TransferToolsToClient
    || contentName === DocumentType.OrderToolsToClient;
  const isReceive = contentName === DocumentType.ReceiveToolsFromClient;
  if (!isTransfer && !isReceive) return null;

  const clientId = isTransfer
    ? Number(currentDocument?.docValues?.receiverId) || 0
    : Number(currentDocument?.docValues?.senderId) || 0;
  const asOf = Number(currentDocument?.date) || Date.now();

  const { data: activeContract, isLoading } = useSWR(
    token && clientId > 0 ? ['rental-contract-active', clientId, asOf] : null,
    () => rentalContractsApi.getActiveByClient(token!, clientId, asOf),
  );

  const basis = isTransfer
    ? formatRentalContractBasisUz(activeContract)
    : formatRentalContractBasis(activeContract);

  let text = '—';
  if (clientId <= 0) {
    text = '—';
  } else if (isLoading && activeContract === undefined) {
    text = '…';
  } else if (basis) {
    text = basis;
  } else {
    text = MISSING_CONTRACT_TEXT;
  }

  const missingContract = text === MISSING_CONTRACT_TEXT;
  const extraWarnings = warnings.filter(
    (warning) => warning !== MISSING_RENTAL_CONTRACT_WARNING,
  );

  return (
    <div className={styles.box}>
      <strong className={styles.label}>{t("Асос:")}</strong>
      <span className={missingContract ? styles.valueMissing : styles.value}>{text}</span>
      {extraWarnings.length > 0 ? (
        <ul className={styles.warnings}>
          {extraWarnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};
