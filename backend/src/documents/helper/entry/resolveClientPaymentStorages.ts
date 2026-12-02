import { Document } from "src/documents/document.model";
import { TypeSECTION } from "src/interfaces/reference.interface";
import { ReferencesService } from "src/references/references.service";
import { User } from "src/users/users.model";

type StorageRow = {
  id: number;
  isFolder?: boolean;
  refValues?: {
    typeSection?: string | null;
    isForeign?: boolean | null;
    markToDeleted?: boolean | null;
  } | null;
};

export type ResolvedClientPaymentStorages = {
  cashStorageId: number | null;
  plasticStorageId: number | null;
  foreignStorageId: number | null;
  bankStorageId: number | null;
};

const isNakd = (storage: StorageRow): boolean =>
  storage.refValues?.typeSection === TypeSECTION.CASH &&
  storage.refValues?.isForeign !== true;

const isForeignCash = (storage: StorageRow): boolean =>
  storage.refValues?.typeSection === TypeSECTION.CASH &&
  storage.refValues?.isForeign === true;

const isPlastic = (storage: StorageRow): boolean =>
  storage.refValues?.typeSection === TypeSECTION.PLASTIK;

const isBank = (storage: StorageRow): boolean =>
  storage.refValues?.typeSection === TypeSECTION.BANK;

const allowedIdsOf = (user: User): number[] => {
  const raw = user.allowedStorageIds;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id) && id > 0);
};

const pickSingle = (
  items: StorageRow[],
  noneMessage: string,
  manyMessage: string,
): number => {
  if (items.length === 0) {
    throw new Error(noneMessage);
  }
  if (items.length > 1) {
    throw new Error(manyMessage);
  }
  return Number(items[0].id);
};

const resolveChosenStorage = (
  items: StorageRow[],
  requested: number,
  noneMessage: string,
  chooseMessage: string,
  notAllowedMessage: string,
): number => {
  if (items.length === 0) {
    throw new Error(noneMessage);
  }
  if (items.length === 1) {
    const onlyId = Number(items[0].id);
    if (requested && requested !== onlyId) {
      throw new Error(notAllowedMessage);
    }
    return onlyId;
  }
  if (!requested) {
    throw new Error(chooseMessage);
  }
  if (!items.some((item) => Number(item.id) === requested)) {
    throw new Error(notAllowedMessage);
  }
  return requested;
};

const activeStorages = (rows: StorageRow[]): StorageRow[] =>
  rows.filter(
    (storage) => !storage.isFolder && storage.refValues?.markToDeleted !== true,
  );

/**
 * Накд и валюта — единственная касса этого вида в allowedStorageIds автора.
 * Пластик и банк — из того же списка, либо (plasticBankFromEnterprise) все счета предприятия документа.
 */
export const resolveClientPaymentStorages = async ({
  doc,
  referencesService,
  errorPrefix,
  needCash,
  needPlastic,
  needForeign,
  needBank,
  plasticBankFromEnterprise,
}: {
  doc: Document;
  referencesService: ReferencesService;
  errorPrefix: string;
  needCash: boolean;
  needPlastic: boolean;
  needForeign: boolean;
  needBank?: boolean;
  plasticBankFromEnterprise?: boolean;
}): Promise<ResolvedClientPaymentStorages> => {
  const empty: ResolvedClientPaymentStorages = {
    cashStorageId: null,
    plasticStorageId: null,
    foreignStorageId: null,
    bankStorageId: null,
  };
  if (!needCash && !needPlastic && !needForeign && !needBank) {
    return empty;
  }

  const needsAuthorList =
    needCash || needForeign || ((needPlastic || needBank) && !plasticBankFromEnterprise);
  const userId = Number(doc.userId);
  let user: User | null = null;
  if (needsAuthorList || !Number(doc.enterpriseId)) {
    if (!userId) {
      throw new Error(
        `${errorPrefix}: не найден автор документа для подбора кассы`,
      );
    }
    user = await User.findByPk(userId);
    if (!user && needsAuthorList) {
      throw new Error(
        `${errorPrefix}: не найден автор документа для подбора кассы`,
      );
    }
  }

  const storages = user
    ? activeStorages(
        (await referencesService.findStoragesByIds(
          allowedIdsOf(user),
        )) as StorageRow[],
      )
    : [];

  const cashStorageId = needCash
    ? pickSingle(
        storages.filter(isNakd),
        `${errorPrefix}: в списке складов пользователя нет наличной кассы`,
        `${errorPrefix}: в списке складов пользователя несколько наличных касс`,
      )
    : null;

  const foreignStorageId = needForeign
    ? pickSingle(
        storages.filter(isForeignCash),
        `${errorPrefix}: в списке складов пользователя нет валютной кассы`,
        `${errorPrefix}: в списке складов пользователя несколько валютных касс`,
      )
    : null;

  let plasticPool = storages;
  let bankPool = storages;
  if (plasticBankFromEnterprise && (needPlastic || needBank)) {
    const enterpriseId =
      Number(doc.enterpriseId) || Number(user?.enterpriseId) || 0;
    if (!enterpriseId) {
      throw new Error(
        `${errorPrefix}: не найдено предприятие для подбора пластика и банка`,
      );
    }
    const enterpriseStorages = activeStorages(
      (await referencesService.findEnterpriseSectionStorages(enterpriseId, [
        TypeSECTION.PLASTIK,
        TypeSECTION.BANK,
      ])) as StorageRow[],
    );
    plasticPool = enterpriseStorages;
    bankPool = enterpriseStorages;
  }

  const plasticNone = plasticBankFromEnterprise
    ? `${errorPrefix}: на предприятии нет пластиковой карты`
    : `${errorPrefix}: в списке складов пользователя нет пластиковой карты`;
  const plasticOutside = plasticBankFromEnterprise
    ? `${errorPrefix}: выбранная пластиковая карта не относится к предприятию документа`
    : `${errorPrefix}: выбранная пластиковая карта не входит в список складов пользователя`;
  const bankNone = plasticBankFromEnterprise
    ? `${errorPrefix}: на предприятии нет банковского счёта`
    : `${errorPrefix}: в списке складов пользователя нет банковского счёта`;
  const bankOutside = plasticBankFromEnterprise
    ? `${errorPrefix}: выбранный банковский счёт не относится к предприятию документа`
    : `${errorPrefix}: выбранный банковский счёт не входит в список складов пользователя`;

  let plasticStorageId: number | null = null;
  if (needPlastic) {
    plasticStorageId = resolveChosenStorage(
      plasticPool.filter(isPlastic),
      Number(doc.docValues?.plasticStorageId) || 0,
      plasticNone,
      `${errorPrefix}: выберите пластиковую карту`,
      plasticOutside,
    );
    if (doc.docValues && plasticStorageId) {
      doc.docValues.plasticStorageId = plasticStorageId;
    }
  }

  let bankStorageId: number | null = null;
  if (needBank) {
    bankStorageId = resolveChosenStorage(
      bankPool.filter(isBank),
      Number(doc.docValues?.bankStorageId) || 0,
      bankNone,
      `${errorPrefix}: выберите банковский счёт`,
      bankOutside,
    );
    if (doc.docValues && bankStorageId) {
      doc.docValues.bankStorageId = bankStorageId;
    }
  }

  return { cashStorageId, plasticStorageId, foreignStorageId, bankStorageId };
};
