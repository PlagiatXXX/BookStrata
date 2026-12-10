import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { WebVitalsTab } from "./WebVitalsTab";
import type { WebVitalsResult } from "@/lib/analyticsApi";

const data: WebVitalsResult = {
  days: 30,
  metrics: [
    {
      name: "LCP",
      samples: 10,
      p50: 1800,
      p75: 2600.4,
      good: 6,
      needsImprovement: 3,
      poor: 1,
    },
    {
      name: "INP",
      samples: 8,
      p50: 120,
      p75: 180,
      good: 7,
      needsImprovement: 1,
      poor: 0,
    },
    {
      name: "CLS",
      samples: 5,
      p50: 0.04,
      p75: 0.023,
      good: 5,
      needsImprovement: 0,
      poor: 0,
    },
  ],
  byDevice: [
    {
      deviceType: "mobile",
      lcpSamples: 5,
      inpSamples: 4,
      clsSamples: 3,
      lcpP75: 3000,
      inpP75: 250,
      clsP75: 0.12,
    },
  ],
  worstPages: [
    { url: "/books/dune", lcpSamples: 8, clsSamples: 3, lcpP75: 3100, inpP75: 210, clsP75: 0.3 },
  ],
};

describe("WebVitalsTab", () => {
  it("показывает p75 метрик, пороги и худшие страницы", () => {
    render(<WebVitalsTab data={data} isLoading={false} />);

    expect(screen.getByText("2.60 с")).toBeInTheDocument(); // LCP p75
    expect(screen.getByText("180 мс")).toBeInTheDocument(); // INP p75
    expect(screen.getByText("0.023")).toBeInTheDocument(); // CLS p75
    expect(screen.getByText("/books/dune")).toBeInTheDocument();
    expect(screen.getByText(/3\.10 с/)).toBeInTheDocument(); // LCP худшей страницы
    expect(screen.getByText(/8 LCP-замеров/)).toBeInTheDocument();
    expect(screen.getByText(/CLS 0\.300/)).toBeInTheDocument();
    expect(screen.getByText("mobile")).toBeInTheDocument();
  });

  it("показывает заглушку, пока нет данных и идёт загрузка", () => {
    render(<WebVitalsTab data={undefined} isLoading={true} />);

    expect(screen.queryByText("2.60 с")).not.toBeInTheDocument();
  });
});
