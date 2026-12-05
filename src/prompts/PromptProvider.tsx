/* eslint-disable react-refresh/only-export-components -- провайдер и хук оркестратора живут вместе */
import {
  useCallback,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { apiTrackEvent } from "@/lib/analyticsApi";
import { pickNextPrompt } from "./policy";
import { PROMPT_DEFINITIONS } from "./registry";
import {
  readPromptState,
  writePromptState,
  writeSessionPromptState,
} from "./storage";
import { usePromptContext } from "./usePromptContext";
import type { PromptId } from "./types";

interface ActivePrompt {
  id: PromptId;
  instanceId: string;
}

interface PromptOrchestratorValue {
  activePrompt: ActivePrompt | null;
  dismissActive: () => void;
  answerActive: (
    payload?: unknown,
    options?: { keepOpen?: boolean },
  ) => void;
  openNow: (id: PromptId) => void;
}

const PromptOrchestratorContext =
  createContext<PromptOrchestratorValue | null>(null);

export function usePromptOrchestrator(): PromptOrchestratorValue {
  const value = useContext(PromptOrchestratorContext);
  if (!value) {
    throw new Error(
      "usePromptOrchestrator must be used within PromptProvider",
    );
  }
  return value;
}

function createInstanceId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function findDefinition(id: PromptId) {
  return PROMPT_DEFINITIONS.find((def) => def.id === id) ?? null;
}

function baseMeta(
  def: NonNullable<ReturnType<typeof findDefinition>>,
  context: ReturnType<typeof usePromptContext>,
) {
  return {
    promptId: def.id,
    surface: def.variant,
    ...(def.analytics.meta?.(context) ?? {}),
  };
}

export function PromptProvider({ children }: { children: ReactNode }) {
  const context = usePromptContext();
  const [activePrompt, setActivePrompt] = useState<ActivePrompt | null>(null);
  const answeredThisSessionRef = useRef(false);
  const activePathRef = useRef(context.pathname);
  const contextRef = useRef(context);

  useEffect(() => {
    contextRef.current = context;
  }, [context]);

  const closeActive = useCallback(() => {
    answeredThisSessionRef.current = false;
    setActivePrompt(null);
  }, []);

  useEffect(() => {
    if (activePathRef.current === context.pathname) return;
    activePathRef.current = context.pathname;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- промпт закрывается при смене маршрута
    if (activePrompt) closeActive();
  }, [activePrompt, closeActive, context.pathname]);

  useEffect(() => {
    if (activePrompt) return;
    const def = pickNextPrompt(
      PROMPT_DEFINITIONS,
      readPromptState(),
      context,
    );
    if (!def) return;

    const now = Date.now();
    const state = readPromptState();
    const instanceId = createInstanceId();

    writePromptState({
      ...state,
      lastAnyPromptAt: now,
      prompts: {
        ...state.prompts,
        [def.id]: { ...state.prompts[def.id], lastShownAt: now },
      },
    });
    writeSessionPromptState({ shownAt: now, promptId: def.id });
    answeredThisSessionRef.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- оркестратор открывает промпт по триггеру контекста
    setActivePrompt({ id: def.id, instanceId });

    void apiTrackEvent(def.analytics.shown, {
      ...baseMeta(def, context),
      ...(def.id === "intent_survey" ? { surveyInstanceId: instanceId } : {}),
    });
  }, [activePrompt, context]);

  const dismissActive = useCallback(() => {
    if (!activePrompt) return;
    const def = findDefinition(activePrompt.id);
    if (!def) {
      closeActive();
      return;
    }

    if (!answeredThisSessionRef.current) {
      const now = Date.now();
      const state = readPromptState();
      const currentContext = contextRef.current;
      writePromptState({
        ...state,
        prompts: {
          ...state.prompts,
          [def.id]: { ...state.prompts[def.id], dismissedAt: now },
        },
      });
      void apiTrackEvent(def.analytics.dismissed, {
        ...baseMeta(def, currentContext),
        ...(def.id === "intent_survey"
          ? { surveyInstanceId: activePrompt.instanceId }
          : {}),
      });
      def.onDismiss?.(currentContext);
    }
    closeActive();
  }, [activePrompt, closeActive]);

  const answerActive = useCallback((
    payload?: unknown,
    options?: { keepOpen?: boolean },
  ) => {
    if (!activePrompt) return;
    const def = findDefinition(activePrompt.id);
    if (!def) {
      closeActive();
      return;
    }

    const now = Date.now();
    const state = readPromptState();
    const currentContext = contextRef.current;
    writePromptState({
      ...state,
      prompts: {
        ...state.prompts,
        [def.id]: { ...state.prompts[def.id], answeredAt: now },
      },
    });
    answeredThisSessionRef.current = true;
    void apiTrackEvent(def.analytics.answered, {
      ...baseMeta(def, currentContext),
      ...(payload && typeof payload === "object"
        ? (payload as Record<string, unknown>)
        : {}),
      ...(def.id === "intent_survey"
        ? { surveyInstanceId: activePrompt.instanceId }
        : {}),
    });
    def.onAnswer?.(currentContext, payload);
    if (options?.keepOpen === false) closeActive();
  }, [activePrompt, closeActive]);

  const openNow = useCallback((id: PromptId) => {
    if (activePrompt) return;
    const def = findDefinition(id);
    if (!def) return;

    const now = Date.now();
    const state = readPromptState();
    const currentContext = contextRef.current;
    const instanceId = createInstanceId();

    writePromptState({
      ...state,
      lastAnyPromptAt: now,
      prompts: {
        ...state.prompts,
        [id]: { ...state.prompts[id], lastShownAt: now },
      },
    });
    writeSessionPromptState({ shownAt: now, promptId: id });
    answeredThisSessionRef.current = false;
    setActivePrompt({ id, instanceId });

    void apiTrackEvent(def.analytics.shown, baseMeta(def, currentContext));
  }, [activePrompt]);

  const value = useMemo(
    () => ({ activePrompt, dismissActive, answerActive, openNow }),
    [activePrompt, dismissActive, answerActive, openNow],
  );

  return (
    <PromptOrchestratorContext.Provider
      value={value}
    >
      {children}
    </PromptOrchestratorContext.Provider>
  );
}
