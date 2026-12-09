import { diffSnapshots, snapshotDocument } from "./changeLog.diff";

describe("changeLog.diff", () => {
  it("writes only changed header, values and table rows", () => {
    const before = snapshotDocument({
      date: 1000,
      documentType: "ComeMaterial",
      docStatus: "OPEN",
      enterpriseId: 1,
      docValues: { senderId: 5, receiverId: 6, comment: "a", count: 1 },
      docTableItems: [
        { id: 10, analiticId: 3, count: 2, price: 100, total: 200 },
        { id: 11, analiticId: 4, count: 1, price: 50, total: 50 },
      ],
    });
    const after = snapshotDocument({
      date: 1000,
      documentType: "ComeMaterial",
      docStatus: "OPEN",
      enterpriseId: 1,
      docValues: { senderId: 5, receiverId: 8, comment: "b", count: 1 },
      docTableItems: [
        { id: 10, analiticId: 3, count: 4, price: 100, total: 400 },
        { id: 12, analiticId: 9, count: 1, price: 10, total: 10 },
      ],
    });

    const changes = diffSnapshots(before, after);
    const paths = changes.map((item) => item.path);

    expect(paths).toContain("docValues.receiverId");
    expect(paths).toContain("docValues.comment");
    expect(paths).toContain("lines.10.count");
    expect(paths).toContain("lines.10.total");
    expect(paths).toContain("lines.11._removed");
    expect(paths).toContain("lines.12._added");
    expect(paths).not.toContain("date");
    expect(paths).not.toContain("docValues.senderId");
  });

  it("compares recreated table rows by order", () => {
    const before = snapshotDocument({
      date: 1,
      documentType: "ComeMaterial",
      docStatus: "OPEN",
      docValues: {},
      docTableItems: [
        { id: 1, analiticId: 3, count: 2, price: 10 },
        { id: 2, analiticId: 4, count: 1, price: 5 },
      ],
    });
    const after = snapshotDocument({
      date: 1,
      documentType: "ComeMaterial",
      docStatus: "OPEN",
      docValues: {},
      docTableItems: [
        { id: 9, analiticId: 3, count: 4, price: 10 },
        { id: 10, analiticId: 4, count: 1, price: 5 },
      ],
    });

    expect(diffSnapshots(before, after).map((item) => item.path)).toEqual([
      "lines.1.count",
    ]);
  });

  it("treats empty and zero as the same", () => {
    const changes = diffSnapshots(
      { comment: null, count: 0 },
      { comment: "", count: null },
    );
    expect(changes).toEqual([]);
  });
});
