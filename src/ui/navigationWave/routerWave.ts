import { resolvePath, type createBrowserRouter, type To } from "react-router-dom";
import { startWave } from "./wave";

type Router = ReturnType<typeof createBrowserRouter>;
type Options = Parameters<Router["navigate"]>[1];

/** Link и useNavigate сходятся здесь, уже после пользовательских onClick. */
export function installNavigationWave(router: Router) {
  const navigate = router.navigate;
  let click: MouseEvent | undefined;
  let revision = 0;

  function remember(event: MouseEvent) {
    // Сам Link вызовет preventDefault до navigate. Здесь событие ещё исходное.
    click = event.defaultPrevented ? undefined : event;
    // stopPropagation может не пустить событие обратно до document.
    window.setTimeout(() => { if (click === event) click = undefined; }, 0);
  }

  document.addEventListener("click", remember, true);
  router.navigate = (to: To | number | null, options?: Options) => {
    const current = ++revision;
    const event = click;
    click = undefined;
    if (typeof to === "number") return navigate(to);
    // Не связываем с кликом последующий эффект, таймер или редирект.
    if (!event?.eventPhase || !to || options?.viewTransition || (options && "formMethod" in options)) {
      return navigate(to, options);
    }
    const { pathname } = router.state.location;
    if (resolvePath(to, pathname).pathname === pathname) return navigate(to, options);

    return new Promise<void>(resolve => {
      const go = () => {
        // Браузер вызывает update даже после skipTransition().
        if (current !== revision) {
          resolve();
          return false;
        }
        resolve(navigate(to, { ...options, flushSync: true }));
        // useBlocker синхронно открывает подтверждение вместо смены пути.
        return !Array.from(router.state.blockers.values()).some(blocker => blocker.state === "blocked");
      };
      if (!startWave(event, go, resolve)) resolve(navigate(to, options));
    });
  };

  return () => {
    revision++;
    document.removeEventListener("click", remember, true);
    router.navigate = navigate;
  };
}
