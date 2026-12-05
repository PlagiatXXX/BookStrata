import { HelmetProvider } from "react-helmet-async";
import { AuthProvider } from "@/contexts/AuthContext";
import { AiLibrarianProvider } from "@/contexts/AiLibrarianContext";
import { AnalyticsProvider } from "@/contexts/AnalyticsContext";
import { AmbientProvider } from "@/contexts/ambient/AmbientContext";
import { BookshelfProvider } from "@/contexts/BookshelfContext";
import { PromptProvider } from "@/prompts/PromptProvider";
import type { ReactNode } from "react";

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <HelmetProvider>
      <AuthProvider>
        <BookshelfProvider>
          <AiLibrarianProvider>
            <AnalyticsProvider>
              <PromptProvider>
                <AmbientProvider>{children}</AmbientProvider>
              </PromptProvider>
            </AnalyticsProvider>
          </AiLibrarianProvider>
        </BookshelfProvider>
      </AuthProvider>
    </HelmetProvider>
  );
}
