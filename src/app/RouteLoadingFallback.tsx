/**
 * Fallback для Suspense при загрузке чанка страницы.
 * Визуально повторяет статичный #root-loader из index.html,
 * чтобы смена статичного лоадера на React-fallback была незаметной.
 */
export function RouteLoadingFallback() {
  return (
    <div
      role="status"
      className="flex min-h-screen flex-col items-center justify-center bg-[#0b1620] p-4 font-[system-ui,sans-serif] text-[#94a3b8]"
    >
      <div className="mb-6 text-[clamp(2rem,5vw,3.5rem)] font-extrabold tracking-[-0.03em] text-[#d94f2b]">
        BookStrata
      </div>
      <div
        aria-hidden="true"
        className="h-7 w-7 animate-spin rounded-full border-[3px] border-[rgba(217,79,43,0.2)] border-t-[#d94f2b]"
        style={{ animationDuration: "0.8s" }}
      />
      <div className="mt-3 animate-pulse text-[0.8125rem]">Загрузка...</div>
    </div>
  );
}
