import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { getExternalNews } from '@/lib/externalNewsApi'
import { ExternalNewsSection } from './ExternalNewsSection'

vi.mock('@/lib/externalNewsApi', () => ({ getExternalNews: vi.fn(async () => []) }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it.each([true, false])('новости за пределами экрана при __PRERENDER__=%s', async prerender => {
  vi.stubGlobal('__PRERENDER__', prerender)
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    disconnect() {}
    unobserve() {}
  })
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <ExternalNewsSection />
    </QueryClientProvider>,
  )
  if (prerender) {
    expect(getExternalNews).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(container.querySelector('[data-loading]')).toBeNull())
  } else {
    expect(getExternalNews).not.toHaveBeenCalled()
    expect(container.querySelector('[data-loading]')).not.toBeNull()
  }
})
