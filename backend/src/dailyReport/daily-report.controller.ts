import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import { IsInt, IsOptional } from "class-validator";
import { Type } from "class-transformer";
import { Roles } from "src/auth/roles-auth.decorator";
import { RolesGuard } from "src/auth/roles.guard";
import { CurrentUser } from "src/common/decorators/current-enterprise.decorator";
import { UserRoles } from "src/interfaces/user.interface";
import { isGlobalRole } from "src/utils/roleHelpers";
import { DailyReportService } from "./daily-report.service";

class SendDailyBriefDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  enterpriseId?: number;
}

@Controller("reports")
export class DailyReportController {
  constructor(private readonly dailyReportService: DailyReportService) {}

  @Roles(
    UserRoles.HEADCOMPANY,
    UserRoles.ADMINGLOBAL,
    UserRoles.HEADGLOBAL,
  )
  @UseGuards(RolesGuard)
  @Post("daily-brief/send")
  @UsePipes(new ValidationPipe({ transform: true }))
  async send(
    @Body() body: SendDailyBriefDto,
    @CurrentUser() user: { role?: string; enterpriseId?: number | null },
  ) {
    const global = isGlobalRole(user?.role as UserRoles);
    const enterpriseId = global
      ? Number(body?.enterpriseId) || null
      : Number(user?.enterpriseId) || null;
    if (!enterpriseId) {
      throw new BadRequestException("enterpriseId is required");
    }
    return this.dailyReportService.sendForEnterprise(enterpriseId);
  }
}
