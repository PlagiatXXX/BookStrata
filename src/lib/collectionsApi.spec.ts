import { describe, it, expect, vi, beforeEach } from "vitest";

// vi.mock хойстится — фабрика не должна ссылаться на внешние переменные.
// ApiRequestError нужен collectionsApi (импорт), в этом тесте не используется.
vi.mock("./api-client", () => ({
  apiClient: { get: vi.fn() },
  ApiRequestError: class extends Error {},
}));

import { apiClient } from "./api-client";
import { getFeaturedCollections } from "./collectionsApi";

describe("getFeaturedCollections", () => {
  beforeEach(() => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: [] });
  });

  it("запрашивает превью тиров для карточек /rankings", async () => {
    await getFeaturedCollections();
    expect(apiClient.get).toHaveBeenCalledWith("/collections?isFeatured=true&tierPreview=true");
  });
});
