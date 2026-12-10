import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { describe, expect, it } from "vitest";
import HistoryPage from "./HistoryPage";

describe("HistoryPage: курсор-сердечко (Pointer)", () => {
  it("активен над блоком текста истории, а не над пустым div", () => {
    const { container } = render(
      <HelmetProvider>
        <MemoryRouter>
          <HistoryPage />
        </MemoryRouter>
      </HelmetProvider>,
    );

    // Pointer вешает слушатели и cursor:none на родителя своего служебного div
    const refDivs = [...container.querySelectorAll("div:not([class]):empty")];
    const pointerParent = refDivs
      .map((d) => d.parentElement)
      .find((p) => p?.style.cursor === "none");

    expect(pointerParent).toBeTruthy();
    expect(pointerParent?.textContent).toContain("родился из простой идеи");
  });
});
