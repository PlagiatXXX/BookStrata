import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Eye, Share2, Swords } from 'lucide-react'
import { getAdminTickets } from '@/lib/readingDnaApi'

const PAGE_SIZE = 20

type ScopeFilter = 'all' | 'guest' | 'user'
type VisibilityFilter = 'all' | 'public' | 'private'

const selectClass =
  'rounded-xl border border-gray-700 bg-gray-800/50 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500/50'

export default function AdminTicketsPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [scope, setScope] = useState<ScopeFilter>('all')
  const [visibility, setVisibility] = useState<VisibilityFilter>('all')
  const [offset, setOffset] = useState(0)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-tickets', search, scope, visibility, offset],
    queryFn: () =>
      getAdminTickets({
        q: search.trim() || undefined,
        scope: scope === 'all' ? undefined : scope,
        visibility: visibility === 'all' ? undefined : visibility,
        limit: PAGE_SIZE,
        offset,
      }),
  })

  const tickets = data?.tickets ?? []
  const total = data?.total ?? 0

  return (
    <div className="min-h-screen bg-[#0f0f1a] py-6 sm:py-10">
      <div className="max-w-5xl mx-auto px-4">
        <button
          onClick={() => navigate('/admin')}
          className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors mb-6 cursor-pointer"
        >
          <ArrowLeft size={20} />
          <span>Назад в админку</span>
        </button>

        <div className="mb-8">
          <h1 className="text-2xl font-bold text-white mb-2 sm:text-3xl">Склад читательских билетов</h1>
          <p className="text-gray-400">
            Все запечатанные билеты, включая гостевые и приватные. Страница непубличная, только для админа.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 mb-8">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setOffset(0)
            }}
            placeholder="Поиск по номеру, имени или архетипу..."
            className="flex-1 min-w-56 rounded-xl border border-gray-700 bg-gray-800/50 px-4 py-2.5 text-sm text-white placeholder:text-gray-500 outline-none focus:border-amber-500/50 transition-colors"
          />
          <select
            value={scope}
            onChange={(e) => {
              setScope(e.target.value as ScopeFilter)
              setOffset(0)
            }}
            className={selectClass}
            aria-label="Тип билета"
          >
            <option value="all">Все билеты</option>
            <option value="guest">Только гостевые</option>
            <option value="user">Только авторизованные</option>
          </select>
          <select
            value={visibility}
            onChange={(e) => {
              setVisibility(e.target.value as VisibilityFilter)
              setOffset(0)
            }}
            className={selectClass}
            aria-label="Публичность"
          >
            <option value="all">Любая публичность</option>
            <option value="public">Только публичные</option>
            <option value="private">Только приватные</option>
          </select>
        </div>

        {isLoading && <p className="text-gray-400">Загрузка билетов...</p>}
        {isError && <p className="text-red-400">Не удалось загрузить билеты.</p>}
        {!isLoading && !isError && tickets.length === 0 && (
          <p className="text-gray-400">Билетов по этим фильтрам не найдено.</p>
        )}

        <div className="flex flex-col gap-3">
          {tickets.map((ticket) => (
            <Link
              key={ticket.ticketNumber}
              to={`/reading-dna?ticket=${ticket.ticketNumber}`}
              className="flex items-center gap-4 rounded-2xl border border-gray-800 bg-gray-900/60 px-4 py-3 hover:border-gray-600 transition-colors"
            >
              {ticket.ticketImageUrl && (
                <img
                  src={ticket.ticketImageUrl}
                  alt=""
                  className="h-14 w-10 shrink-0 rounded-md object-cover"
                  loading="lazy"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-amber-300">{ticket.ticketNumber}</span>
                  {ticket.isGuest ? (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">Гость</span>
                  ) : (
                    <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs text-sky-300">
                      {ticket.ownerUsername ?? 'Пользователь'}
                    </span>
                  )}
                  {ticket.isPublic ? (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">Публичный</span>
                  ) : (
                    <span className="rounded-full bg-gray-700/60 px-2 py-0.5 text-xs text-gray-300">Приватный</span>
                  )}
                </div>
                <p className="mt-1 truncate text-sm text-white">
                  {ticket.customName?.trim() ? ticket.customName : 'Без имени'}
                  <span className="text-gray-500"> · </span>
                  <span className="text-gray-300">{ticket.archetypeName}</span>
                </p>
                {ticket.motto && <p className="truncate text-xs text-gray-500">«{ticket.motto}»</p>}
              </div>
              <div className="hidden shrink-0 flex-col items-end gap-1 text-xs text-gray-400 sm:flex">
                <span>{new Date(ticket.createdAt).toLocaleDateString('ru-RU')}</span>
                <span className="flex items-center gap-3">
                  <span className="flex items-center gap-1"><Eye size={12} /> {ticket.viewsCount}</span>
                  <span className="flex items-center gap-1"><Share2 size={12} /> {ticket.shareCount}</span>
                  <span className="flex items-center gap-1"><Swords size={12} /> {ticket.duelsCount}</span>
                </span>
              </div>
            </Link>
          ))}
        </div>

        {total > PAGE_SIZE && (
          <div className="mt-8 flex items-center justify-between">
            <button
              onClick={() => setOffset((v) => Math.max(0, v - PAGE_SIZE))}
              disabled={offset === 0}
              className="rounded-xl border border-gray-700 bg-gray-800/50 px-4 py-2 text-sm text-white disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              Назад
            </button>
            <span className="text-sm text-gray-400">
              {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} из {total}
            </span>
            <button
              onClick={() => setOffset((v) => v + PAGE_SIZE)}
              disabled={offset + tickets.length >= total}
              className="rounded-xl border border-gray-700 bg-gray-800/50 px-4 py-2 text-sm text-white disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              Вперёд
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
