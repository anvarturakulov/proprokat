import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { ToolCategory } from "src/interfaces/reference.interface";

export class ImportComeToolsRowDto {
  @ApiProperty({ example: "Генератор 6 квт" })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  name: string;

  @ApiProperty({ enum: ToolCategory })
  @IsEnum(ToolCategory)
  toolCategory: ToolCategory;

  @ApiProperty({ example: 7, description: "Колонка «Всего»" })
  @IsNumber()
  @Min(0)
  count: number;

  @ApiProperty({ required: false, description: "Суточный тариф, thirdPrice" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyPrice?: number;

  @ApiProperty({ required: false, description: "Часовой тариф, firstPrice" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyPrice?: number;

  @ApiProperty({ required: false, description: "Себестоимость для строки поступления" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  costPrice?: number;
}

export class ImportComeToolsSheetDto {
  @ApiProperty({ type: [ImportComeToolsRowDto] })
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => ImportComeToolsRowDto)
  rows: ImportComeToolsRowDto[];
}
