import * as fs from "fs";
import * as path from "path";
import PDFDocument = require("pdfkit");
import { APP_TIMEZONE } from "src/common/timezone";
import { DailyBriefValues } from "src/reports/components/information/dailyBrief/dailyBrief";

const DOC_LABELS: Record<string, string> = {
  OrderToolsToClient: "Буюртма",
  TransferToolsToClient: "Узатиш",
  ReceiveToolsFromClient: "Олиш",
  TransferSubleaseToolsToClient: "Субаренда топшириш",
  ReceiveSubleaseToolsFromClient: "Субаренда қайтариш",
  ComeTools: "Ускуна кирими",
  MoveTools: "Ускуна силжиши",
  LeaveTools: "Ускуна чикими",
  SaleTools: "Ускуна сотуви",
  SaleProd: "Махсулот сотуви",
  SaleMaterial: "Хом ашё сотуви",
  ComeProduct: "Махсулот кирими",
  LeaveProd: "Махсулот чикими",
  ComeMaterial: "Хом ашё кирими",
  MoveMaterial: "Хом ашё силжиши",
  LeaveMaterial: "Хом ашё чикими",
  LeaveOnlyOneMaterial: "Хом ашё чикими (1 та материал)",
  ComeTovar: "Товар кирими",
  LeaveTovar: "Товар чикими",
  SaleTovar: "Товар сотуви",
  ReturnTovarFromClient: "Товарнинг қайтиши",
  ComeOS: "Асосий восита кирими",
  MoveOS: "Асосий восита силжиши",
  LeaveOS: "Асосий восита чикими",
  SaleOS: "Асосий восита сотуви",
  AmortizasiyaOS: "Амортизация ОС",
  ComeHalfstuff: "Я.Т.М кирими",
  LeaveHalfstuff: "Я.Т.М чикими",
  MoveHalfstuff: "Я.Т.М силжиши",
  ComeCashFromClients: "Пул кирими",
  MoveCash: "Пул силжиши",
  LeaveCash: "Пул харажати",
  Advance: "Аванс",
  ZpCalculate: "Иш хаки хисоби",
  WorkAttendance: "Кунлик давомат",
  ServicesFromPartners: "Олинган хизматлар",
  ServicesToClients: "Кўрсатилган хизматлар",
  ConcreteWork: "Бетон ишлари",
  TakeProfit: "Фойда таксимоти",
  FurnitureOrderSale: "Мебел сотуви",
};

const CASH_KIND_LABELS: Record<string, string> = {
  CASH: "Касса",
  PLASTIK: "Пластик",
  BANK: "Ҳисоб рақам",
  OTHER: "Бошқа",
};

const SCHET_LABELS: Record<string, string> = {
  S10: "Хом ашё",
  S28: "Махсулот",
  S21: "Ярим тайёр",
  S29: "Товар",
  S11: "Ускуналар",
};

const RENT_BASIS_LABELS: Record<string, string> = {
  day: "кун",
  hour: "соат",
  legacy: "соат",
};

const ORDER_STATUS: Record<string, string> = {
  ready: "Омборда етарли",
  missingStock: "Омборда етарли эмас",
  transferDraft: "Узатиш қораламаси",
};

const DOC_STATUS: Record<string, string> = {
  PENDING: "Кутилмоқда",
  OPEN: "Қоралама",
};

type Cell = { text: string; width: number; align?: "left" | "right" | "center" };

const fontFile = (): string => {
  const candidates = [
    path.join(__dirname, "..", "assets", "fonts", "DejaVuSans.ttf"),
    path.join(process.cwd(), "src", "assets", "fonts", "DejaVuSans.ttf"),
    path.join(process.cwd(), "dist", "assets", "fonts", "DejaVuSans.ttf"),
  ];
  const found = candidates.find((item) => fs.existsSync(item));
  if (!found) {
    throw new Error("DejaVuSans.ttf not found");
  }
  return found;
};

const money = (value: number): string => {
  const rounded = Math.round((Number(value) || 0) * 10) / 10;
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
};

const formatDate = (value: number): string => {
  if (!value) return "—";
  const date = new Date(Number(value));
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("ru-RU", { timeZone: APP_TIMEZONE });
};

const contentWidth = (doc: PDFDocument): number =>
  doc.page.width - doc.page.margins.left - doc.page.margins.right;

const ensureSpace = (doc: PDFDocument, height: number) => {
  const bottom = doc.page.height - doc.page.margins.bottom;
  if (doc.y + height > bottom) doc.addPage();
};

const sectionTitle = (doc: PDFDocument, title: string) => {
  ensureSpace(doc, 28);
  doc.moveDown(0.7);
  doc.fontSize(12).text(title, { lineGap: 2 });
  doc.moveDown(0.2);
  doc.fontSize(9);
};

const note = (doc: PDFDocument, text: string) => {
  doc.fontSize(8).fillColor("#444444").text(text);
  doc.fillColor("#000000").fontSize(9);
};

const emptyLine = (doc: PDFDocument) => {
  doc.fontSize(9).text("Маълумот топилмади");
};

const drawRow = (doc: PDFDocument, cells: Cell[], header = false) => {
  ensureSpace(doc, 16);
  const y = doc.y;
  const rowHeight = 15;
  let x = doc.page.margins.left;
  if (header) {
    doc.save();
    doc.rect(x, y - 2, contentWidth(doc), rowHeight).fill("#f2f2f2");
    doc.restore();
    doc.fillColor("#000000");
  }
  for (const cell of cells) {
    doc.fontSize(8).text(cell.text, x + 2, y, {
      width: cell.width - 4,
      align: cell.align || "left",
      lineBreak: false,
      ellipsis: true,
    });
    x += cell.width;
  }
  doc.y = y + rowHeight;
};

export const renderDailyBriefPdf = (
  values: DailyBriefValues,
  enterpriseName: string,
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 36 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk as Buffer));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.registerFont("DejaVu", fontFile());
    doc.font("DejaVu");

    const width = contentWidth(doc);
    doc.fontSize(16).text("Кунлик хисобот");
    doc.moveDown(0.2);
    doc.fontSize(11).text(enterpriseName || "—");
    doc.fontSize(9).text(
      `Қолдиқлар — давр охирига, пул ҳаракати — танланган давр · ${formatDate(values.asOf)}`,
    );

    const cards: Array<[string, string]> = [
      ["Касса", money(values.header.cash)],
      ["Банк", money(values.header.bank)],
      ["Дебиторлар", money(values.header.debtors)],
      ["Кредиторлар", money(values.header.creditors)],
      ["Ижара қўлда", money(values.header.rentOnHand)],
      ["Ундириш", money(values.header.toDemand)],
      [
        "Ускуна омборда",
        `${money(values.header.toolsWarehouseQty)} / ${money(values.header.toolsWarehouseSum)}`,
      ],
      ["Ускуна мижозда", money(values.header.toolsAtClientQty)],
      ["Буюртмалар", String(values.header.ordersCount || 0)],
      ["Ҳужжатлар", String(values.header.openDocsCount || 0)],
    ];
    doc.moveDown(0.4);
    cards.forEach(([label, value]) => {
      doc.fontSize(9).text(`${label}: ${value}`);
    });

    sectionTitle(doc, "Пул ҳаракати");
    const moneyLines = moneyRows(values);
    const labelWidth = width * 0.72;
    const amountWidth = width - labelWidth;
    moneyLines.forEach((line) => {
      drawRow(doc, [
        { text: line.label, width: labelWidth },
        { text: money(line.value), width: amountWidth, align: "right" },
      ]);
    });

    sectionTitle(doc, "Кунлик прокат");
    const ops = values.rentalOps;
    [
      ["Берилди, дона", money(ops?.issuedQty || 0)],
      ["Берилди, ҳужжат", String(ops?.issuedDocs || 0)],
      ["Қайтарилди, дона", money(ops?.returnedQty || 0)],
      ["Қайтарилди, ҳужжат", String(ops?.returnedDocs || 0)],
      ["Ўтказилган ижара", money(ops?.rentalIncome || 0)],
      ["Сотув", money(ops?.salesIncome || 0)],
    ].forEach(([label, value]) => {
      drawRow(doc, [
        { text: label, width: labelWidth },
        { text: value, width: amountWidth, align: "right" },
      ]);
    });

    sectionTitle(doc, "Пул қолдиқлари");
    if (!values.cashDesks?.length) {
      emptyLine(doc);
    } else {
      const columns: Cell[] = [
        { text: "Номи", width: width * 0.46 },
        { text: "Тури", width: width * 0.24 },
        { text: "Сумма", width: width * 0.3, align: "right" },
      ];
      drawRow(doc, columns, true);
      let total = 0;
      for (const row of values.cashDesks) {
        total += Number(row.amount) || 0;
        drawRow(doc, [
          { text: row.name || "—", width: columns[0].width },
          {
            text: CASH_KIND_LABELS[row.kind] || row.kind,
            width: columns[1].width,
          },
          { text: money(row.amount), width: columns[2].width, align: "right" },
        ]);
      }
      drawRow(doc, [
        { text: "Жами", width: columns[0].width + columns[1].width },
        { text: money(total), width: columns[2].width, align: "right" },
      ]);
    }

    partySection(doc, "Дебиторлар", values.clients || [], true, width);
    partySection(doc, "Кредиторлар", values.suppliers || [], false, width);

    sectionTitle(doc, "Ходимлар");
    note(doc, "Биз қарз — ойлик, у қарз — ҳисобдор пул");
    if (!values.workers?.length) {
      emptyLine(doc);
    } else {
      const columns: Cell[] = [
        { text: "Номи", width: width * 0.5 },
        { text: "Биз қарз", width: width * 0.25, align: "right" },
        { text: "У қарз", width: width * 0.25, align: "right" },
      ];
      drawRow(doc, columns, true);
      let salary = 0;
      let accountable = 0;
      for (const row of values.workers) {
        salary += Number(row.salaryOwed) || 0;
        accountable += Number(row.accountable) || 0;
        drawRow(doc, [
          { text: row.name || "—", width: columns[0].width },
          { text: money(row.salaryOwed), width: columns[1].width, align: "right" },
          { text: money(row.accountable), width: columns[2].width, align: "right" },
        ]);
      }
      drawRow(doc, [
        { text: "Жами", width: columns[0].width },
        { text: money(salary), width: columns[1].width, align: "right" },
        { text: money(accountable), width: columns[2].width, align: "right" },
      ]);
    }

    sectionTitle(doc, "Омбор");
    if (values.warehouseName) note(doc, values.warehouseName);
    if (!values.warehouseGroups?.length) {
      emptyLine(doc);
    } else {
      for (const group of values.warehouseGroups) {
        ensureSpace(doc, 32);
        doc
          .fontSize(10)
          .text(
            `${SCHET_LABELS[group.schet] || group.schet} · ${money(group.qty)} · ${money(group.sum)}`,
          );
        doc.fontSize(8);
        const columns: Cell[] = [
          { text: "Номи", width: width * 0.5 },
          { text: "Сони", width: width * 0.2, align: "right" },
          { text: "Сумма", width: width * 0.3, align: "right" },
        ];
        drawRow(doc, columns, true);
        for (const row of group.rows || []) {
          drawRow(doc, [
            { text: row.name || "—", width: columns[0].width },
            { text: money(row.qty), width: columns[1].width, align: "right" },
            { text: money(row.sum), width: columns[2].width, align: "right" },
          ]);
        }
      }
    }

    sectionTitle(doc, "Ускуналар мижозда");
    note(doc, "Очиқ узатишлар. Ижара — агар ҳозир қайтарилса");
    if (!values.toolsAtClient?.length) {
      emptyLine(doc);
    } else {
      const columns: Cell[] = [
        { text: "Мижоз", width: width * 0.22 },
        { text: "Ускуна", width: width * 0.24 },
        { text: "Сони", width: width * 0.1, align: "right" },
        { text: "Муддат", width: width * 0.14, align: "right" },
        { text: "Тариф", width: width * 0.14, align: "right" },
        { text: "Ижара", width: width * 0.16, align: "right" },
      ];
      drawRow(doc, columns, true);
      let qtyTotal = 0;
      let rentTotal = 0;
      for (const row of values.toolsAtClient) {
        qtyTotal += Number(row.openQty) || 0;
        rentTotal += Number(row.rentSum) || 0;
        const basis = RENT_BASIS_LABELS[row.rentBasis] || "";
        drawRow(doc, [
          { text: row.clientName || "—", width: columns[0].width },
          {
            text: row.isSublease
              ? `${row.toolName || "—"} · суб`
              : row.toolName || "—",
            width: columns[1].width,
          },
          { text: money(row.openQty), width: columns[2].width, align: "right" },
          {
            text: `${money(row.billedUnits || row.daysOut || 0)} ${basis}`.trim(),
            width: columns[3].width,
            align: "right",
          },
          { text: money(row.tariff), width: columns[4].width, align: "right" },
          { text: money(row.rentSum), width: columns[5].width, align: "right" },
        ]);
      }
      drawRow(doc, [
        { text: "Жами", width: columns[0].width + columns[1].width },
        { text: money(qtyTotal), width: columns[2].width, align: "right" },
        { text: "", width: columns[3].width },
        { text: "", width: columns[4].width },
        { text: money(rentTotal), width: columns[5].width, align: "right" },
      ]);
    }

    sectionTitle(doc, "Бажарилмаган буюртмалар");
    if (!values.orders?.length) {
      emptyLine(doc);
    } else {
      const columns: Cell[] = [
        { text: "№", width: width * 0.1 },
        { text: "Мижоз", width: width * 0.28 },
        { text: "Кун", width: width * 0.1, align: "right" },
        { text: "Ҳолат", width: width * 0.28 },
        { text: "Сони", width: width * 0.1, align: "right" },
        { text: "Омбор", width: width * 0.14 },
      ];
      drawRow(doc, columns, true);
      for (const row of values.orders) {
        drawRow(doc, [
          { text: String(row.id), width: columns[0].width },
          { text: row.clientName || "—", width: columns[1].width },
          { text: String(row.daysWaiting || 0), width: columns[2].width, align: "right" },
          { text: ORDER_STATUS[row.status] || row.status || "—", width: columns[3].width },
          { text: money(row.qtyTotal), width: columns[4].width, align: "right" },
          { text: row.warehouseName || "—", width: columns[5].width },
        ]);
      }
    }

    sectionTitle(doc, "Ёпилмаган ҳужжатлар");
    note(doc, "Кутилмоқда — ҳаммаси, қоралама — фақат ускуна узатиш ва олиш");
    if (!values.openDocs?.rows?.length) {
      emptyLine(doc);
    } else {
      const columns: Cell[] = [
        { text: "№", width: width * 0.12 },
        { text: "Сана", width: width * 0.16 },
        { text: "Тури", width: width * 0.28 },
        { text: "Ҳолат", width: width * 0.18 },
        { text: "Хамкор", width: width * 0.26 },
      ];
      drawRow(doc, columns, true);
      for (const row of values.openDocs.rows) {
        drawRow(doc, [
          { text: String(row.id), width: columns[0].width },
          { text: formatDate(row.date), width: columns[1].width },
          {
            text: DOC_LABELS[row.documentType] || row.documentType || "—",
            width: columns[2].width,
          },
          { text: DOC_STATUS[row.status] || row.status || "—", width: columns[3].width },
          { text: row.partyName || "—", width: columns[4].width },
        ]);
      }
      if (values.openDocs.hidden > 0) {
        doc.moveDown(0.2);
        doc.fontSize(8).text(`Яна ${values.openDocs.hidden} та`);
      }
    }

    doc.end();
  });

const moneyRows = (
  values: DailyBriefValues,
): Array<{ label: string; value: number }> => {
  const moneyBlock = values.money;
  const income =
    (moneyBlock?.incomeFromClients || 0) + (moneyBlock?.incomeFromDepartments || 0);
  const out =
    (moneyBlock?.outForZP || 0) +
    (moneyBlock?.outForCharges || 0) +
    (moneyBlock?.outForSuppliers || 0) +
    (moneyBlock?.outForDepartments || 0) +
    (moneyBlock?.outForFounders || 0);
  const lines = [
    { label: "Давр бошига колдик пуллар", value: moneyBlock?.startBalance || 0, keep: true },
    { label: "Корхонага кирган пул (мижозлардан)", value: moneyBlock?.incomeFromClients || 0 },
    {
      label: "Корхонага кирган пул (ички корхоналардан)",
      value: moneyBlock?.incomeFromDepartments || 0,
    },
    { label: "Жами кирим", value: income },
    { label: "Ходимларга ойлик берилди", value: moneyBlock?.outForZP || 0 },
    { label: "Корхона учун харажат килинди", value: moneyBlock?.outForCharges || 0 },
    { label: "Таъминотчиларга берилди", value: moneyBlock?.outForSuppliers || 0 },
    { label: "Ички корхоналарга берилди", value: moneyBlock?.outForDepartments || 0 },
    { label: "Таъсисчига берилди", value: moneyBlock?.outForFounders || 0 },
    { label: "Жами чиқим", value: out },
    { label: "Давр охирига колдик пул", value: moneyBlock?.endBalance || 0, keep: true },
    {
      label: "Ҳисоб: боши + кирим − чиқим",
      value: moneyBlock?.expectedEndBalance || 0,
      keep: true,
    },
    { label: "Фарқ", value: moneyBlock?.checkDiff || 0, keep: true },
  ];
  return lines
    .filter((line) => line.keep || money(line.value) !== "0")
    .map(({ label, value }) => ({ label, value }));
};

const partySection = (
  doc: PDFDocument,
  title: string,
  rows: DailyBriefValues["clients"],
  showRental: boolean,
  width: number,
) => {
  sectionTitle(doc, title);
  if (!rows.length) {
    emptyLine(doc);
    return;
  }
  const showPartnerCost =
    !showRental && rows.some((row) => Number(row.rentOnHand) > 0);
  const nameWidth = showRental ? width * 0.28 : showPartnerCost ? width * 0.34 : width * 0.4;
  const amountWidth = showRental
    ? width * 0.18
    : showPartnerCost
      ? width * 0.22
      : width * 0.3;
  const columns: Cell[] = [
    { text: "Номи", width: nameWidth },
    { text: "Дебет", width: amountWidth, align: "right" },
    { text: "Кредит", width: amountWidth, align: "right" },
  ];
  if (showRental) {
    columns.push({ text: "Ижара", width: amountWidth, align: "right" });
    columns.push({ text: "Ундириш", width: amountWidth, align: "right" });
  } else if (showPartnerCost) {
    columns.push({ text: "Ҳамкор улуши", width: amountWidth, align: "right" });
  }
  drawRow(doc, columns, true);
  let debit = 0;
  let credit = 0;
  let rentOnHand = 0;
  let toDemand = 0;
  for (const row of rows) {
    debit += Number(row.debit) || 0;
    credit += Number(row.credit) || 0;
    rentOnHand += Number(row.rentOnHand) || 0;
    toDemand += Number(row.toDemand) || 0;
    const cells: Cell[] = [
      { text: row.name || "—", width: columns[0].width },
      { text: money(row.debit), width: columns[1].width, align: "right" },
      { text: money(row.credit), width: columns[2].width, align: "right" },
    ];
    if (showRental) {
      cells.push({
        text: money(row.rentOnHand),
        width: columns[3].width,
        align: "right",
      });
      cells.push({
        text: money(row.toDemand),
        width: columns[4].width,
        align: "right",
      });
    } else if (showPartnerCost) {
      cells.push({
        text: Number(row.rentOnHand) > 0 ? money(row.rentOnHand) : "",
        width: columns[3].width,
        align: "right",
      });
    }
    drawRow(doc, cells);
  }
  const footer: Cell[] = [
    { text: "Жами", width: columns[0].width },
    { text: money(debit), width: columns[1].width, align: "right" },
    { text: money(credit), width: columns[2].width, align: "right" },
  ];
  if (showRental) {
    footer.push({ text: money(rentOnHand), width: columns[3].width, align: "right" });
    footer.push({ text: money(toDemand), width: columns[4].width, align: "right" });
  } else if (showPartnerCost) {
    footer.push({
      text: money(rentOnHand),
      width: columns[3].width,
      align: "right",
    });
  }
  drawRow(doc, footer);
};
