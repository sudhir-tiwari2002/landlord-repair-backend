import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { trimString } from '../../common/trim';
import { REPAIR_STATUSES, type RepairStatus } from '../constants';
import { PhotoMetadataDto } from './photo.dto';

export class CreateRepairDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  description: string;

  @IsDefined({ message: 'A repair needs one photo' })
  @ValidateNested()
  @Type(() => PhotoMetadataDto)
  photo: PhotoMetadataDto;
}

export class UpdateStatusDto {
  @IsIn(REPAIR_STATUSES)
  status: RepairStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => PhotoMetadataDto)
  photo?: PhotoMetadataDto;
}

export class CreateNoteDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PhotoMetadataDto)
  photo?: PhotoMetadataDto;
}

export class ListRepairsQueryDto {
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  openWork?: boolean;

  @IsOptional()
  @IsMongoId()
  unitId?: string;
}
