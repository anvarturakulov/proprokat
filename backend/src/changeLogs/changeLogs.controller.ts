import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Roles } from "src/auth/roles-auth.decorator";
import { RolesGuard } from "src/auth/roles.guard";
import { CurrentUser } from "src/common/decorators/current-enterprise.decorator";
import { ChangeLogEntityType } from "./changeLog.model";
import { ChangeLogsService } from "./changeLogs.service";

@ApiTags("История изменений")
@Controller("change-logs")
export class ChangeLogsController {
  constructor(private changeLogsService: ChangeLogsService) {}

  @ApiOperation({ summary: "История изменений документа или справочника" })
  @Roles("ALL")
  @UseGuards(RolesGuard)
  @Get()
  async list(
    @Query("entityType") entityType: string,
    @Query("entityId") entityId: string,
    @Query("deleted") deleted: string,
    @Query("type") type: string,
    @CurrentUser() user: any,
  ) {
    if (entityType !== "DOCUMENT" && entityType !== "REFERENCE") {
      throw new BadRequestException("entityType должен быть DOCUMENT или REFERENCE");
    }
    const typeName = entityType as ChangeLogEntityType;
    if (deleted === "1" || deleted === "true") {
      return this.changeLogsService.listDeleted(
        user,
        typeName,
        type?.trim() || undefined,
      );
    }
    const id = Number(entityId);
    if (!Number.isFinite(id) || id <= 0) {
      throw new BadRequestException("entityId обязателен");
    }
    await this.changeLogsService.assertCanRead(user, typeName, id);
    return this.changeLogsService.list(typeName, id);
  }
}
