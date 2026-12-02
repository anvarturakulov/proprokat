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
};

const isNakd = (storage: StorageRow): boolean =>
  storage.refValues?.typeSection === TypeSECTION.CASH &&
  storage.refValues?.isForeign !== true;

const isForeignCash = (storage: StorageRow): boolean =>
  storage.refValues?.typeSection === TypeSECTION.CASH &&
  storage.refValues?.isForeign === true;

const isPlastic = (storage: StorageRow): boolean =>
  storage.refValues?.typeSection === TypeSECTION.PLASTIK;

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

/**
 * Накд и валюта — единственная касса этого вида в allowedStorageIds автора.
 * Пластик — единственная карта из того же списка, либо карта, выбранная в документе.
 */
export const resolveClientPaymentStorages = async ({
  doc,
  referencesService,
  errorPrefix,
  needCash,
  needPlastic,
  needForeign,
}: {
  doc: Document;
  referencesService: ReferencesService;
  errorPrefix: string;
  needCash: boolean;
  needPlastic: boolean;
  needForeign: boolean;
}): Promise<ResolvedClientPaymentStorages> => {
  const empty: ResolvedClientPaymentStorages = {
    cashStorageId: null,
    plasticStorageId: null,
    foreignStorageId: null,
  };
  if (!needCash && !needPlastic && !needForeign) {
    return empty;
  }

  const userId = Number(doc.userId);
  if (!userId) {
    throw new Error(
      `${errorPrefix}: не найден автор документа для подбора кассы`,
    );
  }
  const user = await User.findByPk(userId);
  if (!user) {
    throw new Error(
      `${errorPrefix}: не найден автор документа для подбора кассы`,
    );
  }

  const storages = (
    await referencesService.findStoragesByIds(allowedIdsOf(user))
  ).filter(
    (storage) => !storage.isFolder && storage.refValues?.markToDeleted !== true,
  ) as StorageRow[];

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

  let plasticStorageId: number | null = null;
  if (needPlastic) {
    const cards = storages.filter(isPlastic);
    if (cards.length === 0) {
      throw new Error(
        `${errorPrefix}: в списке складов пользователя нет пластиковой карты`,
      );
    }
    const requested = Number(doc.docValues?.plasticStorageId) || 0;
    if (cards.length === 1) {
      const onlyId = Number(cards[0].id);
      if (requested && requested !== onlyId) {
        throw new Error(
          `${errorPrefix}: выбранная пластиковая карта не входит в список складов пользователя`,
        );
      }
      plasticStorageId = onlyId;
    } else if (!requested) {
      throw new Error(`${errorPrefix}: выберите пластиковую карту`);
    } else if (!cards.some((card) => Number(card.id) === requested)) {
      throw new Error(
        `${errorPrefix}: выбранная пластиковая карта не входит в список складов пользователя`,
      );
    } else {
      plasticStorageId = requested;
    }

    if (doc.docValues && plasticStorageId) {
      doc.docValues.plasticStorageId = plasticStorageId;
    }
  }

  return { cashStorageId, plasticStorageId, foreignStorageId };
};
