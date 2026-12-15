import { of } from "rxjs";
import { LessonPaginationDto } from "@app/contracts";
import { VocabulariesController } from "./vocabularies.controller";
import { ContentAccessService } from "./content-access.service";

describe("VocabulariesController", () => {
  it("applies access filtering to the katakana vocabulary list", async () => {
    const result = { data: [{ id: 1 }], total: 1, page: 1, limit: 1 };
    const contentClient = {
      send: jest.fn().mockReturnValue(of(result)),
    };
    const contentAccess = {
      filterRecords: jest.fn().mockResolvedValue(result),
    };
    const controller = new VocabulariesController(
      contentClient as never,
      {} as never,
      contentAccess as unknown as ContentAccessService
    );

    await controller.findAll(
      Object.assign(new LessonPaginationDto(), { script: "katakana" }),
      { user: null }
    );

    expect(contentAccess.filterRecords).toHaveBeenCalledWith(
      "vocabulary",
      result,
      null
    );
  });
});
