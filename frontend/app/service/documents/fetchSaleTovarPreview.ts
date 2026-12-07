import axios from 'axios';
import { DocumentModel, SaleTovarPreviewRow } from '@/app/interfaces/document.interface';

export const getSaleTovarPreviewParams = (
  currentDocument: DocumentModel,
  enterpriseId: number | null | undefined,
): { params: Record<string, string | number>; error?: string } => {
  const warehouseId = currentDocument?.docValues?.senderId;
  const documentDate = Number(currentDocument?.date) || 0;

  if (!warehouseId || !documentDate) {
    return { params: {}, error: 'Склад-отправитель и дата документа обязательны' };
  }

  const params: Record<string, string | number> = {
    warehouseId,
    date: documentDate,
  };
  if (enterpriseId != null) {
    params.enterpriseId = enterpriseId;
  }

  return { params };
};

export const fetchSaleTovarPreview = async (
  currentDocument: DocumentModel,
  token: string | undefined,
  enterpriseId: number | null | undefined,
): Promise<SaleTovarPreviewRow[]> => {
  const { params, error } = getSaleTovarPreviewParams(currentDocument, enterpriseId);
  if (error) {
    throw new Error(error);
  }

  const { data } = await axios.get<SaleTovarPreviewRow[]>(
    `${process.env.NEXT_PUBLIC_DOMAIN}/api/documents/sale-tovar/preview`,
    {
      headers: { Authorization: `Bearer ${token}` },
      params,
    },
  );

  return Array.isArray(data) ? data : [];
};
