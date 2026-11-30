import { Injectable } from "@nestjs/common";
import { Pereodic } from "./pereodic.model";
import { InjectConnection } from "@nestjs/sequelize";
import { Sequelize } from "sequelize-typescript";
import { InjectModel } from "@nestjs/sequelize";
import { QueryTypes } from "sequelize";
import { UpdateCreatePereodicDto } from "./dto/updateCreatePereodic.dto";

const CURRENT_PRICE_NAMES = ["firstPrice", "secondPrice", "thirdPrice"] as const;

type CurrentPriceName = (typeof CURRENT_PRICE_NAMES)[number];

export type CurrentPrices = Record<CurrentPriceName, number>;

interface CurrentPriceRow {
  referenceId: number;
  name: CurrentPriceName;
  enterpriseId: number | null;
  value: number;
}

@Injectable()
export class PereodicService {
  constructor(
    @InjectConnection() private readonly sequelize: Sequelize,
    @InjectModel(Pereodic) private pereodicRepository: typeof Pereodic,
  ) {
    this.sequelize = sequelize;
  }

  async getAllPereodicsByValueName(
    referenceId: number,
    valueName: string,
    enterpriseId?: number | null,
  ) {
    const where: any = {
      referenceId,
      name: valueName,
    };

    // Добавляем фильтр по enterpriseId если передан
    if (enterpriseId !== undefined && enterpriseId !== null) {
      where.enterpriseId = enterpriseId;
    } else {
      // Если enterpriseId не передан, показываем только записи с null enterpriseId (общие)
      where.enterpriseId = null;
    }

    const pereodics = await this.pereodicRepository.findAll({
      where,
    });
    return pereodics;
  }

  private async lookupValueForDate(
    referenceId: number,
    valueName: string,
    date: number,
    enterpriseId: number | null,
  ): Promise<number> {
    const where: any = {
      referenceId,
      name: valueName,
      enterpriseId,
    };

    let pereodics = await this.pereodicRepository.findAll({ where });
    pereodics = pereodics
      .sort((a: Pereodic, b: Pereodic) => Number(a.date) - Number(b.date))
      .filter((pereodic) => pereodic.date <= date);
    if (pereodics.length > 0) {
      return Number(pereodics[pereodics.length - 1].value) || 0;
    }
    return 0;
  }

  async getPeredicValueForDate(
    referenceId: number,
    valueName: string,
    date: number,
    enterpriseId?: number | null,
  ) {
    const scopedEnterpriseId =
      enterpriseId !== undefined && enterpriseId !== null ? enterpriseId : null;

    const value = await this.lookupValueForDate(
      referenceId,
      valueName,
      date,
      scopedEnterpriseId,
    );
    if (value > 0) return value;

    // Общие записи (enterpriseId = null), если по предприятию ничего не нашли
    if (scopedEnterpriseId != null) {
      return this.lookupValueForDate(referenceId, valueName, date, null);
    }

    return 0;
  }

  /**
   * Текущие firstPrice / secondPrice / thirdPrice на дату для всех справочников.
   * Та же логика, что у getPeredicValueForDate: цена предприятия, если > 0, иначе общая (enterpriseId = null).
   */
  async getCurrentPrices(
    date: number,
    enterpriseId?: number | null,
  ): Promise<Record<string, CurrentPrices>> {
    const scopedEnterpriseId =
      enterpriseId !== undefined && enterpriseId !== null ? enterpriseId : null;

    const enterpriseClause =
      scopedEnterpriseId != null
        ? `AND ("enterpriseId" = :enterpriseId OR "enterpriseId" IS NULL)`
        : `AND "enterpriseId" IS NULL`;

    const rows = await this.sequelize.query<CurrentPriceRow>(
      `
      SELECT DISTINCT ON ("referenceId", name, ("enterpriseId" IS NOT NULL))
        "referenceId" AS "referenceId",
        name,
        "enterpriseId" AS "enterpriseId",
        value
      FROM pereodic
      WHERE name IN (:names)
        AND date <= :date
        ${enterpriseClause}
      ORDER BY "referenceId", name, ("enterpriseId" IS NOT NULL) DESC, date DESC
      `,
      {
        replacements: {
          names: [...CURRENT_PRICE_NAMES],
          date,
          ...(scopedEnterpriseId != null
            ? { enterpriseId: scopedEnterpriseId }
            : {}),
        },
        type: QueryTypes.SELECT,
      },
    );

    const enterpriseLatest = new Map<string, number>();
    const globalLatest = new Map<string, number>();
    const referenceIds = new Set<number>();

    for (const row of rows) {
      const referenceId = Number(row.referenceId);
      const key = `${referenceId}:${row.name}`;
      const value = Number(row.value) || 0;
      referenceIds.add(referenceId);
      if (row.enterpriseId != null) {
        enterpriseLatest.set(key, value);
      } else {
        globalLatest.set(key, value);
      }
    }

    const result: Record<string, CurrentPrices> = {};
    for (const referenceId of referenceIds) {
      const prices: CurrentPrices = {
        firstPrice: 0,
        secondPrice: 0,
        thirdPrice: 0,
      };
      for (const name of CURRENT_PRICE_NAMES) {
        const key = `${referenceId}:${name}`;
        const enterpriseValue = enterpriseLatest.get(key) ?? 0;
        const globalValue = globalLatest.get(key) ?? 0;
        prices[name] = enterpriseValue > 0 ? enterpriseValue : globalValue;
      }
      if (
        prices.firstPrice > 0 ||
        prices.secondPrice > 0 ||
        prices.thirdPrice > 0
      ) {
        result[String(referenceId)] = prices;
      }
    }

    return result;
  }

  async deletePereodicById(id: number) {
    const pereodic = await this.pereodicRepository.findByPk(id);
    if (!pereodic) {
      return null;
    }
    await pereodic.destroy();
    return pereodic;
  }

  async getPereodicById(id: number) {
    const pereodic = await this.pereodicRepository.findByPk(id);
    if (!pereodic) {
      return null;
    }
    return pereodic;
  }

  async updatePereodicById(id: number, dto: UpdateCreatePereodicDto) {
    const pereodic = await this.pereodicRepository.findByPk(id);
    if (!pereodic) {
      return null;
    }
    await pereodic.update({ ...dto });
    return pereodic;
  }

  async createPereodic(dto: UpdateCreatePereodicDto) {
    const pereodic = await this.pereodicRepository.create(dto);
    return pereodic;
  }
}
