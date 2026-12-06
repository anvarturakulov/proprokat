'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { useReactToPrint } from 'react-to-print';
import { DocumentModel } from '@/app/interfaces/document.interface';
import { ReferenceModel } from '@/app/interfaces/reference.interface';
import { responsibleWorkerNames } from '@/app/service/documents/responsibleToolWorkers';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import { useAppContext } from '@/app/context/app.context';
import { rentalContractsApi } from '@/app/service/rentalContracts/rentalContracts.service';
import { formatRentalContractBasisUz } from '@/app/interfaces/rentalContract.interface';
import ReceiveToolsPrintDocument from '../../../receiveToolsPrintDocument/receiveToolsPrintDocument';
import {
  askPrintCopyCount,
  DEFAULT_PRINT_COPIES,
} from '../../../printCopies/printCopies';
import { formatPartnerPhonesWithContacts } from '@/app/utils/partnerPhoneSelect';
import { getUserName } from '@/app/components/journals/journal/helpers/journal.functions';

export const useReceiveToolsPrint = (documentOverride?: DocumentModel | null) => {
  const printRef = useRef<HTMLDivElement>(null);
  const { mainData } = useAppContext();
  const currentDocument =
    documentOverride !== undefined ? documentOverride : mainData.document.currentDocument;
  const token = mainData.users.user?.token;
  const { data: references } = useAllReferences(token);

  const clientId = Number(currentDocument?.docValues?.senderId) || 0;
  const asOf = Number(currentDocument?.date) || Date.now();

  const { data: activeContract, mutate } = useSWR(
    token && clientId > 0 ? ['rental-contract-active', clientId, asOf] : null,
    () => rentalContractsApi.getActiveByClient(token!, clientId, asOf),
  );

  const [printBasisOverride, setPrintBasisOverride] = useState<string | null>(null);
  const [copyCount, setCopyCount] = useState(DEFAULT_PRINT_COPIES);
  const [printedAt, setPrintedAt] = useState<number | undefined>(undefined);
  const [shouldPrint, setShouldPrint] = useState(false);
  const authorId = Number(currentDocument?.userId);
  const printedBy = authorId > 0 ? getUserName(authorId, mainData) : undefined;

  const contractBasis =
    printBasisOverride ?? formatRentalContractBasisUz(activeContract);

  const toolNames = useMemo(() => {
    const map: Record<number, string> = {};
    (references || []).forEach((ref: ReferenceModel) => {
      if (ref.id == null) return;
      map[ref.id] = ref.name;
    });
    return map;
  }, [references]);

  const client = references?.find(
    (r: ReferenceModel) => r.id === currentDocument?.docValues?.senderId,
  );
  const clientName = client?.name;
  const clientPhones = formatPartnerPhonesWithContacts(client?.refValues);
  const delivererName = references?.find(
    (r: ReferenceModel) => r.id === currentDocument?.docValues?.delivererId,
  )?.name;
  const electricResponsibleName = useMemo(
    () => responsibleWorkerNames(references, 'responsibleForElectricTools'),
    [references],
  );
  const constructionResponsibleName = useMemo(
    () => responsibleWorkerNames(references, 'responsibleForConstructionTools'),
    [references],
  );

  const printFn = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Ускуналарни қайтариш ва ҳисоб-китоб қилиш далолатномаси ${currentDocument?.id ?? ''}`,
  });

  useEffect(() => {
    if (!shouldPrint || references === undefined) return;
    setShouldPrint(false);
    printFn();
  }, [shouldPrint, references, contractBasis, copyCount, printFn]);

  const handlePrint = useCallback(async () => {
    const n = askPrintCopyCount();
    if (n == null) return;

    setCopyCount(n);
    setPrintedAt(Date.now());

    if (token && clientId > 0) {
      const fresh = await mutate();
      setPrintBasisOverride(formatRentalContractBasisUz(fresh));
    } else {
      setPrintBasisOverride('');
    }
    setShouldPrint(true);
  }, [token, clientId, mutate]);

  const PrintContent = currentDocument ? (
    <div style={{ display: 'none' }}>
      <ReceiveToolsPrintDocument
        ref={printRef}
        document={currentDocument as DocumentModel}
        clientName={clientName}
        clientPhones={clientPhones}
        delivererName={delivererName}
        contractBasis={contractBasis}
        toolNames={toolNames}
        copyCount={copyCount}
        printedBy={printedBy}
        printedAt={printedAt}
        electricResponsibleName={electricResponsibleName}
        constructionResponsibleName={constructionResponsibleName}
      />
    </div>
  ) : null;

  return { handlePrint, PrintContent };
};
