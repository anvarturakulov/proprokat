import {
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Op, Transaction } from "sequelize";
import { Document } from "src/documents/document.model";
import { DocSTATUS } from "src/interfaces/document.interface";
import { Reference } from "src/references/reference.model";
import { User } from "src/users/users.model";
import { UserRoles } from "src/interfaces/user.interface";
import { ChangeLog, ChangeLogAction, ChangeLogEntityType } from "./changeLog.model";
import {
  ChangeItem,
  diffSnapshots,
  documentTitle,
  referenceTitle,
} from "./changeLog.diff";

export interface WriteChangeParams {
  entityType: ChangeLogEntityType;
  entityId: number;
  action: ChangeLogAction;
  userId?: number | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  transaction?: Transaction;
}

@Injectable()
export class ChangeLogsService {
  constructor(
    @InjectModel(ChangeLog) private changeLogRepository: typeof ChangeLog,
    @InjectModel(Document) private documentRepository: typeof Document,
    @InjectModel(Reference) private referenceRepository: typeof Reference,
  ) {}

  async writeChange(params: WriteChangeParams): Promise<void> {
    const changes: ChangeItem[] = diffSnapshots(params.before, params.after);
    if (params.action === "UPDATE" && changes.length === 0) return;

    const snapshot = params.after || params.before;
    const title =
      params.entityType === "DOCUMENT"
        ? documentTitle(snapshot)
        : referenceTitle(snapshot);
    const userId = Number(params.userId) > 0 ? Number(params.userId) : null;

    await this.changeLogRepository.create(
      {
        entityType: params.entityType,
        entityId: Number(params.entityId),
        action: params.action,
        userId,
        changedAt: Date.now(),
        title,
        changes,
      },
      { transaction: params.transaction },
    );
  }

  async list(entityType: ChangeLogEntityType, entityId: number) {
    const rows = await this.changeLogRepository.findAll({
      where: { entityType, entityId },
      include: [{ model: User, attributes: ["id", "name", "email"] }],
      order: [
        ["changedAt", "DESC"],
        ["id", "DESC"],
      ],
      limit: 1000,
    });

    return rows.map((row) => ({
      id: Number(row.id),
      entityType: row.entityType,
      entityId: String(row.entityId),
      action: row.action,
      userId: row.userId ?? null,
      userName: row.user?.name || row.user?.email || null,
      changedAt: Number(row.changedAt),
      title: row.title ?? "",
      changes: row.changes || [],
    }));
  }

  async listDeleted(
    user: {
      role?: string;
      enterpriseId?: number | null;
      isSuperUser?: boolean;
    },
    entityType: ChangeLogEntityType,
    typeFilter?: string,
  ) {
    const rows = await this.changeLogRepository.findAll({
      where: { entityType, action: "DELETE" },
      include: [{ model: User, attributes: ["id", "name", "email"] }],
      order: [
        ["changedAt", "DESC"],
        ["id", "DESC"],
      ],
      limit: 2000,
    });
    if (!rows.length) return [];

    const ids = [...new Set(rows.map((row) => Number(row.entityId)).filter((id) => id > 0))];
    const existing = new Set<number>();
    if (ids.length) {
      const found =
        entityType === "DOCUMENT"
          ? await this.documentRepository.findAll({
              where: { id: { [Op.in]: ids } },
              attributes: ["id"],
            })
          : await this.referenceRepository.findAll({
              where: { id: { [Op.in]: ids } },
              attributes: ["id"],
            });
      for (const item of found) existing.add(Number(item.id));
    }

    const isSuper =
      user?.isSuperUser === true || user?.role === UserRoles.ADMINGLOBAL;
    const enterpriseId = Number(user?.enterpriseId);
    const seen = new Set<number>();
    const result: {
      id: number;
      entityType: ChangeLogEntityType;
      entityId: string;
      action: ChangeLogAction;
      userId: number | null;
      userName: string | null;
      changedAt: number;
      title: string;
      changes: ChangeItem[];
    }[] = [];

    for (const row of rows) {
      const entityId = Number(row.entityId);
      if (!entityId || existing.has(entityId) || seen.has(entityId)) continue;
      const changes = row.changes || [];
      if (typeFilter && !snapshotMatchesType(changes, entityType, typeFilter)) {
        continue;
      }
      if (
        !isSuper &&
        !snapshotVisibleToEnterprise(changes, entityType, enterpriseId)
      ) {
        continue;
      }
      seen.add(entityId);
      result.push({
        id: Number(row.id),
        entityType: row.entityType,
        entityId: String(row.entityId),
        action: row.action,
        userId: row.userId ?? null,
        userName: row.user?.name || row.user?.email || null,
        changedAt: Number(row.changedAt),
        title: row.title ?? "",
        changes,
      });
      if (result.length >= 500) break;
    }
    return result;
  }

  async assertCanRead(
    user: {
      role?: string;
      enterpriseId?: number | null;
      isSuperUser?: boolean;
    },
    entityType: ChangeLogEntityType,
    entityId: number,
  ): Promise<void> {
    const isSuper =
      user?.isSuperUser === true || user?.role === UserRoles.ADMINGLOBAL;
    if (isSuper) return;

    if (entityType === "DOCUMENT") {
      const document = await this.documentRepository.findByPk(entityId, {
        attributes: [
          "id",
          "enterpriseId",
          "isInterEnterprise",
          "sourceEnterpriseId",
          "targetEnterpriseId",
          "docStatus",
        ],
      });
      if (!document) {
        await this.assertDeletedVisible(user, entityType, entityId);
        return;
      }
      const enterpriseId = Number(user?.enterpriseId);
      const visible =
        Number(document.enterpriseId) === enterpriseId ||
        Number(document.sourceEnterpriseId) === enterpriseId ||
        (document.isInterEnterprise &&
          Number(document.targetEnterpriseId) === enterpriseId &&
          document.docStatus !== DocSTATUS.OPEN);
      if (!visible) {
        throw new ForbiddenException("Нет доступа к истории документа");
      }
      return;
    }

    const reference = await this.referenceRepository.findByPk(entityId, {
      attributes: ["id", "enterpriseId"],
    });
    if (!reference) {
      await this.assertDeletedVisible(user, entityType, entityId);
      return;
    }
    if (reference.enterpriseId == null) return;
    if (Number(reference.enterpriseId) !== Number(user?.enterpriseId)) {
      throw new ForbiddenException("Нет доступа к истории справочника");
    }
  }

  private async assertDeletedVisible(
    user: {
      role?: string;
      enterpriseId?: number | null;
      isSuperUser?: boolean;
    },
    entityType: ChangeLogEntityType,
    entityId: number,
  ): Promise<void> {
    const isSuper =
      user?.isSuperUser === true || user?.role === UserRoles.ADMINGLOBAL;
    if (isSuper) return;

    const logs = await this.changeLogRepository.findAll({
      where: { entityType, entityId },
      attributes: ["action", "changes"],
      order: [
        ["changedAt", "DESC"],
        ["id", "DESC"],
      ],
      limit: 20,
    });
    const source =
      logs.find((row) => row.action === "DELETE") || logs[0];
    if (
      !source ||
      !snapshotVisibleToEnterprise(
        source.changes || [],
        entityType,
        Number(user?.enterpriseId),
        true,
      )
    ) {
      throw new ForbiddenException("Нет доступа к истории");
    }
  }
}

function changeFieldValue(
  changes: ChangeItem[],
  path: string,
  either: boolean,
): unknown {
  const item = changes.find((entry) => entry.path === path);
  if (!item) return undefined;
  if (!either) return item.oldValue;
  if (item.oldValue != null && item.oldValue !== "") return item.oldValue;
  return item.newValue;
}

function snapshotMatchesType(
  changes: ChangeItem[],
  entityType: ChangeLogEntityType,
  typeFilter: string,
): boolean {
  const path = entityType === "DOCUMENT" ? "documentType" : "typeReference";
  return String(changeFieldValue(changes, path, false) ?? "") === typeFilter;
}

function snapshotVisibleToEnterprise(
  changes: ChangeItem[],
  entityType: ChangeLogEntityType,
  enterpriseId: number,
  either = false,
): boolean {
  const value = (path: string) => changeFieldValue(changes, path, either);
  if (entityType === "REFERENCE") {
    const owner = value("enterpriseId");
    if (owner == null || owner === "") return true;
    return Number(owner) === enterpriseId;
  }
  const owner = Number(value("enterpriseId"));
  const source = Number(value("sourceEnterpriseId"));
  const target = Number(value("targetEnterpriseId"));
  const inter = value("isInterEnterprise") === true;
  const status = String(value("docStatus") ?? "");
  return (
    owner === enterpriseId ||
    source === enterpriseId ||
    (inter && target === enterpriseId && status !== DocSTATUS.OPEN)
  );
}
