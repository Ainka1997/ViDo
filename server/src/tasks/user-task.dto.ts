import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ZONED_DATETIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-](?:(?:0\d|1[0-3])(?::?[0-5]\d)?|14(?::?00)?))$/i;

class TaskCheckpointDto {
  @IsString()
  id!: string;

  @Matches(ZONED_DATETIME_PATTERN)
  @IsDateString({ strict: true })
  timestamp!: string;

  @IsString()
  note!: string;
}

export class UpdateUserTaskDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @ValidateIf(
    (_object, value) => value !== undefined && value !== null && value !== ''
  )
  @IsString()
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  startDate?: string | null;

  @ValidateIf((_object, value) => value !== undefined)
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  dueDate?: string;

  @IsOptional()
  @ValidateIf((_object, value) => value !== null && value !== '')
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  dueTime?: string | null;

  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['low', 'medium', 'high'])
  priority?: 'low' | 'medium' | 'high';

  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  category?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['active', 'completed', 'archived'])
  state?: 'active' | 'completed' | 'archived';

  @IsOptional()
  @Matches(ZONED_DATETIME_PATTERN)
  @IsDateString({ strict: true })
  completedAt?: string | null;

  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskCheckpointDto)
  checkpoints?: TaskCheckpointDto[];
}

export class RestoreUserTaskDto {
  @IsUUID('4')
  deletionToken!: string;
}
