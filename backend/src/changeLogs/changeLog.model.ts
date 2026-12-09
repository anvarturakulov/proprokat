import { ApiProperty } from "@nestjs/swagger";
import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from "sequelize-typescript";
import { User } from "src/users/users.model";
import { ChangeItem } from "./changeLog.diff";

export type ChangeLogEntityType = "DOCUMENT" | "REFERENCE";
export type ChangeLogAction = "CREATE" | "UPDATE" | "DELETE" | "POST" | "UNPOST";

export interface ChangeLogCreationAttrs {
  entityType: ChangeLogEntityType;
  entityId: number;
  action: ChangeLogAction;
  userId?: number | null;
  changedAt: number;
  title?: string | null;
  changes: ChangeItem[];
}

@Table({ tableName: "change_logs" })
export class ChangeLog extends Model<ChangeLog, ChangeLogCreationAttrs> {
  @ApiProperty({ example: "1" })
  @Column({
    type: DataType.BIGINT,
    autoIncrement: true,
    primaryKey: true,
  })
  id: number;

  @ApiProperty({ example: "DOCUMENT" })
  @Column({ type: DataType.STRING(16), allowNull: false })
  entityType: ChangeLogEntityType;

  @ApiProperty({ example: "15" })
  @Column({ type: DataType.BIGINT, allowNull: false })
  entityId: number;

  @ApiProperty({ example: "UPDATE" })
  @Column({ type: DataType.STRING(16), allowNull: false })
  action: ChangeLogAction;

  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER, allowNull: true })
  userId?: number | null;

  @BelongsTo(() => User)
  user?: User;

  @ApiProperty({ example: 1738368000000 })
  @Column({ type: DataType.BIGINT, allowNull: false })
  changedAt: number;

  @Column({ type: DataType.STRING(500), allowNull: true })
  title?: string | null;

  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] })
  changes: ChangeItem[];
}
