import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { CACHE_MANAGER } from "@nestjs/cache-manager";
import type { Cache } from "cache-manager";
import { PrismaService } from "@app/prisma";
import { CacheKeys, CacheTTL } from "@app/common";
import { CreateLessonDto, UpdateLessonDto } from "@app/contracts";

@Injectable()
export class LessonsService {
  constructor(
    private prisma: PrismaService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  async create(dto: CreateLessonDto) {
    const lesson = await this.prisma.lesson.create({ data: dto });
    await this.invalidateLessonLists();
    return lesson;
  }

  async findAll(options?: {
    has?: "grammar" | "vocab";
    jlptLevel?: string;
    query?: string;
  }) {
    // jlptLevel/query là filter dành cho admin (không cache theo tổ hợp đó,
    // chỉ path "has"-only mới cache vì được gọi lặp lại nhiều từ app học viên).
    if (!options?.jlptLevel && !options?.query) {
      const cacheKey = CacheKeys.lessonList(options?.has);
      const cached = await this.cacheManager.get(cacheKey);
      if (cached) return cached;

      const where =
        options?.has === "grammar"
          ? { grammars: { some: {} } }
          : options?.has === "vocab"
            ? { vocabularyPlacements: { some: {} } }
            : undefined;

      const lessons = await this.prisma.lesson.findMany({
        where,
        orderBy: { lessonNumber: "asc" },
        include: {
          _count: {
            select: { vocabularyPlacements: true, grammars: true, exercises: true },
          },
        },
      });
      const shaped = lessons.map((lesson) => this.withVocabCount(lesson));

      await this.cacheManager.set(cacheKey, shaped, CacheTTL.medium * 1000);
      return shaped;
    }

    const where: Record<string, unknown> = {};
    if (options.has === "grammar") where.grammars = { some: {} };
    if (options.has === "vocab") where.vocabularyPlacements = { some: {} };
    if (options.jlptLevel) where.jlptLevel = options.jlptLevel;
    if (options.query) {
      where.title = { contains: options.query, mode: "insensitive" };
    }

    const lessons = await this.prisma.lesson.findMany({
      where,
      orderBy: { lessonNumber: "asc" },
      include: {
        _count: {
          select: { vocabularyPlacements: true, grammars: true, exercises: true },
        },
      },
    });
    return lessons.map((lesson) => this.withVocabCount(lesson));
  }

  /** Không có bài → 404 (bản cũ trả `null` với 200, client phải tự đoán "không tồn tại"). */
  async findOne(lessonNumber: number) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { lessonNumber },
    });
    if (!lesson) {
      throw new NotFoundException(`Bài ${lessonNumber} không tồn tại`);
    }
    return lesson;
  }

  async update(id: number, dto: UpdateLessonDto) {
    const lesson = await this.prisma.lesson.update({
      where: { id },
      data: dto,
    });
    await this.invalidateLessonLists();
    return lesson;
  }

  async remove(id: number) {
    const lesson = await this.prisma.lesson.delete({
      where: { id },
    });
    await this.invalidateLessonLists();
    return lesson;
  }

  private withVocabCount<
    T extends {
      _count: {
        vocabularyPlacements: number;
        grammars: number;
        exercises: number;
      };
    },
  >(lesson: T) {
    const { vocabularyPlacements, ...counts } = lesson._count;
    return {
      ...lesson,
      _count: { ...counts, vocabularies: vocabularyPlacements },
    };
  }

  private async invalidateLessonLists() {
    await Promise.all([
      ...CacheKeys.lessonListAll().map((key) => this.cacheManager.del(key)),
      this.cacheManager.del(CacheKeys.vocabUnique()),
    ]);
  }
}
