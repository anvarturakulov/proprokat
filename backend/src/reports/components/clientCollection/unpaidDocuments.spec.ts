import { allocatePayments, S40Movement } from "./unpaidDocuments";

const move = (
  docId: number,
  amount: number,
  date: number = docId,
): S40Movement => ({
  docId,
  date,
  documentType: "ReceiveToolsFromClient",
  amount,
});

const remainingByDoc = (movements: S40Movement[]) =>
  allocatePayments(movements).unpaid.map((doc) => [doc.docId, doc.remaining]);

describe("allocatePayments", () => {
  it("closes the oldest charge first on partial payment", () => {
    const result = allocatePayments([
      move(1, 100),
      move(2, 200),
      move(3, -150),
    ]);

    expect(result.balance).toBe(150);
    expect(result.advance).toBe(0);
    expect(result.unpaid).toEqual([
      {
        docId: 2,
        date: 2,
        documentType: "ReceiveToolsFromClient",
        charged: 200,
        paid: 50,
        remaining: 150,
      },
    ]);
  });

  it("reports an advance when payments exceed charges", () => {
    const result = allocatePayments([move(1, -500), move(2, 200)]);

    expect(result.balance).toBe(-300);
    expect(result.advance).toBe(300);
    expect(result.unpaid).toEqual([]);
  });

  it("nets charges and payments inside one document", () => {
    const result = allocatePayments([
      move(1, 100),
      move(2, 300),
      move(2, -200),
    ]);

    expect(result.balance).toBe(200);
    expect(result.unpaid.map((d) => [d.docId, d.paid, d.remaining])).toEqual([
      [1, 0, 100],
      [2, 200, 100],
    ]);
  });

  it("uses the surplus of one document for older charges", () => {
    expect(
      remainingByDoc([
        move(1, 100),
        move(2, 50),
        move(2, -120),
        move(3, 40),
      ]),
    ).toEqual([
      [1, 30],
      [3, 40],
    ]);
  });

  it("treats a negative debit (discount) as a payment", () => {
    // ComeCashFromClients: оплата Кт40 и скидка Дт40 с отрицательной суммой
    const result = allocatePayments([
      move(1, 1000),
      move(2, -900),
      move(2, -100),
    ]);

    expect(result.balance).toBe(0);
    expect(result.unpaid).toEqual([]);
  });

  it("orders by date and keeps the sum of remainders equal to the debt", () => {
    const result = allocatePayments([
      move(7, 0.1, 30),
      move(8, 0.2, 10),
      move(9, 333.33, 20),
      move(10, -0.3, 40),
    ]);

    expect(result.unpaid.map((d) => d.docId)).toEqual([9, 7]);
    const sum = result.unpaid.reduce((total, d) => total + d.remaining, 0);
    expect(Math.round(sum * 100) / 100).toBe(result.balance);
    expect(result.balance).toBe(333.33);
  });
});
