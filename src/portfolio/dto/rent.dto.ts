import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimString } from '../../common/trim';

export class ListRentQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month?: number;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  unpaid?: boolean;
}

export class CreateReceiptDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000_000)
  amountRupees: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date: string;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  method: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  })
  @IsString()
  @MaxLength(80)
  reference?: string;
}
