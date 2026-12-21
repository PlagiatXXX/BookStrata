import { describe, expect, it } from "vitest";
import {
  classifyIntentSurveySource,
  isKnownBotUserAgent,
} from "./bookIntentSurvey";

describe("bookIntentSurvey", () => {
  describe("classifyIntentSurveySource", () => {
    it("recognizes search engines and keeps hidden referrers separate", () => {
      expect(
        classifyIntentSurveySource("https://www.google.com/search?q=dune"),
      ).toBe("search");
      expect(
        classifyIntentSurveySource("https://yandex.ru/search/?text=dune"),
      ).toBe("search");
      expect(classifyIntentSurveySource(null)).toBe("unknown");
      expect(classifyIntentSurveySource("not a url")).toBe("unknown");
    });

    it("excludes non-search external sources", () => {
      expect(classifyIntentSurveySource("https://t.me/bookstrata")).toBe(
        "excluded",
      );
      expect(classifyIntentSurveySource("https://example.org/article")).toBe(
        "excluded",
      );
    });
  });

  describe("isKnownBotUserAgent", () => {
    it("rejects crawlers and command-line clients", () => {
      expect(
        isKnownBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)"),
      ).toBe(true);
      expect(isKnownBotUserAgent("curl/8.5.0")).toBe(true);
    });

    it("rejects Google Inspection Tool (live-проверка в GSC) и Lighthouse", () => {
      // В UA нет слова «bot» — только Google-InspectionTool, поэтому
      // проверка по /bot/ его пропускала и на скриншоте GSC всплывала модалка.
      expect(
        isKnownBotUserAgent(
          "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36 (compatible; Google-InspectionTool/1.0)",
        ),
      ).toBe(true);
      expect(
        isKnownBotUserAgent(
          "Mozilla/5.0 (Linux; Android 11; moto g power) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse",
        ),
      ).toBe(true);
    });

    it("allows a regular browser", () => {
      expect(
        isKnownBotUserAgent(
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
        ),
      ).toBe(false);
    });
  });

});
