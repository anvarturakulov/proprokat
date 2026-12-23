import axios from 'axios';

export type ClientCollectionRow = {
  clientId: number;
  clientName: string;
  phones: string[];
  balance: number;
  rentOnHand: number;
  toDemand: number;
  toolsQty: number;
};

export type ClientCollectionResponse = {
  reportType: 'CLIENT_COLLECTION';
  asOf: number;
  clients: ClientCollectionRow[];
};

export type ClientCollectionUnpaidRow = {
  docId: number;
  date: number;
  documentType: string;
  charged: number;
  paid: number;
  remaining: number;
  comment: string;
  debtComment: string;
};

export type ClientCollectionToolRow = {
  toolId: number;
  toolName: string;
  count: number;
  settlementDate: number;
  hourlyTariff: number;
  dailyTariff: number;
  rentBasis: 'legacy' | 'hour' | 'day';
  /** Дни при rentBasis 'day', иначе часы. */
  billedUnits: number;
  rentSum: number;
  transferDocId: number;
  isSublease: boolean;
};

export type ClientCollectionHistoryRow = {
  entryId: number;
  docId: number;
  date: number;
  documentType: string;
  subject: string;
  description: string;
  charge: number;
  payment: number;
  balance: number;
};

export type ClientCollectionDetailsResponse = {
  reportType: 'CLIENT_COLLECTION_CLIENT';
  asOf: number;
  clientId: number;
  balance: number;
  advance: number;
  rentOnHand: number;
  toDemand: number;
  unpaid: ClientCollectionUnpaidRow[];
  tools: ClientCollectionToolRow[];
  history: ClientCollectionHistoryRow[];
};

const URL = process.env.NEXT_PUBLIC_DOMAIN + '/api/reports/clientCollection';

const authConfig = (token: string) => ({
  headers: { Authorization: `Bearer ${token}` },
});

export const getClientCollection = async (
  asOf: number,
  enterpriseId: number,
  token: string,
): Promise<ClientCollectionResponse> => {
  const response = await axios.get(URL, {
    ...authConfig(token),
    params: { asOf, enterpriseId },
  });
  return response.data;
};

export const getClientCollectionDetails = async (
  asOf: number,
  enterpriseId: number,
  clientId: number,
  token: string,
): Promise<ClientCollectionDetailsResponse> => {
  const response = await axios.get(`${URL}/client`, {
    ...authConfig(token),
    params: { asOf, enterpriseId, clientId },
  });
  return response.data;
};
