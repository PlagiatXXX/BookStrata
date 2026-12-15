import { useCallback, useState } from "react"
import type { TierListData } from "@/types"
import { DEMO_DATA_VERSION } from "../_initialData"

const DEMO_STORAGE_KEY = "bookstrata_demo_tierlist"
export const DEMO_THEME_STORAGE_KEY = "bookstrata_demo_theme"
export const DEMO_DEFAULT_THEME = "autumn-rain"

interface DemoStore {
  version: number
  data: TierListData
}

export interface UseDemoStorageResult {
  /** Загрузить демо-черновик из localStorage (null если версия устарела) */
  loadDemo: () => TierListData | null
  /** Сохранить текущее состояние в localStorage */
  saveDemo: (data: TierListData) => void
  /** Очистить демо-черновик после успешного сохранения на сервер */
  clearDemo: () => void
  /** Получить сохранённую тему демо-режима (по умолчанию "autumn-rain") */
  getDemoTheme: () => string
  /** Сохранить выбранную тему демо-режима в localStorage */
  saveDemoTheme: (theme: string) => void
  /** Есть ли сохранённый черновик актуальной версии */
  hasDraft: boolean
}

export function useDemoStorage(yearReview = false): UseDemoStorageResult {
  const suffix = yearReview ? ':year-2026' : ''
  const draftKey = DEMO_STORAGE_KEY + suffix
  const themeKey = DEMO_THEME_STORAGE_KEY + suffix
  const defaultTheme = yearReview ? 'winter-frost' : DEMO_DEFAULT_THEME
  const [hasDraft, setHasDraft] = useState(() => {
    try {
      const raw = localStorage.getItem(draftKey)
      if (!raw) return false
      const store = JSON.parse(raw) as DemoStore
      return store.version === DEMO_DATA_VERSION
    } catch {
      return false
    }
  })

  const loadDemo = useCallback((): TierListData | null => {
    try {
      const raw = localStorage.getItem(draftKey)
      if (!raw) return null
      const store = JSON.parse(raw) as DemoStore
      if (store.version !== DEMO_DATA_VERSION) {
        localStorage.removeItem(draftKey)
        return null
      }
      return store.data as TierListData
    } catch {
      return null
    }
  }, [draftKey])

  const saveDemo = useCallback((data: TierListData) => {
    try {
      const store: DemoStore = { version: DEMO_DATA_VERSION, data }
      localStorage.setItem(draftKey, JSON.stringify(store))
      setHasDraft(true)
    } catch {
      // localStorage может быть переполнен — игнорируем
    }
  }, [draftKey])

  const getDemoTheme = useCallback((): string => {
    try {
      return localStorage.getItem(themeKey) || defaultTheme
    } catch {
      return defaultTheme
    }
  }, [themeKey, defaultTheme])

  const saveDemoTheme = useCallback((theme: string) => {
    try {
      localStorage.setItem(themeKey, theme)
    } catch {
      // ignore
    }
  }, [themeKey])

  const clearDemo = useCallback(() => {
    try {
      localStorage.removeItem(draftKey)
      localStorage.removeItem(themeKey)
      setHasDraft(false)
    } catch {
      // ignore
    }
  }, [draftKey, themeKey])

  return { loadDemo, saveDemo, clearDemo, getDemoTheme, saveDemoTheme, hasDraft }
}
