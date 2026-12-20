import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, fireEvent, act } from "@testing-library/react";
import { sileo } from "sileo";

const editorLayoutApiMocks = vi.hoisted(() => ({ updateTierListDescription: vi.fn() }));
vi.mock("@/lib/tierListApi", async () => {
  const actual = await vi.importActual<typeof import("@/lib/tierListApi")>("@/lib/tierListApi");
  return { ...actual, updateTierListDescription: editorLayoutApiMocks.updateTierListDescription };
});
vi.mock("sileo", () => ({ sileo: { error: vi.fn() } }));

// Мокаем DashboardLayout для проверки переданных в него пропсов
vi.mock("@/layouts/DashboardLayout/DashboardLayout", () => ({
  DashboardLayout: ({
    children,
    contentTopPadding,
  }: {
    children: React.ReactNode;
    contentTopPadding?: string;
  }) => (
    <div data-testid="mock-dashboard-layout" data-content-top-padding={contentTopPadding}>
      {children}
    </div>
  ),
}));

vi.mock("./EditorHeader", () => ({
  EditorHeader: () => <div data-testid="mock-editor-header" />,
}));

vi.mock("./TierListCoverEditor", () => ({
  TierListCoverEditor: () => <div data-testid="mock-cover-editor" />,
}));

vi.mock("./ThemePicker", () => ({
  ThemePicker: ({ effectsEnabled, onToggleEffects, currentTheme }: any) => (
    <div
      data-testid="mock-theme-picker"
      data-effects-enabled={String(effectsEnabled)}
      data-theme={currentTheme}
    >
      <button
        type="button"
        data-testid="mock-toggle-effects"
        onClick={() => onToggleEffects?.(!effectsEnabled)}
      >
        Toggle
      </button>
    </div>
  ),
}));

vi.mock("@/themes/decor/seasonal/SeasonalAtmosphere", () => ({
  SeasonalAtmosphere: ({ theme, effectsEnabled }: any) => (
    <div
      data-testid="mock-seasonal-atmosphere"
      data-theme={theme}
      data-effects-enabled={String(effectsEnabled)}
    />
  ),
}));

vi.mock("@/components/SEO/Breadcrumbs", () => ({
  Breadcrumbs: () => <div data-testid="mock-breadcrumbs" />,
}));

import { EditorLayout } from "./EditorLayout";

const baseProps = {
  activeItem: null,
  onDragStart: vi.fn(),
  onDragOver: vi.fn(),
  onDragEnd: vi.fn(),
  onDragCancel: vi.fn(),
  headerProps: {
    title: "Тестовый тир-лист",
    isReadOnly: true,
  } as any,
  onMyRatingsClick: vi.fn(),
  isReadOnly: true,
  booksCount: 0,
};

describe("EditorLayout — верхний отступ и фон темы", () => {
  it("передаёт contentTopPadding='pt-0' в DashboardLayout, чтобы не было полосы цвета сайта", () => {
    const { getByTestId } = render(
      <EditorLayout {...baseProps}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const layout = getByTestId("mock-dashboard-layout");
    expect(layout.getAttribute("data-content-top-padding")).toBe("pt-0");
  });

  it("в режиме просмотра (isReadOnly) задаёт pt-24 на neo-brutalist-editor", () => {
    const { container } = render(
      <EditorLayout {...baseProps} isReadOnly={true}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const main = container.querySelector(".neo-brutalist-editor");
    expect(main).not.toBeNull();
    expect(main?.className).toContain("pt-24");
    expect(main?.className).not.toContain("pt-1");
  });

  it("в режиме редактирования (isReadOnly=false) задаёт pt-28 на neo-brutalist-editor", () => {
    const { container } = render(
      <EditorLayout {...baseProps} isReadOnly={false}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const main = container.querySelector(".neo-brutalist-editor");
    expect(main).not.toBeNull();
    expect(main?.className).toContain("pt-28");
  });

  it("в стрим-режиме (isStreamMode=true) использует компактный отступ без зазора под шапку", () => {
    const { container } = render(
      <EditorLayout {...baseProps} isReadOnly={true} isStreamMode={true}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const main = container.querySelector(".neo-brutalist-editor");
    expect(main).not.toBeNull();
    expect(main?.className).toContain("pt-1");
    expect(main?.className).not.toContain("pt-24");
  });
});

describe("EditorLayout — сезонная атмосфера и ThemePicker", () => {
  it("рендерит SeasonalAtmosphere с переданной темой", () => {
    const { getByTestId } = render(
      <EditorLayout {...baseProps} theme="autumn-leaves">
        <div>Контент</div>
      </EditorLayout>,
    );

    const atmosphere = getByTestId("mock-seasonal-atmosphere");
    expect(atmosphere).toBeInTheDocument();
    expect(atmosphere.getAttribute("data-theme")).toBe("autumn-leaves");
    expect(atmosphere.getAttribute("data-effects-enabled")).toBe("true");
  });

  it("передаёт effectsEnabled и onToggleEffects в ThemePicker и реагирует на событие", () => {
    const { getByTestId } = render(
      <EditorLayout
        {...baseProps}
        isReadOnly={false}
        tierListId="tl-1"
        theme="winter-frost"
      >
        <div>Контент</div>
      </EditorLayout>,
    );

    const themePicker = getByTestId("mock-theme-picker");
    expect(themePicker.getAttribute("data-effects-enabled")).toBe("true");

    // Переключаем через кнопку в пикере
    const toggleBtn = getByTestId("mock-toggle-effects");
    act(() => {
      fireEvent.click(toggleBtn);
    });

    expect(themePicker.getAttribute("data-effects-enabled")).toBe("false");
    const atmosphere = getByTestId("mock-seasonal-atmosphere");
    expect(atmosphere.getAttribute("data-effects-enabled")).toBe("false");
  });

  it("синхронизирует effectsEnabled при получении события seasonal-effects-toggle", () => {
    const { getByTestId } = render(
      <EditorLayout {...baseProps} theme="winter-frost">
        <div>Контент</div>
      </EditorLayout>,
    );

    const atmosphere = getByTestId("mock-seasonal-atmosphere");
    expect(atmosphere.getAttribute("data-effects-enabled")).toBe("true");

    act(() => {
      window.dispatchEvent(
        new CustomEvent("seasonal-effects-toggle", {
          detail: { enabled: false },
        }),
      );
    });

    expect(atmosphere.getAttribute("data-effects-enabled")).toBe("false");
  });
});

describe("EditorLayout — сворачивание панели оформления на мобильном", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const setViewport = (width: number) => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: width,
    });
  };

  it("на мобильной ширине (< 1024px) при 0 книгах панель обложки и темы свёрнута по умолчанию", () => {
    setViewport(390);
    const { getByRole } = render(
      <EditorLayout {...baseProps} isReadOnly={false} booksCount={0}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const toggle = getByRole("button", { name: "Развернуть панель обложки и темы" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("на мобильной ширине при наличии книг (> 0) панель развёрнута по умолчанию", () => {
    setViewport(390);
    const { getByRole } = render(
      <EditorLayout {...baseProps} isReadOnly={false} booksCount={3}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const toggle = getByRole("button", { name: "Свернуть панель обложки и темы" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("на мобильной ширине в демо-режиме панель свёрнута даже с демо-книгами", () => {
    setViewport(390);
    const { getByRole } = render(
      <EditorLayout {...baseProps} isReadOnly={false} isDemo booksCount={8}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const toggle = getByRole("button", { name: "Развернуть панель обложки и темы" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("Оформление и описание");
  });

  it.each([390, 1280])('новый список при ширине %i начинается со свёрнутой панели', (width) => {
    setViewport(width);
    localStorage.setItem('tier-editor-top-collapsed', 'false');
    const { getByRole } = render(
      <EditorLayout {...baseProps} tierListId="new" isReadOnly={false} booksCount={8}>
        <div>Контент</div>
      </EditorLayout>,
    );
    const toggle = getByRole('button', { name: 'Развернуть панель обложки и темы' });
    expect(localStorage.getItem('tier-editor-top-collapsed')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  it("при создании с серверным ID панель свёрнута", () => {
    setViewport(1280);
    const { getByRole } = render(
      <EditorLayout {...baseProps} tierListId="tl-1" justCreated isReadOnly={false} booksCount={8}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const toggle = getByRole("button", { name: "Развернуть панель обложки и темы" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("на десктопе (>= 1024px) даже при 0 книгах панель развёрнута по умолчанию", () => {
    setViewport(1280);
    const { getByRole } = render(
      <EditorLayout {...baseProps} isReadOnly={false} booksCount={0}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const toggle = getByRole("button", { name: "Свернуть панель обложки и темы" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent("Свернуть оформление");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("Оформление и описание");
  });

  it("восстанавливает свёрнутую панель из localStorage (переживает перезагрузку)", () => {
    localStorage.clear();
    setViewport(1280);
    localStorage.setItem("tier-editor-top-collapsed", "true");
    const { getByRole } = render(
      <EditorLayout {...baseProps} isReadOnly={false} booksCount={3}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const toggle = getByRole("button", { name: "Развернуть панель обложки и темы" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("Оформление и описание");
  });

  it("сохранённое развёрнутое состояние приоритетнее мобильного дефолта", () => {
    localStorage.clear();
    setViewport(390);
    localStorage.setItem("tier-editor-top-collapsed", "false");
    const { getByRole } = render(
      <EditorLayout {...baseProps} isReadOnly={false} booksCount={0}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const toggle = getByRole("button", { name: "Свернуть панель обложки и темы" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("не отправляет описание на сервер до создания нового списка", async () => {
    editorLayoutApiMocks.updateTierListDescription.mockClear();
    const { container } = render(
      <EditorLayout {...baseProps} isReadOnly={false} tierListId="new" description="Черновик" onDescriptionChange={vi.fn()}>
        <div>Контент</div>
      </EditorLayout>,
    );
    const textarea = container.querySelector("textarea");
    expect(textarea).not.toBeNull();
    await act(async () => { fireEvent.blur(textarea!); });
    expect(editorLayoutApiMocks.updateTierListDescription).not.toHaveBeenCalled();
  });

  it("сохраняет пустое описание как null и показывает ошибку при отказе API", async () => {
    editorLayoutApiMocks.updateTierListDescription.mockRejectedValueOnce(new Error("offline"));
    const { container } = render(
      <EditorLayout {...baseProps} isReadOnly={false} tierListId="123" description="" onDescriptionChange={vi.fn()}>
        <div>Контент</div>
      </EditorLayout>,
    );
    const textarea = container.querySelector("textarea");
    expect(textarea).not.toBeNull();
    await act(async () => {
      fireEvent.blur(textarea!);
      await Promise.resolve();
    });
    expect(editorLayoutApiMocks.updateTierListDescription).toHaveBeenCalledWith("123", null);
    expect(sileo.error).toHaveBeenCalledWith(expect.objectContaining({ title: "Описание не сохранено" }));
  });

  it("записывает состояние в localStorage при клике на кнопку", () => {
    localStorage.clear();
    setViewport(1280);
    const { getByRole } = render(
      <EditorLayout {...baseProps} isReadOnly={false} booksCount={3}>
        <div>Контент</div>
      </EditorLayout>,
    );

    const toggle = getByRole("button", { name: "Свернуть панель обложки и темы" });
    fireEvent.click(toggle);
    expect(localStorage.getItem("tier-editor-top-collapsed")).toBe("true");

    fireEvent.click(toggle);
    expect(localStorage.getItem("tier-editor-top-collapsed")).toBe("false");
  });
});
