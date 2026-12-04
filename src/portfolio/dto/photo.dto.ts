import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimString } from '../../common/trim';
import { PHOTO_CONTENT_TYPES } from '../constants';

export class PhotoMetadataDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fileName: string;

  @IsIn(PHOTO_CONTENT_TYPES)
  contentType: (typeof PHOTO_CONTENT_TYPES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(15_000_000)
  byteSize?: number;
}
