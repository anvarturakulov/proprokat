'use client';

import { useEffect, useRef } from 'react';
import { DocumentModel, DocumentType } from '@/app/interfaces/document.interface';
import { useReceiveToolsPrint } from '@/app/components/documents/document/docValues/components/receiveToolsPrintSection/receiveToolsPrintSection';
import { useSaleTovarPrint } from '@/app/components/documents/document/docValues/components/saleTovarPrintSection/saleTovarPrintSection';
import { useTransferToolsPrint } from '@/app/components/documents/document/docValues/components/transferToolsPrintSection/transferToolsPrintSection';

function TransferHost({ document }: { document: DocumentModel }) {
  const { handlePrint, PrintContent } = useTransferToolsPrint(document);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void handlePrint();
  }, [handlePrint]);
  return PrintContent;
}

function ReceiveHost({ document }: { document: DocumentModel }) {
  const { handlePrint, PrintContent } = useReceiveToolsPrint(document);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void handlePrint();
  }, [handlePrint]);
  return PrintContent;
}

function SaleTovarHost({ document }: { document: DocumentModel }) {
  const { handlePrint, PrintContent } = useSaleTovarPrint(document);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    handlePrint();
  }, [handlePrint]);
  return PrintContent;
}

/** Скрытый бланк накладной. Монтируется на один выбранный документ. */
export function JournalToolsWaybillPrint({ document }: { document: DocumentModel }) {
  if (document.documentType === DocumentType.SaleTovar) {
    return <SaleTovarHost document={document} />;
  }
  if (document.documentType === DocumentType.ReceiveToolsFromClient) {
    return <ReceiveHost document={document} />;
  }
  return <TransferHost document={document} />;
}
