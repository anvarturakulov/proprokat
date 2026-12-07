'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import { DocumentModel } from '@/app/interfaces/document.interface';
import { ReferenceModel } from '@/app/interfaces/reference.interface';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import { useAppContext } from '@/app/context/app.context';
import SaleTovarPrintDocument from '../../../saleTovarPrintDocument/saleTovarPrintDocument';
import {
  askPrintCopyCount,
  DEFAULT_PRINT_COPIES,
} from '../../../printCopies/printCopies';
import { formatPartnerPhonesWithContacts } from '@/app/utils/partnerPhoneSelect';
import { getUserName } from '@/app/components/journals/journal/helpers/journal.functions';

export const useSaleTovarPrint = (documentOverride?: DocumentModel | null) => {
  const printRef = useRef<HTMLDivElement>(null);
  const { mainData } = useAppContext();
  const currentDocument =
    documentOverride !== undefined ? documentOverride : mainData.document.currentDocument;
  const token = mainData.users.user?.token;
  const { data: references } = useAllReferences(token);

  const [copyCount, setCopyCount] = useState(DEFAULT_PRINT_COPIES);
  const [printedAt, setPrintedAt] = useState<number | undefined>(undefined);
  const [shouldPrint, setShouldPrint] = useState(false);
  const authorId = Number(currentDocument?.userId);
  const printedBy = authorId > 0 ? getUserName(authorId, mainData) : undefined;

  const { itemNames, itemUnits } = useMemo(() => {
    const names: Record<number, string> = {};
    const units: Record<number, string> = {};
    (references || []).forEach((ref: ReferenceModel) => {
      if (ref.id == null) return;
      names[ref.id] = ref.name;
      const unit = ref.refValues?.unit?.trim();
      if (unit) units[ref.id] = unit;
    });
    return { itemNames: names, itemUnits: units };
  }, [references]);

  const warehouse = references?.find(
    (ref: ReferenceModel) => ref.id === currentDocument?.docValues?.senderId,
  );
  const client = references?.find(
    (ref: ReferenceModel) => ref.id === currentDocument?.docValues?.receiverId,
  );
  const warehouseName = warehouse?.name;
  const clientName = client?.name;
  const clientPhones = formatPartnerPhonesWithContacts(client?.refValues);

  const printFn = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Товар сотуви накладнойси ${currentDocument?.id ?? ''}`,
  });

  useEffect(() => {
    if (!shouldPrint || references === undefined) return;
    setShouldPrint(false);
    printFn();
  }, [shouldPrint, references, copyCount, printFn]);

  const handlePrint = useCallback(() => {
    const n = askPrintCopyCount();
    if (n == null) return;
    setCopyCount(n);
    setPrintedAt(Date.now());
    setShouldPrint(true);
  }, []);

  const PrintContent = currentDocument ? (
    <div style={{ display: 'none' }}>
      <SaleTovarPrintDocument
        ref={printRef}
        document={currentDocument as DocumentModel}
        warehouseName={warehouseName}
        clientName={clientName}
        clientPhones={clientPhones}
        itemNames={itemNames}
        itemUnits={itemUnits}
        copyCount={copyCount}
        printedBy={printedBy}
        printedAt={printedAt}
      />
    </div>
  ) : null;

  return { handlePrint, PrintContent };
};
