import { Document } from "src/documents/document.model";
import { Schet } from "src/interfaces/report.interface";
import { ReferencesService } from "src/references/references.service";
import type { ResultgetValuesForEntry } from "./getValuesForEntry";
import { resolveClientPaymentStorages } from "./resolveClientPaymentStorages";

const CHANGE_TO_CLIENT_DESCRIPTION = "кайтим";

const parseNumberOrFallback = (value: unknown, fallback: number): number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const buildEntryDescription = (
  shortDescription: string,
  fullDescriptionWithParties: string,
): { description: string; fullDescription: string } => {
  const fullDescription = fullDescriptionWithParties
    ? `${shortDescription} | ${fullDescriptionWithParties}`.substring(0, 255)
    : shortDescription;
  return { description: shortDescription, fullDescription };
};

export type BuildClientCashPaymentEntriesParams = {
  doc: Document;
  clientId: number | null | undefined;
  senderId: number | null | undefined;
  cashFromPartner: number | null | undefined;
  usd: number | null | undefined;
  useNewAccount: boolean;
  descriptionWithParties: string;
  paymentDescription: string;
  errorPrefix: string;
  referencesService: ReferencesService;
  plasticBankFromEnterprise?: boolean;
};

export const buildClientCashPaymentEntries = async ({
  doc,
  clientId,
  cashFromPartner,
  usd,
  useNewAccount,
  descriptionWithParties,
  paymentDescription,
  errorPrefix,
  referencesService,
  plasticBankFromEnterprise,
}: BuildClientCashPaymentEntriesParams): Promise<
  ResultgetValuesForEntry[] | null
> => {
  const cashPayment = parseNumberOrFallback(doc.docValues?.initialPayment, 0);
  const plasticPayment = parseNumberOrFallback(cashFromPartner, 0);
  const bankPayment = parseNumberOrFallback(doc.docValues?.bankPayment, 0);
  const usdAmount = parseNumberOrFallback(usd, 0);
  const currencyRate = parseNumberOrFallback(doc.docValues?.currency, 0);
  const changeToClient = parseNumberOrFallback(
    doc.docValues?.changeToClient,
    0,
  );

  if (
    cashPayment <= 0 &&
    plasticPayment <= 0 &&
    bankPayment <= 0 &&
    (usdAmount <= 0 || currencyRate <= 0) &&
    changeToClient <= 0
  ) {
    return null;
  }

  const cashSchet = useNewAccount ? Schet.S50 : Schet.S00;
  const bankSchet = useNewAccount ? Schet.S51 : Schet.S00;
  const entries: ResultgetValuesForEntry[] = [];

  const pushPaymentEntry = (
    storageId: number,
    totalAmount: number,
    entryUsd: number,
    schet: Schet = cashSchet,
  ) => {
    const { description, fullDescription } = buildEntryDescription(
      paymentDescription,
      descriptionWithParties,
    );
    entries.push({
      debet: schet,
      kredit: Schet.S40,
      debetFirstSubcontoId: storageId,
      debetSecondSubcontoId: clientId ?? null,
      kreditFirstSubcontoId: clientId ?? null,
      kreditSecondSubcontoId: storageId,
      count: 0,
      total: totalAmount,
      usd: entryUsd,
      description,
      fullDescription,
    });
  };

  const storages = await resolveClientPaymentStorages({
    doc,
    referencesService,
    errorPrefix,
    needCash: cashPayment > 0 || changeToClient > 0,
    needPlastic: plasticPayment > 0,
    needForeign: usdAmount > 0 && currencyRate > 0,
    needBank: bankPayment > 0,
    plasticBankFromEnterprise,
  });

  if (cashPayment > 0 && storages.cashStorageId) {
    pushPaymentEntry(storages.cashStorageId, cashPayment, 0);
  }

  if (plasticPayment > 0 && storages.plasticStorageId) {
    pushPaymentEntry(storages.plasticStorageId, plasticPayment, 0);
  }

  if (bankPayment > 0 && storages.bankStorageId) {
    pushPaymentEntry(storages.bankStorageId, bankPayment, 0, bankSchet);
  }

  if (usdAmount > 0 && currencyRate > 0 && storages.foreignStorageId) {
    pushPaymentEntry(
      storages.foreignStorageId,
      currencyRate * usdAmount,
      usdAmount,
    );
  }

  if (changeToClient > 0 && storages.cashStorageId) {
    const cashStorageId = storages.cashStorageId;
    const { description, fullDescription } = buildEntryDescription(
      CHANGE_TO_CLIENT_DESCRIPTION,
      descriptionWithParties,
    );
    entries.push({
      debet: Schet.S40,
      kredit: cashSchet,
      debetFirstSubcontoId: clientId ?? null,
      debetSecondSubcontoId: cashStorageId,
      kreditFirstSubcontoId: cashStorageId,
      kreditSecondSubcontoId: clientId ?? null,
      count: 0,
      total: changeToClient,
      usd: 0,
      description,
      fullDescription,
    });
  }

  return entries.length ? entries : null;
};
