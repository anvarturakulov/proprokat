import { IsInt, IsOptional, Min } from "class-validator";
import { Type } from "class-transformer";

export class ClientCollectionQueryDto {
  @IsInt()
  @Min(0)
  @Type(() => Number)
  asOf: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  enterpriseId?: number;
}

export class ClientCollectionClientQueryDto extends ClientCollectionQueryDto {
  @IsInt()
  @Min(1)
  @Type(() => Number)
  clientId: number;
}
