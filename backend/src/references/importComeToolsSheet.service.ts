import { HttpException, Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import { Pereodic } from "src/pereodic/pereodic.model";
import {
  FormworkKind,
  ToolCategory,
  TypeReference,
  TypeTMZ,
} from "src/interfaces/reference.interface";
import { UserRoles } from "src/interfaces/user.interface";
import { DocSTATUS } from "src/interfaces/document.interface";
import { RefValues } from "src/refvalues/refValues.model";
import { Document } from "src/documents/document.model";
import { DocTableItems } from "src/docTableItems/docTableItems.model";
import { ClientToolOpenBatch } from "src/clientToolBatches/clientToolOpenBatch.model";
import { SubleaseToolOpenBatch } from "src/subleaseToolBatches/subleaseToolOpenBatch.model";
import { Reference } from "./reference.model";
import { ReferencesService } from "./references.service";
import { ImportComeToolsRowDto } from "./dto/importComeToolsSheet.dto";
import {
  comeToolsPriceWarning,
  comeToolsTariffDateMs,
  displayToolName,
  isSheetHeaderName,
  normalizeToolName,
  parseFormworkPanelMm,
  splitToolName,
} from "./comeToolsSheet.helpers";

export interface ComeToolsImportLine {
  analiticId: number;
  name: string;
  count: number;
  price: number;
  total: number;
}

export interface ComeToolsImportSkip {
  name: string;
  reason: string;
}

export interface ClearComeToolsImportResult {
  deleted: number;
  deletedIds: number[];
  blocked: string[];
}

const IMPORTED_ARTICLE = /^(?:FE|FC)-\d{3}$/i;
const IMPORTED_FOLDER_ARTICLE = /^(?:FE-DIR|FC-DIR)$/i;

export interface ComeToolsImportResult {
  created: number;
  matched: number;
  tariffsWritten: number;
  lines: ComeToolsImportLine[];
  skipped: ComeToolsImportSkip[];
  warnings: string[];
  errors: string[];
}

const FOLDERS: Record<ToolCategory, { name: string; article: string }> = {
  [ToolCategory.ELECTRIC]: { name: "Электро инструмент", article: "FE-DIR" },
  [ToolCategory.CONSTRUCTION]: {
    name: "Строительный инструмент",
    article: "FC-DIR",
  },
};

const ARTICLE_PREFIX: Record<ToolCategory, string> = {
  [ToolCategory.ELECTRIC]: "FE",
  [ToolCategory.CONSTRUCTION]: "FC",
};

interface PreparedRow {
  name: string;
  toolCategory: ToolCategory;
  count: number;
  dailyPrice: number;
  hourlyPrice: number;
  costPrice: number;
}

@Injectable()
export class ImportComeToolsSheetService {
  private readonly logger = new Logger(ImportComeToolsSheetService.name);

  constructor(
    private readonly referencesService: ReferencesService,
    @InjectModel(Reference) private referenceRepository: typeof Reference,
    @InjectModel(RefValues) private refValuesRepository: typeof RefValues,
    @InjectModel(Pereodic) private pereodicRepository: typeof Pereodic,
    @InjectModel(DocTableItems)
    private docTableItemsRepository: typeof DocTableItems,
    @InjectModel(ClientToolOpenBatch)
    private clientToolOpenBatchRepository: typeof ClientToolOpenBatch,
    @InjectModel(SubleaseToolOpenBatch)
    private subleaseToolOpenBatchRepository: typeof SubleaseToolOpenBatch,
  ) {}

  async importSheet(
    rows: ImportComeToolsRowDto[],
    userRole: string | undefined,
    userEnterpriseId: number | null | undefined,
    userSuperKassir: boolean,
  ): Promise<ComeToolsImportResult> {
    const result: ComeToolsImportResult = {
      created: 0,
      matched: 0,
      tariffsWritten: 0,
      lines: [],
      skipped: [],
      warnings: [],
      errors: [],
    };

    const prepared = this.prepareRows(rows, result);
    if (!prepared.length) {
      return result;
    }

    const enterpriseId = this.resolveEnterpriseId(userRole, userEnterpriseId);
    const tariffDate = comeToolsTariffDateMs();
    const existing = await this.referenceRepository.findAll({
      where: {
        typeReference: TypeReference.TMZ,
        enterpriseId,
      },
      include: [RefValues],
    });

    const byName = new Map<string, Reference>();
    const usedArticles = new Set<string>();
    for (const ref of existing) {
      byName.set(normalizeToolName(ref.name), ref);
      if (ref.article) usedArticles.add(ref.article.trim().toUpperCase());
    }

    const shortNameIds = new Map<string, number>();
    const sizeIds = new Map<string, number>();
    const folderIds = new Map<ToolCategory, number>();
    for (const category of [ToolCategory.ELECTRIC, ToolCategory.CONSTRUCTION]) {
      const folder = FOLDERS[category];
      const id = await this.ensureFolder(
        folder.name,
        folder.article,
        category,
        enterpriseId,
        byName,
        usedArticles,
        userRole,
        userEnterpriseId,
        userSuperKassir,
        result,
      );
      if (id) folderIds.set(category, id);
    }

    for (const row of prepared) {
      try {
        const reference = await this.upsertTool(
          row,
          enterpriseId,
          folderIds.get(row.toolCategory),
          byName,
          usedArticles,
          shortNameIds,
          sizeIds,
          userRole,
          userEnterpriseId,
          userSuperKassir,
          result,
        );
        if (!reference) continue;

        await this.upsertTariffs(
          reference.id,
          enterpriseId,
          tariffDate,
          row,
          result,
        );

        if (!(row.count > 0)) {
          result.skipped.push({
            name: row.name,
            reason: "количество 0 — карточка и тариф без строки документа",
          });
          continue;
        }
        if (!(row.costPrice > 0)) {
          result.skipped.push({
            name: row.name,
            reason: "нет себестоимости",
          });
          continue;
        }

        const total = Math.round(row.count * row.costPrice * 100) / 100;
        result.lines.push({
          analiticId: reference.id,
          name: row.name,
          count: row.count,
          price: row.costPrice,
          total,
        });
      } catch (err) {
        result.errors.push(`${row.name}: ${this.errorText(err)}`);
      }
    }

    await this.referencesService.refreshReferenceCache();
    this.logger.log(
      `Импорт ведомости: создано ${result.created}, найдено ${result.matched}, тарифов ${result.tariffsWritten}, строк ${result.lines.length}`,
    );
    return result;
  }

  private prepareRows(
    rows: ImportComeToolsRowDto[],
    result: ComeToolsImportResult,
  ): PreparedRow[] {
    const merged = new Map<string, PreparedRow>();
    for (const raw of rows) {
      const name = displayToolName(raw?.name || "");
      if (!name || isSheetHeaderName(name)) continue;
      const count = Number(raw.count) || 0;
      const dailyPrice = Number(raw.dailyPrice) || 0;
      const hourlyPrice = Number(raw.hourlyPrice) || 0;
      const costPrice = Number(raw.costPrice) || 0;
      if (count <= 0 && dailyPrice <= 0 && hourlyPrice <= 0 && costPrice <= 0) {
        continue;
      }
      const key = `${raw.toolCategory}|${normalizeToolName(name)}`;
      const prev = merged.get(key);
      const next: PreparedRow = prev
        ? {
            name: prev.name,
            toolCategory: prev.toolCategory,
            count: count > 0 ? count : prev.count,
            dailyPrice: dailyPrice > 0 ? dailyPrice : prev.dailyPrice,
            hourlyPrice: hourlyPrice > 0 ? hourlyPrice : prev.hourlyPrice,
            costPrice: costPrice > 0 ? costPrice : prev.costPrice,
          }
        : {
            name,
            toolCategory: raw.toolCategory,
            count,
            dailyPrice,
            hourlyPrice,
            costPrice,
          };
      merged.set(key, next);
    }

    const prepared = [...merged.values()];
    for (const row of prepared) {
      const warning = comeToolsPriceWarning(
        row.name,
        row.dailyPrice,
        row.hourlyPrice,
      );
      if (warning) result.warnings.push(warning);
    }
    return prepared;
  }

  private resolveEnterpriseId(
    userRole: string | undefined,
    userEnterpriseId: number | null | undefined,
  ): number | null {
    if (
      userRole === UserRoles.HEADGLOBAL ||
      userRole === UserRoles.ADMINGLOBAL
    ) {
      return null;
    }
    return userEnterpriseId ?? null;
  }

  private async ensureFolder(
    name: string,
    article: string,
    category: ToolCategory,
    enterpriseId: number | null,
    byName: Map<string, Reference>,
    usedArticles: Set<string>,
    userRole: string | undefined,
    userEnterpriseId: number | null | undefined,
    userSuperKassir: boolean,
    result: ComeToolsImportResult,
  ): Promise<number | undefined> {
    const found = byName.get(normalizeToolName(name));
    if (found?.isFolder && found.id) return found.id;
    if (found && !found.isFolder) {
      result.errors.push(
        `Папка «${name}» не создана: это имя уже занято карточкой`,
      );
      return undefined;
    }

    const folderArticle = this.takeArticle(article, usedArticles);
    try {
      const created = await this.referencesService.createReference(
        {
          name,
          article: folderArticle,
          typeReference: TypeReference.TMZ,
          isFolder: true,
          enterpriseId,
          refValues: {
            typeTMZ: TypeTMZ.TOOLS,
            toolCategory: category,
          },
        },
        userRole,
        userEnterpriseId,
        userSuperKassir,
        { skipCacheRefresh: true, allowByReferencePermission: true },
      );
      byName.set(normalizeToolName(created.name), created);
      return created.id;
    } catch (err) {
      result.errors.push(`Папка «${name}»: ${this.errorText(err)}`);
      return undefined;
    }
  }

  private async upsertTool(
    row: PreparedRow,
    enterpriseId: number | null,
    parentId: number | undefined,
    byName: Map<string, Reference>,
    usedArticles: Set<string>,
    shortNameIds: Map<string, number>,
    sizeIds: Map<string, number>,
    userRole: string | undefined,
    userEnterpriseId: number | null | undefined,
    userSuperKassir: boolean,
    result: ComeToolsImportResult,
  ): Promise<Reference | null> {
    const key = normalizeToolName(row.name);
    const existing = byName.get(key);
    const panel = parseFormworkPanelMm(row.name);
    const parts = splitToolName(row.name);
    const attrs = await this.resolveNameAttributes(
      parts.shortName,
      parts.size,
      enterpriseId,
      shortNameIds,
      sizeIds,
      userRole,
      userEnterpriseId,
      userSuperKassir,
    );

    if (existing) {
      if (existing.isFolder) {
        result.errors.push(`${row.name}: имя занято папкой`);
        return null;
      }
      const typeTMZ = existing.refValues?.typeTMZ;
      if (typeTMZ && typeTMZ !== TypeTMZ.TOOLS) {
        result.errors.push(
          `${row.name}: уже есть в справочнике как ${typeTMZ}`,
        );
        return null;
      }
      await this.fillExistingTool(existing, row, panel, attrs);
      result.matched += 1;
      return existing;
    }

    const article = this.nextArticle(ARTICLE_PREFIX[row.toolCategory], usedArticles);
    const created = await this.referencesService.createReference(
      {
        name: row.name,
        article,
        typeReference: TypeReference.TMZ,
        isFolder: false,
        enterpriseId,
        ...(parentId ? { parentId } : {}),
        refValues: {
          typeTMZ: TypeTMZ.TOOLS,
          toolCategory: row.toolCategory,
          unit: "шт",
          isSubleaseTool: false,
          shortName: attrs.shortName,
          shortNameId: attrs.shortNameId,
          ...(attrs.size
            ? { size: attrs.size, sizeId: attrs.sizeId }
            : {}),
          ...(panel
            ? {
                formworkKind: FormworkKind.PANEL,
                width: panel.widthMm,
                height: panel.heightMm,
              }
            : {}),
        },
      },
      userRole,
      userEnterpriseId,
      userSuperKassir,
      { skipCacheRefresh: true, allowByReferencePermission: true },
    );
    byName.set(key, created);
    if (created.name) byName.set(normalizeToolName(created.name), created);
    result.created += 1;
    return created;
  }

  private async resolveNameAttributes(
    shortName: string,
    size: string,
    enterpriseId: number | null,
    shortNameIds: Map<string, number>,
    sizeIds: Map<string, number>,
    userRole: string | undefined,
    userEnterpriseId: number | null | undefined,
    userSuperKassir: boolean,
  ): Promise<{ shortName: string; shortNameId: number; size: string; sizeId?: number }> {
    const shortNameId = await this.ensureDictionaryValue(
      TypeReference.TMZ_SHORT_NAME,
      shortName,
      enterpriseId,
      shortNameIds,
      userRole,
      userEnterpriseId,
      userSuperKassir,
    );
    const sizeId = size
      ? await this.ensureDictionaryValue(
          TypeReference.TMZ_SIZE,
          size,
          enterpriseId,
          sizeIds,
          userRole,
          userEnterpriseId,
          userSuperKassir,
        )
      : undefined;
    return { shortName, shortNameId, size, sizeId };
  }

  private async ensureDictionaryValue(
    typeReference: TypeReference.TMZ_SHORT_NAME | TypeReference.TMZ_SIZE,
    name: string,
    enterpriseId: number | null,
    cache: Map<string, number>,
    userRole: string | undefined,
    userEnterpriseId: number | null | undefined,
    userSuperKassir: boolean,
  ): Promise<number> {
    const key = normalizeToolName(name);
    const cached = cache.get(key);
    if (cached) return cached;

    const found = await this.findDictionaryValue(typeReference, name, enterpriseId);
    if (found?.id) {
      cache.set(key, found.id);
      return found.id;
    }

    const created = await this.referencesService.createReference(
      {
        name,
        typeReference,
        isFolder: false,
        enterpriseId,
        refValues:
          typeReference === TypeReference.TMZ_SHORT_NAME
            ? { typeTMZ: TypeTMZ.TOOLS }
            : {},
      },
      userRole,
      userEnterpriseId,
      userSuperKassir,
      { skipCacheRefresh: true, allowByReferencePermission: true },
    );
    cache.set(key, created.id);
    return created.id;
  }

  private async findDictionaryValue(
    typeReference: TypeReference.TMZ_SHORT_NAME | TypeReference.TMZ_SIZE,
    name: string,
    enterpriseId: number | null,
  ): Promise<Reference | null> {
    if (typeReference === TypeReference.TMZ_SHORT_NAME) {
      return this.referenceRepository.findOne({
        where: {
          typeReference,
          name,
          enterpriseId,
        },
        include: [
          {
            model: RefValues,
            required: true,
            where: { typeTMZ: TypeTMZ.TOOLS },
          },
        ],
      });
    }
    return this.referenceRepository.findOne({
      where: {
        typeReference,
        name,
        enterpriseId,
      },
    });
  }

  private async fillExistingTool(
    existing: Reference,
    row: PreparedRow,
    panel: { widthMm: number; heightMm: number } | null,
    attrs: { shortName: string; shortNameId: number; size: string; sizeId?: number },
  ): Promise<void> {
    const rv = existing.refValues;
    const patch: Record<string, unknown> = {};
    if (!rv?.typeTMZ) patch.typeTMZ = TypeTMZ.TOOLS;
    if (!rv?.toolCategory) patch.toolCategory = row.toolCategory;
    if (!rv?.unit) patch.unit = "шт";
    if (!rv?.shortName) {
      patch.shortName = attrs.shortName;
      patch.shortNameId = attrs.shortNameId;
      if (attrs.size) {
        patch.size = attrs.size;
        patch.sizeId = attrs.sizeId;
      }
    }
    if (panel && (!rv?.formworkKind || rv.formworkKind === FormworkKind.PANEL)) {
      patch.formworkKind = FormworkKind.PANEL;
      patch.width = panel.widthMm;
      patch.height = panel.heightMm;
    }
    if (!Object.keys(patch).length) return;

    if (!rv) {
      existing.refValues = await this.refValuesRepository.create({
        referenceId: existing.id,
        ...patch,
      });
      return;
    }
    await rv.update(patch);
  }

  private async upsertTariffs(
    referenceId: number,
    enterpriseId: number | null,
    tariffDate: number,
    row: PreparedRow,
    result: ComeToolsImportResult,
  ): Promise<void> {
    const prices: Array<{ name: string; value: number }> = [];
    if (row.hourlyPrice > 0) {
      prices.push({ name: "firstPrice", value: row.hourlyPrice });
    }
    if (row.dailyPrice > 0) {
      prices.push({ name: "thirdPrice", value: row.dailyPrice });
    }
    if (!prices.length) return;

    const current = await this.pereodicRepository.findAll({
      where: {
        referenceId,
        enterpriseId,
        date: tariffDate,
        name: { [Op.in]: prices.map((price) => price.name) },
      },
    });

    for (const price of prices) {
      const found = current.find((item) => item.name === price.name);
      if (!found) {
        await this.pereodicRepository.create({
          referenceId,
          enterpriseId,
          date: tariffDate as unknown as bigint,
          name: price.name,
          value: price.value,
        });
        result.tariffsWritten += 1;
        continue;
      }
      if (Number(found.value) === Number(price.value)) continue;
      await found.update({ value: price.value });
      result.tariffsWritten += 1;
    }
  }

  private takeArticle(preferred: string, usedArticles: Set<string>): string {
    const upper = preferred.toUpperCase();
    if (!usedArticles.has(upper)) {
      usedArticles.add(upper);
      return preferred;
    }
    return this.nextArticle(preferred.replace(/[^A-Z]/gi, "").slice(0, 4) || "FD", usedArticles);
  }

  private nextArticle(prefix: string, usedArticles: Set<string>): string {
    let n = 1;
    while (n < 10000) {
      const article = `${prefix}-${String(n).padStart(3, "0")}`;
      const upper = article.toUpperCase();
      if (!usedArticles.has(upper) && article.length <= 15) {
        usedArticles.add(upper);
        return article;
      }
      n += 1;
    }
    throw new HttpException("Не удалось подобрать свободный артикул", 400);
  }

  async clearImport(
    userRole: string | undefined,
    userEnterpriseId: number | null | undefined,
  ): Promise<ClearComeToolsImportResult> {
    const enterpriseId = this.resolveEnterpriseId(userRole, userEnterpriseId);
    const refs = await this.referenceRepository.findAll({
      where: {
        typeReference: TypeReference.TMZ,
        enterpriseId,
      },
    });
    const imported = refs.filter((ref) => {
      const article = (ref.article || "").trim();
      return ref.isFolder
        ? IMPORTED_FOLDER_ARTICLE.test(article)
        : IMPORTED_ARTICLE.test(article);
    });
    const tools = imported.filter((ref) => !ref.isFolder);
    const folders = imported.filter((ref) => ref.isFolder);

    const result: ClearComeToolsImportResult = {
      deleted: 0,
      deletedIds: [],
      blocked: [],
    };

    for (const ref of tools) {
      await this.deleteImportedReference(ref, result);
    }
    for (const folder of folders) {
      const children = await this.referenceRepository.count({
        where: { parentId: folder.id },
      });
      if (children > 0) {
        result.blocked.push(folder.name);
        continue;
      }
      await this.deleteImportedReference(folder, result);
    }

    await this.referencesService.refreshReferenceCache();
    this.logger.log(
      `Очистка импорта ведомости: удалено ${result.deleted}, оставлено ${result.blocked.length}`,
    );
    return result;
  }

  private async deleteImportedReference(
    ref: Reference,
    result: ClearComeToolsImportResult,
  ): Promise<void> {
    if (!ref.id) return;
    if (await this.isLockedImportedTool(ref.id)) {
      result.blocked.push(ref.name);
      return;
    }

    const sequelize = this.referenceRepository.sequelize;
    if (!sequelize) {
      result.blocked.push(`${ref.name}: не удалось получить подключение к БД`);
      return;
    }

    try {
      await sequelize.transaction(async (transaction) => {
        await this.docTableItemsRepository.destroy({
          where: { analiticId: ref.id },
          transaction,
        });
        await this.pereodicRepository.destroy({
          where: { referenceId: ref.id },
          transaction,
        });
        await this.refValuesRepository.destroy({
          where: { referenceId: ref.id },
          transaction,
        });
        await this.referenceRepository.destroy({
          where: { id: ref.id },
          transaction,
        });
      });
    } catch (err) {
      result.blocked.push(`${ref.name}: ${this.errorText(err)}`);
      return;
    }
    result.deleted += 1;
    result.deletedIds.push(ref.id);
  }

  private async isLockedImportedTool(referenceId: number): Promise<boolean> {
    const provedLine = await this.docTableItemsRepository.findOne({
      where: { analiticId: referenceId },
      include: [
        {
          model: Document,
          required: true,
          where: { docStatus: DocSTATUS.PROVEDEN },
        },
      ],
    });
    if (provedLine) return true;

    const ownBatch = await this.clientToolOpenBatchRepository.count({
      where: { toolId: referenceId },
    });
    if (ownBatch > 0) return true;

    const partnerBatch = await this.subleaseToolOpenBatchRepository.count({
      where: { toolId: referenceId },
    });
    return partnerBatch > 0;
  }

  private errorText(err: unknown): string {
    if (err instanceof HttpException) {
      const response = err.getResponse();
      if (typeof response === "string") return response;
      if (response && typeof response === "object" && "message" in response) {
        const message = (response as { message: unknown }).message;
        return Array.isArray(message) ? message.join("; ") : String(message);
      }
    }
    return err instanceof Error ? err.message : "Ошибка";
  }
}
