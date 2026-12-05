import { lazy, Suspense } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { sendFeedback } from "@/lib/feedbackApi";
import { usePromptOrchestrator } from "./PromptProvider";

const FeedbackModal = lazy(() =>
  import("@/components/FeedbackModal").then((m) => ({
    default: m.FeedbackModal,
  })),
);
const DnaWelcomeModal = lazy(() =>
  import("@/components/DnaWelcomeModal").then((m) => ({
    default: m.DnaWelcomeModal,
  })),
);

export function PromptSurface() {
  const { activePrompt, dismissActive, answerActive } = usePromptOrchestrator();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  if (!activePrompt) return null;

  if (activePrompt.id === "site_feedback") {
    return (
      <Suspense fallback={null}>
        <FeedbackModal
          isOpen
          onDismiss={dismissActive}
          onSubmit={async (input) => {
            await sendFeedback({
              type: "survey",
              rating: input.rating,
              message: input.message,
              pageUrl: pathname,
            });
            answerActive({
              rating: input.rating,
              hasMessage: Boolean(input.message?.trim()),
              length: input.message?.trim().length ?? 0,
            });
          }}
        />
      </Suspense>
    );
  }

  if (activePrompt.id === "dna_welcome") {
    return (
      <Suspense fallback={null}>
        <DnaWelcomeModal
          isOpen
          onDismiss={dismissActive}
          onAccept={() => {
            answerActive(undefined, { keepOpen: false });
            navigate("/reading-dna?tab=test");
          }}
        />
      </Suspense>
    );
  }

  return null;
}
