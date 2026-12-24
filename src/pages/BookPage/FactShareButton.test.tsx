// src/pages/BookPage/FactShareButton.test.tsx
// «Поделиться фактом» (§9.3): копирует прямую ссылку с якорем факта,
// подтверждает действие и учитывается в аналитике.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FactShareButton } from "./FactShareButton";
import { buildFactUrl, factAnchor } from "./factLinks";

const trackEvent = vi.fn();
vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: (...args: unknown[]) => trackEvent(...args),
}));

const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };

beforeEach(() => {
  trackEvent.mockClear();
  clipboard.writeText.mockClear();
  Object.defineProperty(navigator, "clipboard", {
    value: clipboard,
    configurable: true,
  });
});

describe("factLinks", () => {
  it("строит якорь и абсолютную ссылку на факт", () => {
    expect(factAnchor(3)).toBe("fact-3");
    expect(buildFactUrl("fact-3")).toBe(
      `${window.location.origin}${window.location.pathname}#fact-3`,
    );
  });
});

describe("FactShareButton", () => {
  it("копирует ссылку на конкретный факт и сообщает об этом", async () => {
    render(<FactShareButton factNumber={3} anchorId="fact-3" />);

    fireEvent.click(
      screen.getByRole("button", { name: "Поделиться фактом 3" }),
    );

    await waitFor(() =>
      expect(clipboard.writeText).toHaveBeenCalledWith(
        expect.stringMatching(/#fact-3$/),
      ),
    );
    expect(await screen.findByText("Ссылка скопирована")).toBeInTheDocument();
    expect(trackEvent).toHaveBeenCalledWith("fact_share_clicked", {
      fact: 3,
      method: "copy",
    });
  });

  it("в комикс-варианте кнопка тоже доступна по имени", () => {
    render(
      <FactShareButton factNumber={1} anchorId="fact-1" variant="comic" />,
    );
    expect(
      screen.getByRole("button", { name: "Поделиться фактом 1" }),
    ).toBeInTheDocument();
  });
});
