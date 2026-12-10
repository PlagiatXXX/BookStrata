import { describe, expect, it } from "vitest";
import {
  BOOK_MOODS,
  CHRISTMAS_COLLECTION_SLUG,
  MOOD_LABELS,
  getBookMoods,
  matchesMood,
} from "./christmasMoods";

const EXPECTED_SLUGS = [
  "rozhdestvenskaya-pesn-v-proze-charlz-dikkens",
  "medved-i-solovey-ketrin-arden",
  "novyy-god-s-asey-lavrinovich",
  "duh-rozhdestva-bk-borison",
  "spasti-rozhdestvo-lyusi-skour",
  "zagrobnaya-zhizn-holli-cheyz-sintiya-hend",
  "snezhnaya-devochka-eovin-ayvi",
  "rozhdestvenskiy-knizhnyy-magazin-dzhenni-kolgan",
  "ferma-lavlayt-b-k-borison",
  "motiv-omely-hloya-lieze",
  "odin-den-v-dekabre-dzhozi-silver",
  "polnoch-v-rozhdestvenskom-knizhnom-magazine-dzhenni-kolgan",
  "pust-idet-sneg-dzhon-grin-morin-dzhonson-loren-mirakl",
  "v-prazdnichnom-vostorge-kristina-loren",
  "rozhdestvenskiy-obmen-meggi-noks",
];

describe("christmasMoods", () => {
  it("покрывает все 15 книг рождественской подборки", () => {
    expect(CHRISTMAS_COLLECTION_SLUG).toContain("rozhdestvenskih-knig");
    for (const slug of EXPECTED_SLUGS) {
      expect(getBookMoods(slug).length, slug).toBeGreaterThan(0);
    }
    expect(Object.keys(BOOK_MOODS)).toHaveLength(15);
  });

  it("каждое настроение встречается хотя бы у одной книги", () => {
    const all = Object.values(BOOK_MOODS).flat();
    for (const mood of Object.keys(MOOD_LABELS) as Array<keyof typeof MOOD_LABELS>) {
      expect(all, mood).toContain(mood);
    }
  });

  it("«Классика» — только Диккенс", () => {
    const classic = EXPECTED_SLUGS.filter((s) => matchesMood(s, "classic"));
    expect(classic).toEqual(["rozhdestvenskaya-pesn-v-proze-charlz-dikkens"]);
  });

  it("matchesMood: «all» подходит всем, неизвестный slug — никому, кроме «all»", () => {
    expect(matchesMood("rozhdestvenskaya-pesn-v-proze-charlz-dikkens", "all")).toBe(true);
    expect(matchesMood("nezvestnaya-kniga", "all")).toBe(true);
    expect(matchesMood("nezvestnaya-kniga", "cozy")).toBe(false);
    expect(matchesMood(undefined, "cozy")).toBe(false);
    expect(getBookMoods(undefined)).toEqual([]);
  });
});
