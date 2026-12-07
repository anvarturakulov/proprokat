import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { SequelizeModule } from "@nestjs/sequelize";
import { AuthModule } from "src/auth/auth.module";
import { EnterprisesModule } from "src/enterprises/enterprises.module";
import { ReportsModule } from "src/reports/reports.module";
import { User } from "src/users/users.model";
import { UsersModule } from "src/users/users.module";
import { DailyReportController } from "./daily-report.controller";
import { DailyReportService } from "./daily-report.service";

@Module({
  imports: [
    ScheduleModule.forRoot(),
    SequelizeModule.forFeature([User]),
    AuthModule,
    UsersModule,
    ReportsModule,
    EnterprisesModule,
  ],
  controllers: [DailyReportController],
  providers: [DailyReportService],
})
export class DailyReportModule {}
