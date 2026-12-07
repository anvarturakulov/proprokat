import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { getZonedParts, zonedDateTimeToMs } from "src/common/appTime";
import { APP_TIMEZONE } from "src/common/timezone";
import { EnterprisesService } from "src/enterprises/enterprises.service";
import { UserRoles } from "src/interfaces/user.interface";
import { QuerySimple } from "src/interfaces/report.interface";
import { DailyBriefValues } from "src/reports/components/information/dailyBrief/dailyBrief";
import { ReportsService } from "src/reports/reports.service";
import { TelegramBotId } from "src/telegram/telegram-bot-id";
import { TelegramBotService } from "src/telegram/telegram-bot.service";
import { User } from "src/users/users.model";
import { renderDailyBriefPdf } from "./daily-brief.pdf";

export type DailyBriefSendResult = {
  enterpriseId: number;
  enterpriseName: string;
  sent: number;
  failed: number;
  skipped: string | null;
};

@Injectable()
export class DailyReportService {
  private readonly logger = new Logger(DailyReportService.name);
  private readonly sentDays = new Set<string>();

  constructor(
    private readonly reportsService: ReportsService,
    private readonly enterprisesService: EnterprisesService,
    private readonly telegramBotService: TelegramBotService,
    @InjectModel(User) private readonly userRepository: typeof User,
  ) {}

  @Cron("0 23 * * *", { timeZone: APP_TIMEZONE })
  async handleNightlyBrief() {
    const dayKey = this.dayKey(Date.now());
    if (this.sentDays.has(dayKey)) {
      this.logger.log(`Daily brief already sent for ${dayKey}`);
      return;
    }
    this.sentDays.add(dayKey);
    this.logger.log(`Starting nightly brief for ${dayKey}`);
    try {
      const results = await this.sendAll();
      const sent = results.reduce((sum, item) => sum + item.sent, 0);
      this.logger.log(
        `Nightly brief finished: enterprises=${results.length}, messages=${sent}`,
      );
    } catch (error: any) {
      this.sentDays.delete(dayKey);
      this.logger.error(`Nightly brief failed: ${error?.message || error}`);
    }
  }

  async sendAll(): Promise<DailyBriefSendResult[]> {
    const enterprises = await this.enterprisesService.findAll();
    const active = enterprises.filter(
      (item) => item.isActive !== false && !item.markToDeleted,
    );
    const results: DailyBriefSendResult[] = [];
    for (const enterprise of active) {
      try {
        results.push(await this.sendForEnterprise(Number(enterprise.id)));
      } catch (error: any) {
        this.logger.error(
          `Daily brief failed for enterprise ${enterprise.id}: ${error?.message || error}`,
        );
        results.push({
          enterpriseId: Number(enterprise.id),
          enterpriseName: enterprise.name,
          sent: 0,
          failed: 0,
          skipped: error?.message || "error",
        });
      }
    }
    return results;
  }

  async sendForEnterprise(enterpriseId: number): Promise<DailyBriefSendResult> {
    const enterprise = await this.enterprisesService.findById(enterpriseId);
    const heads = await this.userRepository.findAll({
      where: {
        role: UserRoles.HEADCOMPANY,
        enterpriseId,
        banned: { [Op.not]: true },
      },
    });
    const recipients = heads
      .map((user) => ({
        name: user.name,
        telegramId: String(user.telegramId || "").trim(),
      }))
      .filter((user) => user.telegramId);

    if (!recipients.length) {
      this.logger.warn(
        `No HEADCOMPANY telegramId for enterprise ${enterpriseId}`,
      );
      return {
        enterpriseId,
        enterpriseName: enterprise.name,
        sent: 0,
        failed: 0,
        skipped: "no-telegram",
      };
    }

    const now = Date.now();
    const parts = getZonedParts(now);
    const startDate = parts
      ? zonedDateTimeToMs(parts.year, parts.month, parts.day, 0, 0, 0, 0)
      : now;
    const values = await this.loadBrief(enterpriseId, startDate, now);
    const pdf = await renderDailyBriefPdf(values, enterprise.name);
    const fileName = this.fileName(enterprise.name, now);
    const filePath = path.join(os.tmpdir(), fileName);

    let sent = 0;
    let failed = 0;
    try {
      fs.writeFileSync(filePath, pdf);
      const caption = `Кунлик хисобот — ${enterprise.name} — ${this.displayDate(now)}`;
      for (const recipient of recipients) {
        try {
          await this.telegramBotService.sendDocument(
            recipient.telegramId,
            filePath,
            { caption },
            TelegramBotId.DASHBOARD_AUTH,
          );
          sent += 1;
        } catch (error: any) {
          failed += 1;
          this.logger.error(
            `Telegram send failed for ${recipient.telegramId}: ${error?.message || error}`,
          );
        }
      }
    } finally {
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (error: any) {
          this.logger.warn(`Temp pdf delete failed: ${error?.message}`);
        }
      }
    }

    return {
      enterpriseId,
      enterpriseName: enterprise.name,
      sent,
      failed,
      skipped: null,
    };
  }

  private async loadBrief(
    enterpriseId: number,
    startDate: number,
    endDate: number,
  ): Promise<DailyBriefValues> {
    const query: QuerySimple = {
      reportType: "DailyBrief",
      typeQuery: null,
      sectionId: null,
      tmzId: null,
      schet: null,
      dk: null,
      workerId: null,
      name: null,
      startDate,
      endDate,
      firstSubcontoId: null,
      secondSubcontoId: null,
      thirdSubcontoId: null,
      debetFirstSubcontoId: null,
      debetSecondSubcontoId: null,
      debetThirdSubcontoId: null,
      kreditFirstSubcontoId: null,
      kreditSecondSubcontoId: null,
      kreditThirdSubcontoId: null,
      partnerType: null,
      reportYear: null,
      enterpriseId,
    };
    const inform = await this.reportsService.getInformation(query);
    const block = Array.isArray(inform)
      ? inform.find((item) => item?.reportType === "DailyBrief")
      : null;
    if (!block?.values) {
      throw new Error("Daily brief is empty");
    }
    return block.values as DailyBriefValues;
  }

  private dayKey(ms: number): string {
    const parts = getZonedParts(ms);
    if (!parts) return String(ms);
    const month = String(parts.month).padStart(2, "0");
    const day = String(parts.day).padStart(2, "0");
    return `${parts.year}-${month}-${day}`;
  }

  private displayDate(ms: number): string {
    const parts = getZonedParts(ms);
    if (!parts) return "";
    const month = String(parts.month).padStart(2, "0");
    const day = String(parts.day).padStart(2, "0");
    return `${day}.${month}.${parts.year}`;
  }

  private fileName(enterpriseName: string, ms: number): string {
    const safeName = (enterpriseName || "enterprise")
      .replace(/[<>:"/\\|?*]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return `Кунлик хисобот — ${safeName} — ${this.displayDate(ms)}.pdf`;
  }
}
