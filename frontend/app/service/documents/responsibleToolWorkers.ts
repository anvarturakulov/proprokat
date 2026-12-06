import { ReferenceModel, TypeReference } from '@/app/interfaces/reference.interface';

export function responsibleWorkerNames(
  references: ReferenceModel[] | undefined,
  flag: 'responsibleForElectricTools' | 'responsibleForConstructionTools',
): string {
  return (references || [])
    .filter(
      (ref) =>
        ref.typeReference === TypeReference.WORKERS &&
        !ref.isFolder &&
        Boolean(ref.refValues?.[flag]),
    )
    .map((ref) => ref.name?.trim())
    .filter((name): name is string => Boolean(name))
    .join(', ');
}
