import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Min,
  IsUUID,
  ValidateNested,
} from "class-validator";

export class ReviewItemDto {
  @ApiProperty()
  @IsString()
  kana: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  kanji?: string;

  @ApiProperty()
  @IsString()
  meaning: string;

  @ApiProperty()
  @IsInt()
  lessonNumber: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  wrongCount: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  reviewStreak: number;

  @ApiProperty()
  @IsBoolean()
  mastered: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastReviewedAt?: string;
}

export class SyncReviewDto {
  @ApiProperty({ type: [ReviewItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReviewItemDto)
  items: ReviewItemDto[];
}

export class LogListeningDto {
  @ApiProperty({ example: "2026-06-24" })
  @IsString()
  date: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  seconds: number;
}

export class UpsertDailyNoteDto {
  @ApiProperty({ example: "2026-06-26" })
  @IsString()
  date: string;

  @ApiProperty()
  @IsString()
  content: string;
}

export class DailyGoalItemDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  kind: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsBoolean()
  done: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  target?: number;
}

export class UpsertDailyGoalsDto {
  @ApiProperty({ example: "2026-06-26" })
  @IsString()
  date: string;

  @ApiProperty({ type: [DailyGoalItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DailyGoalItemDto)
  items: DailyGoalItemDto[];
}

export class SrsReviewDto {
  @ApiProperty({ description: "Vocabulary ID" })
  @IsInt()
  vocabId: number;

  /** 1=Again  2=Hard  3=Good  4=Easy */
  @ApiProperty({ minimum: 1, maximum: 4 })
  @IsInt()
  @Min(1)
  quality: number;

  @ApiPropertyOptional({
    format: "uuid",
    description: "SRS recommendation exposure ID",
  })
  @IsOptional()
  @IsUUID()
  exposureId?: string;
}

export class SrsAddLessonDto {
  @ApiProperty({ description: "Lesson number to add to SRS deck" })
  @IsInt()
  @Min(1)
  lessonNumber: number;
}

export class LogActivityDto {
  @ApiProperty({
    example: "vocab",
    description: "Activity kind: vocab | kanji",
  })
  @IsString()
  kind: string;

  @ApiProperty({ example: "2026-09-12" })
  @IsString()
  date: string;
}
