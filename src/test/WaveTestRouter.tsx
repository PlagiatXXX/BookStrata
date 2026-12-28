import { useEffect, useState, type ReactNode } from "react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { installNavigationWave } from "@/ui/navigationWave/routerWave";

export function WaveTestRouter({ children, initialEntry = "/" }: { children: ReactNode; initialEntry?: string }) {
  const [router] = useState(() => createMemoryRouter(
    [{ path: "*", element: children }], { initialEntries: [initialEntry] },
  ));
  useEffect(() => {
    const uninstall = installNavigationWave(router);
    return () => {
      uninstall();
      router.dispose();
    };
  }, [router]);
  return <RouterProvider router={router} />;
}
