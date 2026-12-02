import {
  ReferenceModel,
  TypeReference,
  TypeSECTION,
} from '@/app/interfaces/reference.interface';

const allowedIdSet = (
  allowedStorageIds: number[] | null | undefined,
): Set<number> => {
  if (!Array.isArray(allowedStorageIds)) return new Set();
  return new Set(
    allowedStorageIds
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id) && id > 0),
  );
};

export const splitUserPaymentStorages = (
  references: ReferenceModel[] | undefined,
  allowedStorageIds: number[] | null | undefined,
) => {
  const allowed = allowedIdSet(allowedStorageIds);
  const storages = (references || []).filter((item) => {
    const id = Number(item.id);
    return (
      id > 0 &&
      allowed.has(id) &&
      item.typeReference === TypeReference.STORAGES &&
      !item.isFolder &&
      item.refValues?.markToDeleted !== true
    );
  });

  return {
    cash: storages.filter(
      (item) =>
        item.refValues?.typeSection === TypeSECTION.CASH &&
        item.refValues?.isForeign !== true,
    ),
    foreign: storages.filter(
      (item) =>
        item.refValues?.typeSection === TypeSECTION.CASH &&
        item.refValues?.isForeign === true,
    ),
    plastic: storages.filter(
      (item) => item.refValues?.typeSection === TypeSECTION.PLASTIK,
    ),
    bank: storages.filter(
      (item) => item.refValues?.typeSection === TypeSECTION.BANK,
    ),
  };
};

/** Пластик или банк предприятия, без фильтра по доступу пользователя. */
export const enterpriseSectionStorages = (
  references: ReferenceModel[] | undefined,
  enterpriseId: number | null | undefined,
  typeSection: TypeSECTION,
): ReferenceModel[] => {
  const enterprise = Number(enterpriseId);
  if (!Number.isFinite(enterprise) || enterprise <= 0) return [];
  return (references || []).filter((item) => {
    const id = Number(item.id);
    return (
      id > 0 &&
      Number(item.enterpriseId) === enterprise &&
      item.typeReference === TypeReference.STORAGES &&
      !item.isFolder &&
      item.refValues?.markToDeleted !== true &&
      item.refValues?.typeSection === typeSection
    );
  });
};
