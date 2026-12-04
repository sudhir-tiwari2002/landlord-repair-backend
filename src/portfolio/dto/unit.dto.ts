import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { trimString } from '../../common/trim';
import { OCCUPANCY, type Occupancy } from '../constants';

export class TenancyFieldsDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  tenantName: string;

  @Transform(trimString)
  @IsString()
  @Matches(/^[+0-9][0-9\s-]{7,19}$/)
  tenantPhone: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000_000)
  monthlyRentRupees: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  dueDay?: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  leaseEndDate?: string | null;
}

export class CreateUnitDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label: string;

  @IsIn(OCCUPANCY)
  occupancy: Occupancy;

  @ValidateIf((dto: CreateUnitDto) => dto.occupancy === 'occupied')
  @IsDefined({ message: 'An occupied unit needs a tenancy' })
  @ValidateNested()
  @Type(() => TenancyFieldsDto)
  tenancy?: TenancyFieldsDto;
}

export class UpdateUnitDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label?: string;

  @IsOptional()
  @IsIn(OCCUPANCY)
  occupancy?: Occupancy;
}
