// src/pages/BookPage/ContextSources.test.tsx
// Раскрываемая подпись «Источник» / «Источники (2)» (§2.1): закрыта по умолчанию,
// ссылки открываются в новой вкладке и без коммерческих параметров.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ContextSources } from "./ContextSources";

const one = [
  { title: "Эксмо, фрагмент", url: "https://cdn.eksmo.ru/a.pdf", place: "с. 7" },
];
const two = [
  ...one,
  { title: "Интервью автора", url: "https://example.com/interview" },
];

describe("ContextSources", () => {
  it("без источников ничего не рендерит", () => {
    const { container } = render(<ContextSources sources={[]} />);
    expect(container.firstChild).toBeNull();

    const { container: empty } = render(<ContextSources />);
    expect(empty.firstChild).toBeNull();
  });

  it("один источник — подпись «Источник», список закрыт", () => {
    render(<ContextSources sources={one} />);

    const button = screen.getByRole("button", { name: /Источник/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("раскрывает источники со ссылками в новой вкладке", async () => {
    const user = userEvent.setup();
    render(<ContextSources sources={two} />);

    await user.click(screen.getByRole("button", { name: "Источники (2)" }));

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "https://cdn.eksmo.ru/a.pdf");
    expect(links[0]).toHaveAttribute("target", "_blank");
    expect(links[0].getAttribute("rel")).toContain("noopener");
    expect(links[0].getAttribute("rel")).toContain("nofollow");
    expect(links[0]).toHaveTextContent("Эксмо, фрагмент · с. 7");
    expect(links[1]).toHaveTextContent("Интервью автора");
  });

  it("источник без названия или ссылки не показывается", () => {
    render(
      <ContextSources
        sources={[{ title: " ", url: "https://example.com" }, ...one]}
      />,
    );
    expect(screen.getByRole("button", { name: "Источник" })).toBeInTheDocument();
  });
});
