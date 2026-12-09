import { Module, forwardRef } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { AuthModule } from "src/auth/auth.module";
import { Document } from "src/documents/document.model";
import { Reference } from "src/references/reference.model";
import { User } from "src/users/users.model";
import { UsersModule } from "src/users/users.module";
import { ChangeLog } from "./changeLog.model";
import { ChangeLogsController } from "./changeLogs.controller";
import { ChangeLogsService } from "./changeLogs.service";

@Module({
  controllers: [ChangeLogsController],
  providers: [ChangeLogsService],
  imports: [
    SequelizeModule.forFeature([ChangeLog, User, Document, Reference]),
    forwardRef(() => AuthModule),
    forwardRef(() => UsersModule),
  ],
  exports: [ChangeLogsService],
})
export class ChangeLogsModule {}
