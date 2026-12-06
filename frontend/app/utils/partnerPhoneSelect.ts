type PartnerPhoneFields = {
  phoneGlobal?: string | null;
  phone?: string | null;
  phone2?: string | null;
  contactName1?: string | null;
  contactName2?: string | null;
};

function phoneWithContact(phone: string | null | undefined, contact: string | null | undefined): string {
  const number = (phone || '').trim();
  if (!number) return '';
  const name = (contact || '').trim();
  return name ? `${number} (${name})` : number;
}

/** Все телефоны партнёра: phoneGlobal, затем phone (contactName1) и phone2 (contactName2). */
export function formatPartnerPhonesWithContacts(
  refValues: PartnerPhoneFields | undefined | null,
): string {
  return [
    phoneWithContact(refValues?.phoneGlobal, ''),
    phoneWithContact(refValues?.phone, refValues?.contactName1),
    phoneWithContact(refValues?.phone2, refValues?.contactName2),
  ]
    .filter(Boolean)
    .join('; ');
}

/** Подпись партнёра в селекте: имя и phoneGlobal, иначе имя и phone, phone2. */
export function formatPartnerPhoneSelectLabel(
  name: string | undefined | null,
  refValues: PartnerPhoneFields | undefined | null,
): string {
  const title = name || '';
  const phoneGlobal = (refValues?.phoneGlobal || '').trim();
  if (phoneGlobal) return `${title} — ${phoneGlobal}`;
  const phones = [refValues?.phone, refValues?.phone2]
    .map((value) => (value || '').trim())
    .filter(Boolean);
  if (phones.length === 0) return title;
  return `${title} — ${phones.join(', ')}`;
}

export function partnerPhoneQueryMatches(
  refValues: PartnerPhoneFields | undefined | null,
  query: string,
): boolean {
  const digits = (query || '').replace(/\D/g, '');
  if (!digits) return false;
  return [refValues?.phone, refValues?.phone2, refValues?.phoneGlobal].some((value) =>
    (value || '').replace(/\D/g, '').includes(digits),
  );
}
