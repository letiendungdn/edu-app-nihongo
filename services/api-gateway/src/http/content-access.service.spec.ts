import { SubscriptionPlan } from "@prisma/client";
import { allowsContent } from "./content-access.service";

describe("content access policy", () => {
  it("allows guests only the free lesson range", () => {
    const guest = {
      admin: false,
      plan: SubscriptionPlan.FREE,
      maxLesson: 10,
      productSlugs: new Set<string>(),
    };

    expect(
      allowsContent(guest, { category: "vocabulary", lessonNumber: 10 })
    ).toBe(true);
    expect(
      allowsContent(guest, { category: "vocabulary", lessonNumber: 11 })
    ).toBe(false);
    expect(allowsContent(guest, { category: "reading", jlptLevel: "N5" })).toBe(
      false
    );
  });

  it("applies the seeded plan matrix and exact purchased-book scope", () => {
    const basic = {
      admin: false,
      plan: SubscriptionPlan.BASIC,
      maxLesson: 25,
      productSlugs: new Set(["jlpt-n3-tuvung"]),
    };

    expect(allowsContent(basic, { category: "kanji", jlptLevel: "N4" })).toBe(
      true
    );
    expect(
      allowsContent(basic, { category: "mockExam", jlptLevel: "N4" })
    ).toBe(true);
    expect(allowsContent(basic, { category: "reading", jlptLevel: "N4" })).toBe(
      false
    );
    expect(
      allowsContent(basic, { category: "vocabulary", jlptLevel: "N3" })
    ).toBe(true);
    expect(allowsContent(basic, { category: "grammar", jlptLevel: "N3" })).toBe(
      false
    );
  });

  it("gives admins full access and Pro access to all supported levels", () => {
    expect(
      allowsContent(
        {
          admin: true,
          plan: SubscriptionPlan.FREE,
          maxLesson: 10,
          productSlugs: new Set(),
        },
        { category: "mockExam", jlptLevel: "N1" }
      )
    ).toBe(true);
    expect(
      allowsContent(
        {
          admin: false,
          plan: SubscriptionPlan.PRO_ANNUAL,
          maxLesson: 50,
          productSlugs: new Set(),
        },
        { category: "reading", jlptLevel: "N1" }
      )
    ).toBe(true);
  });
});
