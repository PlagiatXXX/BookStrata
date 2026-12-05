import type { ReactNode } from "react";
import { usePromptOrchestrator } from "./PromptProvider";
import type { PromptId } from "./types";

export function PromptInlineSlot({
  id,
  children,
}: {
  id: PromptId;
  children: ReactNode;
}) {
  const { activePrompt } = usePromptOrchestrator();
  if (activePrompt?.id !== id) return null;
  return <>{children}</>;
}
