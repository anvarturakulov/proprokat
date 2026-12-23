/** Движение по S40 клиента: amount > 0 — начислено клиенту, < 0 — оплачено или списано. */
export type S40Movement = {
  docId: number;
  date: number;
  documentType: string;
  amount: number;
};

export type UnpaidDocument = {
  docId: number;
  date: number;
  documentType: string;
  charged: number;
  paid: number;
  remaining: number;
};

export type PaymentAllocation = {
  /** Долг (> 0) или аванс (< 0) клиента. */
  balance: number;
  advance: number;
  /** От старых к новым. Сумма remaining равна долгу. */
  unpaid: UnpaidDocument[];
};

const toCents = (value: number) => Math.round((Number(value) || 0) * 100);
const fromCents = (cents: number) => cents / 100;

/**
 * Начисления и оплаты одного документа сначала зачитываются между собой,
 * остальные оплаты гасят самые старые начисления.
 */
export function allocatePayments(movements: S40Movement[]): PaymentAllocation {
  const byDoc = new Map<
    number,
    {
      docId: number;
      date: number;
      documentType: string;
      charged: number;
      paid: number;
    }
  >();

  for (const movement of movements) {
    const cents = toCents(movement.amount);
    if (cents === 0) continue;

    let doc = byDoc.get(movement.docId);
    if (!doc) {
      doc = {
        docId: movement.docId,
        date: movement.date,
        documentType: movement.documentType,
        charged: 0,
        paid: 0,
      };
      byDoc.set(movement.docId, doc);
    }
    if (cents > 0) doc.charged += cents;
    else doc.paid -= cents;
  }

  const docs = Array.from(byDoc.values()).sort(
    (a, b) => a.date - b.date || a.docId - b.docId,
  );

  let balance = 0;
  let pool = 0;
  for (const doc of docs) {
    balance += doc.charged - doc.paid;
    pool += Math.max(0, doc.paid - doc.charged);
  }

  const unpaid: UnpaidDocument[] = [];
  for (const doc of docs) {
    let remaining = Math.max(0, doc.charged - doc.paid);
    const covered = Math.min(remaining, pool);
    remaining -= covered;
    pool -= covered;
    if (remaining <= 0) continue;

    unpaid.push({
      docId: doc.docId,
      date: doc.date,
      documentType: doc.documentType,
      charged: fromCents(doc.charged),
      paid: fromCents(doc.charged - remaining),
      remaining: fromCents(remaining),
    });
  }

  return {
    balance: fromCents(balance),
    advance: fromCents(Math.max(0, -balance)),
    unpaid,
  };
}
