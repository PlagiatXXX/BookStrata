import type { IntentSurveySourceGroup } from "@/lib/bookIntentSurvey";

interface BookIntentSurveyProps {
  bookTitle: string;
  sourceGroup: Exclude<IntentSurveySourceGroup, "excluded">;
  onCreateTierList: () => void;
}

/**
 * @deprecated Временная заглушка до Task 5.
 * Опрос визита переведён на немодальную `IntentSurveyCard`, которая
 * показывается через `PromptSurface`/оркестратор промптов.
 */
export function BookIntentSurvey(_props: BookIntentSurveyProps) {
  return null;
}
