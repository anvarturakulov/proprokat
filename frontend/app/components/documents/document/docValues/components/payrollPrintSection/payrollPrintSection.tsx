'use client';

import { useCallback, useMemo, useRef } from 'react';
import { useReactToPrint } from 'react-to-print';
import { useAppContext } from '@/app/context/app.context';
import { DocumentModel, DocumentType } from '@/app/interfaces/document.interface';
import { ReferenceModel } from '@/app/interfaces/reference.interface';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import PayrollPrintDocument from '../../../payrollPrintDocument/payrollPrintDocument';

export const usePayrollPrint = () => {
  const printRef = useRef<HTMLDivElement>(null);
  const { mainData } = useAppContext();
  const { currentDocument } = mainData.document;
  const token = mainData.users.user?.token;
  const { data: references } = useAllReferences(token);
  const isPayroll =
    currentDocument?.documentType === DocumentType.LeaveCash &&
    Boolean(currentDocument?.docValues?.isPayroll);

  const workerNames = useMemo(() => {
    const map: Record<number, string> = {};
    (references || []).forEach((ref: ReferenceModel) => {
      if (ref.id == null) return;
      map[ref.id] = ref.name;
    });
    return map;
  }, [references]);

  const cashName = references?.find(
    (item: ReferenceModel) => item.id === currentDocument?.docValues?.senderId,
  )?.name;

  const printFn = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Тўлов ведомости ${currentDocument?.id ?? ''}`,
  });

  const handlePrint = useCallback(() => {
    printFn();
  }, [printFn]);

  const PrintContent =
    isPayroll && currentDocument ? (
      <div style={{ display: 'none' }}>
        <PayrollPrintDocument
          ref={printRef}
          document={currentDocument as DocumentModel}
          cashName={cashName}
          workerNames={workerNames}
        />
      </div>
    ) : null;

  return { handlePrint, PrintContent, isPayroll };
};
