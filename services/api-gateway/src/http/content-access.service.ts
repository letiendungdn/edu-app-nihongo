import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Role, SubscriptionPlan, SubscriptionStatus } from "@prisma/client";
import type { AuthUserPayload } from "@app/common";
import { PrismaService } from "@app/prisma";

export type ContentCategory =
  | "vocabulary"
  | "kanji"
  | "grammar"
  | "reading"
  | "listening"
  | "mockExam"
  | "exercise";

export interface ContentDescriptor {
  category: ContentCategory;
  jlptLevel?: string | null;
  lessonNumber?: number | null;
  /** Từ vựng gộp có thể nằm ở nhiều bài; chỉ cần một vị trí được phép xem. */
  placements?: Array<{
    lessonNumber?: number | null;
    jlptLevel?: string | null;
  }>;
}

export interface ContentAccessSnapshot {
  admin: boolean;
  plan: SubscriptionPlan;
  maxLesson: number;
  productSlugs: Set<string>;
}

const PRODUCT_SKILLS: Partial<Record<ContentCategory, string>> = {
  vocabulary: "tuvung",
  kanji: "kanji",
  grammar: "nguphap",
  reading: "doc",
  listening: "nghe",
  mockExam: "dethi",
};

const JLPT_LEVELS = new Set(["N1", "N2", "N3", "N4", "N5"]);

export function allowsContent(
  snapshot: ContentAccessSnapshot,
  descriptor: ContentDescriptor
): boolean {
  if (snapshot.admin) return true;

  if (descriptor.placements?.length) {
    return descriptor.placements.some((placement) =>
      allowsContent(snapshot, {
        category: descriptor.category,
        ...placement,
      })
    );
  }

  const lessonNumber = descriptor.lessonNumber;
  if (
    Number.isSafeInteger(lessonNumber) &&
    Number(lessonNumber) > 0 &&
    Number(lessonNumber) <= snapshot.maxLesson
  ) {
    return true;
  }

  const level = descriptor.jlptLevel?.toUpperCase();
  if (!level || !JLPT_LEVELS.has(level)) return false;

  if (
    snapshot.plan === SubscriptionPlan.PRO ||
    snapshot.plan === SubscriptionPlan.PRO_ANNUAL
  ) {
    return true;
  }
  if (
    snapshot.plan === SubscriptionPlan.BASIC &&
    (descriptor.category === "kanji" || descriptor.category === "mockExam") &&
    (level === "N5" || level === "N4")
  ) {
    return true;
  }

  const skill = PRODUCT_SKILLS[descriptor.category];
  return Boolean(
    skill && snapshot.productSlugs.has(`jlpt-${level.toLowerCase()}-${skill}`)
  );
}

@Injectable()
export class ContentAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertLessonAccess(
    lessonNumber: number,
    category: ContentCategory | null,
    user: AuthUserPayload | null | undefined
  ): Promise<void> {
    const lesson = await this.prisma.lesson.findUnique({
      where: { lessonNumber },
      select: { lessonNumber: true, jlptLevel: true },
    });
    if (!lesson)
      throw new NotFoundException(`Bài ${lessonNumber} không tồn tại`);

    const snapshot = await this.getSnapshot(user);
    if (
      !allowsContent(snapshot, {
        category: category ?? "exercise",
        lessonNumber: lesson.lessonNumber,
        jlptLevel: lesson.jlptLevel,
      })
    ) {
      throw new ForbiddenException(
        "Gói hiện tại chưa có quyền xem bài học này"
      );
    }
  }

  async assertAccess(
    descriptor: ContentDescriptor,
    user: AuthUserPayload | null | undefined
  ): Promise<void> {
    if (!allowsContent(await this.getSnapshot(user), descriptor)) {
      throw new ForbiddenException(
        "Nội dung này cần gói học phù hợp hoặc sách tương ứng trong thư viện của bạn"
      );
    }
  }

  async canAccessDescriptor(
    category: ContentCategory,
    descriptor: Omit<ContentDescriptor, "category">,
    user: AuthUserPayload | null | undefined
  ): Promise<boolean> {
    return allowsContent(await this.getSnapshot(user), {
      category,
      ...descriptor,
    });
  }

  async getAccessibleGrammarIds(
    user: AuthUserPayload | null | undefined
  ): Promise<number[] | undefined> {
    const snapshot = await this.getSnapshot(user);
    if (snapshot.admin) return undefined;
    const rows = await this.prisma.grammar.findMany({
      select: {
        id: true,
        jlptLevel: true,
        lesson: { select: { lessonNumber: true, jlptLevel: true } },
      },
    });
    return rows
      .filter((row) =>
        allowsContent(snapshot, {
          category: "grammar",
          jlptLevel: row.jlptLevel ?? row.lesson.jlptLevel,
          lessonNumber: row.lesson.lessonNumber,
        })
      )
      .map((row) => row.id);
  }

  async assertRecordAccess(
    category: ContentCategory,
    id: number,
    user: AuthUserPayload | null | undefined
  ): Promise<void> {
    const descriptor = await this.findDescriptor(category, id);
    if (descriptor) await this.assertAccess(descriptor, user);
  }

  async assertMockExamAccess(
    key: string,
    user: AuthUserPayload | null | undefined
  ): Promise<void> {
    const numericId = Number(key);
    const template = await this.prisma.mockExamTemplate.findFirst({
      where: {
        OR: [
          { slug: key },
          { level: key.toUpperCase() },
          ...(Number.isSafeInteger(numericId) && numericId > 0
            ? [{ id: numericId }]
            : []),
        ],
      },
      select: { id: true, level: true },
    });
    if (template) {
      await this.assertAccess(
        { category: "mockExam", jlptLevel: template.level },
        user
      );
    }
  }

  async filterLessons<
    T extends { lessonNumber: number; jlptLevel?: string | null },
  >(
    lessons: T[],
    user: AuthUserPayload | null | undefined
  ): Promise<T[]> {
    const snapshot = await this.getSnapshot(user);
    if (snapshot.admin) return lessons;
    return lessons.filter((lesson) =>
      allowsContent(snapshot, {
        category: "exercise",
        lessonNumber: lesson.lessonNumber,
        jlptLevel: lesson.jlptLevel ?? null,
      })
    );
  }

  async filterDescriptors<T>(
    category: ContentCategory,
    items: T[],
    getDescriptor: (item: T) => Omit<ContentDescriptor, "category">,
    user: AuthUserPayload | null | undefined
  ): Promise<T[]> {
    const snapshot = await this.getSnapshot(user);
    if (snapshot.admin) return items;
    return items.filter((item) =>
      allowsContent(snapshot, { category, ...getDescriptor(item) })
    );
  }

  async filterLessonContent<T extends { lessonNumber: number }>(
    category: ContentCategory,
    items: T[],
    user: AuthUserPayload | null | undefined
  ): Promise<T[]> {
    if (!items.length) return items;
    const lessons = await this.prisma.lesson.findMany({
      where: {
        lessonNumber: {
          in: [...new Set(items.map((item) => item.lessonNumber))],
        },
      },
      select: { lessonNumber: true, jlptLevel: true },
    });
    const levels = new Map(
      lessons.map((lesson) => [lesson.lessonNumber, lesson.jlptLevel])
    );
    return this.filterDescriptors(
      category,
      items,
      (item) => ({
        lessonNumber: item.lessonNumber,
        jlptLevel: levels.get(item.lessonNumber),
      }),
      user
    );
  }

  async filterRecords<T extends { id: number }>(
    category: ContentCategory,
    response: T[] | { data: T[]; total?: number; [key: string]: unknown },
    user: AuthUserPayload | null | undefined
  ): Promise<T[] | { data: T[]; total?: number; [key: string]: unknown }> {
    const items = Array.isArray(response) ? response : response.data;
    if (!items.length) return response;

    const snapshot = await this.getSnapshot(user);
    if (snapshot.admin) return response;

    const descriptors = await this.findDescriptors(
      category,
      items.map((item) => item.id)
    );
    const filtered = items.filter((item) => {
      const descriptor = descriptors.get(item.id);
      return descriptor ? allowsContent(snapshot, descriptor) : false;
    });

    if (Array.isArray(response)) return filtered;
    return { ...response, data: filtered };
  }

  private async getSnapshot(
    user: AuthUserPayload | null | undefined
  ): Promise<ContentAccessSnapshot> {
    if (user?.role === Role.ADMIN) {
      return {
        admin: true,
        plan: SubscriptionPlan.PRO,
        maxLesson: Number.MAX_SAFE_INTEGER,
        productSlugs: new Set(),
      };
    }

    if (!user) {
      return {
        admin: false,
        plan: SubscriptionPlan.FREE,
        maxLesson: 10,
        productSlugs: new Set(),
      };
    }

    const [subscription, entitlements] = await Promise.all([
      this.prisma.subscription.findUnique({
        where: { userId: user.id },
        select: { plan: true, status: true },
      }),
      this.prisma.digitalProductEntitlement.findMany({
        where: { userId: user.id, revokedAt: null },
        select: { product: { select: { slug: true } } },
      }),
    ]);

    const entitled =
      subscription?.status === SubscriptionStatus.ACTIVE ||
      subscription?.status === SubscriptionStatus.TRIALING;
    const plan = entitled ? subscription.plan : SubscriptionPlan.FREE;
    const maxLesson =
      plan === SubscriptionPlan.PRO || plan === SubscriptionPlan.PRO_ANNUAL
        ? 50
        : plan === SubscriptionPlan.BASIC
        ? 25
        : 10;

    return {
      admin: false,
      plan,
      maxLesson,
      productSlugs: new Set(entitlements.map(({ product }) => product.slug)),
    };
  }

  private async findDescriptor(
    category: ContentCategory,
    id: number
  ): Promise<ContentDescriptor | null> {
    const descriptors = await this.findDescriptors(category, [id]);
    return descriptors.get(id) ?? null;
  }

  private async findDescriptors(
    category: ContentCategory,
    ids: number[]
  ): Promise<Map<number, ContentDescriptor>> {
    const uniqueIds = [
      ...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0)),
    ];
    if (!uniqueIds.length) return new Map();

    switch (category) {
      case "vocabulary": {
        const rows = await this.prisma.vocabulary.findMany({
          where: { id: { in: uniqueIds } },
          select: {
            id: true,
            jlptLevel: true,
            lesson: { select: { lessonNumber: true, jlptLevel: true } },
            placements: {
              select: {
                lesson: { select: { lessonNumber: true, jlptLevel: true } },
              },
            },
          },
        });
        return new Map(
          rows.map((row) => [
            row.id,
            {
              category,
              jlptLevel: row.jlptLevel ?? row.lesson.jlptLevel,
              lessonNumber: row.lesson.lessonNumber,
              placements: (
                row.placements.length
                  ? row.placements.map((p) => p.lesson)
                  : [row.lesson]
              ).map((lesson) => ({
                lessonNumber: lesson.lessonNumber,
                jlptLevel: row.jlptLevel ?? lesson.jlptLevel,
              })),
            },
          ])
        );
      }
      case "grammar": {
        const rows = await this.prisma.grammar.findMany({
          where: { id: { in: uniqueIds } },
          select: {
            id: true,
            jlptLevel: true,
            lesson: { select: { lessonNumber: true, jlptLevel: true } },
          },
        });
        return new Map(
          rows.map((row) => [
            row.id,
            {
              category,
              jlptLevel: row.jlptLevel ?? row.lesson.jlptLevel,
              lessonNumber: row.lesson.lessonNumber,
            },
          ])
        );
      }
      case "exercise": {
        const rows = await this.prisma.exercise.findMany({
          where: { id: { in: uniqueIds } },
          select: {
            id: true,
            lesson: { select: { lessonNumber: true, jlptLevel: true } },
          },
        });
        return new Map(
          rows.map((row) => [
            row.id,
            {
              category,
              jlptLevel: row.lesson.jlptLevel,
              lessonNumber: row.lesson.lessonNumber,
            },
          ])
        );
      }
      case "kanji": {
        const rows = await this.prisma.kanjiEntry.findMany({
          where: { id: { in: uniqueIds } },
          select: {
            id: true,
            jlptLevel: true,
            lesson: { select: { lessonNumber: true, jlptLevel: true } },
          },
        });
        return new Map(
          rows.map((row) => [
            row.id,
            {
              category,
              jlptLevel: row.jlptLevel ?? row.lesson.jlptLevel,
              lessonNumber: row.lesson.lessonNumber,
            },
          ])
        );
      }
      case "reading": {
        const rows = await this.prisma.readingPassage.findMany({
          where: { id: { in: uniqueIds } },
          select: { id: true, jlptLevel: true },
        });
        return new Map(
          rows.map((row) => [row.id, { category, jlptLevel: row.jlptLevel }])
        );
      }
      case "mockExam": {
        const rows = await this.prisma.mockExamTemplate.findMany({
          where: { id: { in: uniqueIds } },
          select: { id: true, level: true },
        });
        return new Map(
          rows.map((row) => [row.id, { category, jlptLevel: row.level }])
        );
      }
      case "listening":
        return new Map();
    }
  }
}
