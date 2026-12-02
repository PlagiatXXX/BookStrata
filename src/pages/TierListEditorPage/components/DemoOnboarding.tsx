import { useEffect } from "react"
import { motion, AnimatePresence } from "motion/react"
import { X } from "lucide-react"

interface DemoOnboardingProps {
  step: 0 | 1
  onNext: () => void
  onSkip: () => void
  /** Названия тиров текущего тир-листа (по порядку) — для динамического текста шага 2 */
  tierNames?: string[]
}

const STEP_TARGETS = ["unranked", "tiers"] as const

const STEPS = [
  {
    icon: "📚",
    title: "Вот твои книги",
    description:
      "Перетащи знакомые книги из стопки ниже на полки или добавь свои через кнопку поиска.",
  },
  {
    icon: "🏆",
    title: "Готово за минуту",
    description:
      "Расставь хотя бы 3 книги по полкам — и нажми «Экспорт» для картинки или «Сохранить», чтобы получить ссылку.",
  },
] as const

export function DemoOnboarding({ step, onNext, onSkip, tierNames }: DemoOnboardingProps) {
  // При смене шага плавно скроллим к подсвечиваемой области
  useEffect(() => {
    const target = STEP_TARGETS[step]
    if (!target) return
    const el = document.querySelector(`[data-onboarding-target="${target}"]`)
    if (el) {
      // Откладываем на следующий кадр: AppShell делает window.scrollTo(0, 0) при смене роута
      const rafId = requestAnimationFrame(() => {
        el.scrollIntoView({ behavior: "smooth", block: "center" })
      })
      return () => cancelAnimationFrame(rafId)
    }
  }, [step])

  const current = STEPS[step]
  const isLast = step === STEPS.length - 1

  const step2Description =
    tierNames && tierNames.length >= 2
      ? `Расставь хотя бы 3 книги по полкам — от «${tierNames[0]}» до «${tierNames[tierNames.length - 1]}» — и нажми «Экспорт» для картинки или «Сохранить», чтобы получить ссылку.`
      : current.description
  const description = step === 1 ? step2Description : current.description

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={step}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-x-0 top-22 z-60 flex justify-center px-3 pointer-events-none md:top-auto md:bottom-6 md:left-6 md:right-auto md:justify-start md:px-0"
      >
        <div
          role="region"
          aria-label={`Подсказка ${step + 1} из ${STEPS.length}: ${current.title}`}
          className="relative pointer-events-auto w-full max-w-sm
                     bg-(--theme-surface) border-2 border-(--theme-accent-primary) text-(--theme-text)
                     shadow-[4px_4px_0_0_var(--theme-accent-primary)]
                     p-4 sm:p-5 rounded-none"
        >
          <button
            onClick={onSkip}
            className="absolute top-3 right-3 text-(--theme-text-muted) hover:text-(--theme-text)
                       transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--theme-focus)"
            aria-label="Пропустить обучение"
            type="button"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-2.5 mb-2 pr-6">
            <span className="text-xl" role="img" aria-hidden="true">
              {current.icon}
            </span>
            <h2 className="text-base font-bold text-(--theme-accent-primary)">{current.title}</h2>
          </div>

          <p className="text-xs sm:text-sm text-(--theme-text-muted) leading-relaxed mb-4">
            {description}
          </p>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex gap-1.5">
                {STEPS.map((_, i) => (
                  <div
                    key={i}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      i === step
                        ? "w-6 bg-(--theme-accent-primary)"
                        : "w-3 bg-(--theme-accent-primary)/40"
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] text-(--theme-text-muted)">
                {step + 1}/{STEPS.length}
              </span>
            </div>

            <button
              onClick={onNext}
              className="px-4 py-2 text-xs sm:text-sm font-bold text-(--theme-on-accent) bg-(--theme-accent-primary)
                         border-2 border-(--theme-accent-primary)
                         shadow-[2px_2px_0_0_rgba(0,0,0,0.8)]
                         hover:shadow-[1px_1px_0_0_rgba(0,0,0,0.8)]
                         hover:translate-x-px hover:translate-y-px
                         active:shadow-none active:translate-x-0.5 active:translate-y-0.5
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--theme-focus)
                         transition-all duration-100 cursor-pointer"
              type="button"
            >
              {isLast ? "Понятно, начать!" : "Далее"}
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
