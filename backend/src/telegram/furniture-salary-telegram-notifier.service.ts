import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common";
import { Document } from "src/documents/document.model";
import { DocumentType } from "src/interfaces/document.interface";
import { Schet } from "src/interfaces/report.interface";
import { EntryCreationAttrs } from "src/entries/entry.model";
import { ReferencesService } from "src/references/references.service";
import { TelegramBotId } from "./telegram-bot-id";
import { TelegramBotService } from "./telegram-bot.service";
import {
  escapeTelegramHtml,
  formatDateRu,
  formatMoneyRu,
  formatWorkerSalaryBalanceLine,
} from "./telegram-html.util";
import { WorkerSalaryAccountService } from "./worker-salary-account.service";

type SalaryNotifyAction = "posted" | "cancelled";

function formatCount(value: number): string {
  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 3,
  }).format(value);
}

interface MaterialNotifyLine {
  materialId: number | null;
  count: number;
  amount: number;
}

interface WorkerSalaryEvent {
  workerId: number;
  amount: number;
  kind: "accrual" | "payment" | "material";
  sectionName: string;
  comment: string;
  lines?: MaterialNotifyLine[];
}

@Injectable()
export class FurnitureSalaryTelegramNotifierService {
  private readonly logger = new Logger(
    FurnitureSalaryTelegramNotifierService.name,
  );

  constructor(
    @Inject(forwardRef(() => ReferencesService))
    private readonly referencesService: ReferencesService,
    private readonly telegramBotService: TelegramBotService,
    private readonly workerSalaryAccountService: WorkerSalaryAccountService,
  ) {}

  async notifyAfterDocumentPosted(
    doc: Document,
    entries: EntryCreationAttrs[],
  ): Promise<void> {
    await this.notify(doc, entries, "posted");
  }

  async notifyAfterDocumentCancelled(
    doc: Document,
    entries: EntryCreationAttrs[],
  ): Promise<void> {
    await this.notify(doc, entries, "cancelled");
  }

  private async notify(
    doc: Document,
    entries: EntryCreationAttrs[],
    action: SalaryNotifyAction,
  ): Promise<void> {
    if (!entries?.length) return;
    if (!this.shouldNotifyDocument(doc)) return;

    const events = this.extractWorkerEvents(doc, entries);
    if (!events.length) return;

    for (const event of events) {
      await this.sendWorkerNotification(doc, event, action);
    }
  }

  private shouldNotifyDocument(doc: Document): boolean {
    if (doc.documentType === DocumentType.ZpCalculate) return true;
    if (doc.documentType === DocumentType.ConcreteWork) return true;
    if (
      (doc.documentType === DocumentType.LeaveCash ||
        doc.documentType === DocumentType.SaleMaterial) &&
      (doc.docValues?.isWorker ||
        (doc.documentType === DocumentType.LeaveCash &&
          doc.docValues?.isPayroll))
    ) {
      return true;
    }
    return false;
  }

  private extractWorkerEvents(
    doc: Document,
    entries: EntryCreationAttrs[],
  ): WorkerSalaryEvent[] {
    const events: WorkerSalaryEvent[] = [];

    for (const entry of entries) {
      if (
        doc.documentType === DocumentType.LeaveCash &&
        (doc.docValues?.isWorker || doc.docValues?.isPayroll) &&
        entry.debet === Schet.S67 &&
        entry.debetFirstSubcontoId &&
        Number(entry.total) !== 0
      ) {
        events.push({
          workerId: Number(entry.debetFirstSubcontoId),
          amount: Number(entry.total),
          kind: "payment",
          sectionName: "",
          comment: String(entry.description || "").trim(),
        });
        continue;
      }

      if (
        (doc.documentType === DocumentType.ZpCalculate ||
          doc.documentType === DocumentType.ConcreteWork) &&
        entry.kredit === Schet.S67 &&
        entry.kreditFirstSubcontoId &&
        Number(entry.total) > 0
      ) {
        events.push({
          workerId: Number(entry.kreditFirstSubcontoId),
          amount: Number(entry.total),
          kind: "accrual",
          sectionName: "",
          comment: String(entry.description || "").trim(),
        });
        continue;
      }

      if (
        doc.documentType === DocumentType.SaleMaterial &&
        doc.docValues?.isWorker &&
        entry.debet === Schet.S67 &&
        entry.debetFirstSubcontoId &&
        Number(entry.total) > 0
      ) {
        this.appendMaterialLine(events, entry);
      }
    }

    return events;
  }

  private appendMaterialLine(
    events: WorkerSalaryEvent[],
    entry: EntryCreationAttrs,
  ): void {
    const workerId = Number(entry.debetFirstSubcontoId);
    const amount = Number(entry.total);
    const comment = String(entry.description || "").trim();
    let event = events.find(
      (item) => item.kind === "material" && item.workerId === workerId,
    );
    if (!event) {
      event = {
        workerId,
        amount: 0,
        kind: "material",
        sectionName: "",
        comment,
        lines: [],
      };
      events.push(event);
    }
    event.amount += amount;
    if (!event.comment && comment) event.comment = comment;
    event.lines!.push({
      materialId: entry.kreditSecondSubcontoId
        ? Number(entry.kreditSecondSubcontoId)
        : null,
      count: Number(entry.count || 0),
      amount,
    });
  }

  private async sendWorkerNotification(
    doc: Document,
    event: WorkerSalaryEvent,
    action: SalaryNotifyAction,
  ): Promise<void> {
    try {
      const workerRef = await this.referencesService
        .getReferenceById(event.workerId)
        .catch(() => null);
      const telegramId = workerRef?.refValues?.telegramId?.trim();
      if (!telegramId) {
        this.logger.warn(
          `Skip salary notify: worker ${event.workerId} has no telegramId`,
        );
        return;
      }

      const enterpriseId =
        workerRef?.enterpriseId ??
        doc.enterpriseId ??
        doc.targetEnterpriseId ??
        null;
      if (enterpriseId == null) {
        this.logger.warn(
          `Skip salary notify: enterpriseId unknown for worker ${event.workerId}`,
        );
        return;
      }

      const sectionName = await this.resolveSectionName(doc, event);
      const comment =
        event.comment || String(doc.docValues?.comment || "").trim();
      const balance = await this.workerSalaryAccountService.getS67Balance(
        event.workerId,
        Number(enterpriseId),
      );

      const title =
        action === "cancelled"
          ? "❌ <b>Бекор қилинди</b>"
          : event.kind === "accrual"
            ? "✅ <b>Иш ҳақи хисобланди</b>"
            : event.kind === "material"
              ? "📦 <b>Материал берилди</b>"
              : "💰 <b>Иш хаки туланди</b>";

      const workerLine = `Ходим: <b>${escapeTelegramHtml(workerRef?.name || "—")}</b>`;
      const amountLine = `Сумма: <b>${formatMoneyRu(event.amount)}</b> сум`;
      const commentLine = comment
        ? `Изох: <b>${escapeTelegramHtml(comment)}</b>`
        : null;
      const docLine = `Хужжат: <b>#${doc.id}</b>, сана: <b>${formatDateRu(Number(doc.date))}</b>`;
      const balanceLine = formatWorkerSalaryBalanceLine(balance, "сум");

      const lines =
        event.kind === "material"
          ? [
              title,
              workerLine,
              `Омбор: <b>${escapeTelegramHtml(sectionName || "—")}</b>`,
              ...(await this.formatMaterialLines(event.lines || [])),
              amountLine,
              commentLine,
              docLine,
              balanceLine,
            ]
          : [
              title,
              workerLine,
              amountLine,
              event.kind === "accrual"
                ? `Булим: <b>${escapeTelegramHtml(sectionName || "—")}</b>`
                : `Касса: <b>${escapeTelegramHtml(sectionName || "—")}</b>`,
              commentLine,
              docLine,
              balanceLine,
            ];
      const text = lines.filter(Boolean).join("\n");

      await this.telegramBotService.sendMessage(
        telegramId,
        text,
        { parse_mode: "HTML" },
        TelegramBotId.FURNITURE_SALARY,
      );
    } catch (error: any) {
      this.logger.warn(`Salary notify failed: ${error?.message}`);
    }
  }

  private async formatMaterialLines(
    lines: MaterialNotifyLine[],
  ): Promise<string[]> {
    const formatted: string[] = [];
    for (const line of lines) {
      const name = await this.resolveMaterialName(line.materialId);
      formatted.push(
        `${escapeTelegramHtml(name)} × ${formatCount(line.count)} — <b>${formatMoneyRu(line.amount)}</b> сум`,
      );
    }
    return formatted;
  }

  private async resolveMaterialName(materialId: number | null): Promise<string> {
    if (!materialId) return "—";
    const ref = await this.referencesService
      .getReferenceById(materialId)
      .catch(() => null);
    return ref?.name || `Материал ${materialId}`;
  }

  private async resolveSectionName(
    doc: Document,
    event: WorkerSalaryEvent,
  ): Promise<string> {
    if (event.kind === "accrual") {
      const sectionId =
        doc.documentType === DocumentType.ConcreteWork
          ? doc.docValues?.senderId
          : doc.docValues?.receiverId;
      if (!sectionId) return "";
      const ref = await this.referencesService
        .getReferenceById(sectionId)
        .catch(() => null);
      return ref?.name || "";
    }

    const senderId = doc.docValues?.senderId;
    if (!senderId) return "";
    const ref = await this.referencesService
      .getReferenceById(senderId)
      .catch(() => null);
    return ref?.name || "";
  }
}
