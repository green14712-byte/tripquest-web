'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useTranslations, useLocale, useFormatter } from 'next-intl'

import { API_BASE_URL } from '../../lib/api'

type User = {
  id: number
  email: string
  nickname: string | null
  role: 'USER' | 'INSTITUTION' | 'ADMIN'
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED'
  institutionId: number | null
  googleConnected: boolean
}

type BadgeShape =
  | 'CIRCLE'
  | 'TRIANGLE'
  | 'DIAMOND'
  | 'PENTAGON'
  | 'HEXAGON'
  | 'SHIELD'

type BadgeCenterType = 'IMAGE' | 'ICON'

type ContentLocale = 'ko' | 'en' | 'ja' | 'zh-CN'

type SortKey = 'COMPLETED_AT' | 'DIFFICULTY' | 'SHAPE'

type SortDirection = 'ASC' | 'DESC'

type PageError = 'userLoadFailed' | 'badgeLoadFailed' | 'loadError' | ''

type UserBadgeItem = {
  id: number
  challengeId: number
  badgeVersionId: number
  completedAt: string
  issuedAt: string

  challenge: {
    id: number
    title: string
    originalTitle?: string
    status: string
  }

  badge: {
    id: number
    version: number
    missionCount: number
    shape: BadgeShape
    difficulty: number
    borderColor: string
    centerType: BadgeCenterType
    hasCenterImage: boolean
    centerImageUrl: string | null
    imageScale: number
    imagePositionX: number
    imagePositionY: number
    icon: string | null

    /*
     * 현재 선택 언어의 표시용 이름과 설명
     */
    name: string
    description: string | null

    /*
     * 실제 획득한 BadgeVersion의 한국어 원본
     */
    originalName?: string
    originalDescription?: string | null

    locale?: ContentLocale

    hasTranslatedName?: boolean
    hasTranslatedDescription?: boolean

    createdAt: string

    ownershipCount: number
    participantCount: number
    ownershipRate: number
    isCurrentVersion: boolean
  }
}

type UserBadgesResponse = {
  message?: string
  restoredBadgeCount?: number
  badges?: UserBadgeItem[]
}

const BADGE_SHAPE_ORDER: Record<BadgeShape, number> = {
  CIRCLE: 1,
  TRIANGLE: 2,
  DIAMOND: 3,
  PENTAGON: 4,
  HEXAGON: 5,
  SHIELD: 6,
}

const DETAIL_CARD_CLASS = 'rounded-2xl bg-slate-50 p-4'

const DETAIL_LABEL_CLASS = 'text-xs font-bold text-slate-400'

const DETAIL_VALUE_CLASS = 'mt-2 wrap-break-word font-bold text-slate-900'

/*
 * 한국어 원본 이름 병기 여부.
 *
 * 한국어 화면에서는 중복 표시하지 않는다.
 *
 * 외국어 화면에서도 실제 번역된 이름이 없거나
 * 한국어 원본과 동일한 경우에는 한 번만 표시한다.
 */
function shouldShowOriginalName(badge: UserBadgeItem['badge'], locale: string) {
  const originalName = badge.originalName?.trim()

  const displayedName = badge.name.trim()

  return (
    locale !== 'ko' &&
    badge.hasTranslatedName === true &&
    Boolean(originalName) &&
    originalName !== displayedName
  )
}

function getBadgeSvgPath(shape: BadgeShape) {
  switch (shape) {
    case 'CIRCLE':
      return 'M100 12 A88 88 0 1 1 99.99 12 Z'

    case 'TRIANGLE':
      return 'M100 14 L184 170 L16 170 Z'

    case 'DIAMOND':
      return 'M100 10 L190 100 L100 190 L10 100 Z'

    case 'PENTAGON':
      return 'M100 10 L186 73 L153 175 L47 175 L14 73 Z'

    case 'HEXAGON':
      return 'M50 14 L150 14 L190 100 L150 186 L50 186 L10 100 Z'

    case 'SHIELD':
      return 'M100 10 L178 38 L168 122 C160 158 132 181 100 190 C68 181 40 158 32 122 L22 38 Z'
  }
}

function getBadgeIcon(icon: string | null) {
  switch (icon) {
    case 'PALACE':
      return '🏯'

    case 'BICYCLE':
      return '🚲'

    case 'MOUNTAIN':
      return '⛰️'

    case 'SEA':
      return '🌊'

    default:
      return '🏅'
  }
}

/*
 * 배지 디자인 렌더링
 *
 * 기존 BadgeVersion에 저장된
 * 이미지 크기, 위치, 모양, 테두리 색상을 유지한다.
 */
function BadgeVisual({
  badge,
  size = 'normal',
}: {
  badge: UserBadgeItem['badge']
  size?: 'normal' | 'large'
}) {
  const t = useTranslations('BadgeCabinet')

  const path = getBadgeSvgPath(badge.shape)

  const baseImageSize = 176

  const scaledImageSize = baseImageSize * (badge.imageScale / 100)

  const movableSpace = baseImageSize - scaledImageSize

  const imageX = 12 + movableSpace * (badge.imagePositionX / 100)

  const imageY = 12 + movableSpace * (badge.imagePositionY / 100)

  const clipId = `badge-clip-${badge.id}-${size}`

  const sizeClass =
    size === 'large' ? 'h-56 w-56 sm:h-64 sm:w-64' : 'h-32 w-32 sm:h-36 sm:w-36'

  return (
    <div className={`relative shrink-0 ${sizeClass}`}>
      <svg
        viewBox="0 0 200 200"
        className="h-full w-full drop-shadow-lg"
        role="img"
        aria-label={t('badge.imageLabel', {
          name: badge.name,
          shape: t(`shapes.${badge.shape}`),
        })}
      >
        <defs>
          <clipPath id={clipId}>
            <path d={path} />
          </clipPath>
        </defs>

        <path d={path} fill="#FFFFFF" />

        {badge.centerType === 'IMAGE' && badge.centerImageUrl && (
          <image
            href={badge.centerImageUrl}
            x={imageX}
            y={imageY}
            width={scaledImageSize}
            height={scaledImageSize}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clipId})`}
          />
        )}

        <path
          d={path}
          fill="none"
          stroke={badge.borderColor}
          strokeWidth="12"
          strokeLinejoin="round"
        />
      </svg>

      {badge.centerType === 'ICON' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span
            className={size === 'large' ? 'text-7xl' : 'text-5xl'}
            aria-hidden="true"
          >
            {getBadgeIcon(badge.icon)}
          </span>
        </div>
      )}
    </div>
  )
}

/*
 * 배지 보유율 표시
 */
function OwnershipBar({ ownershipRate }: { ownershipRate: number }) {
  const t = useTranslations('BadgeCabinet')

  const format = useFormatter()

  const safeRate = Math.min(100, Math.max(0, ownershipRate))

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-sm font-bold text-slate-500">
          {t('badge.ownershipRate')}
        </span>

        <span className="text-sm font-black text-sky-700">
          {format.number(ownershipRate / 100, {
            style: 'percent',
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })}
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full bg-sky-500 transition-all"
          style={{
            width: `${safeRate}%`,
          }}
        />
      </div>
    </div>
  )
}

export default function MyBadgesPage() {
  const router = useRouter()

  const t = useTranslations('BadgeCabinet')

  const locale = useLocale()

  const format = useFormatter()

  const [user, setUser] = useState<User | null>(null)

  const [badges, setBadges] = useState<UserBadgeItem[]>([])

  const [selectedBadgeId, setSelectedBadgeId] = useState<number | null>(null)

  const [restoredBadgeCount, setRestoredBadgeCount] = useState(0)

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState<PageError>('')

  /*
   * 현재 데이터가 조회된 언어.
   *
   * 언어 변경 직후 이전 언어의 배지 이름이
   * 새 언어 화면에 잠시 나타나는 것을 방지한다.
   */
  const [loadedLocale, setLoadedLocale] = useState<string | null>(null)

  /*
   * 검색
   */
  const [searchQuery, setSearchQuery] = useState('')

  /*
   * 정렬
   */
  const [sortKey, setSortKey] = useState<SortKey>('COMPLETED_AT')

  const [sortDirection, setSortDirection] = useState<SortDirection>('DESC')

  /*
   * 날짜를 현재 선택한 언어 형식으로 표시
   */
  function formatDate(date: string) {
    return format.dateTime(new Date(date), {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  /*
   * 보유율은 백엔드에서 0~100 단위로 반환한다.
   * Intl percent 형식에 맞게 100으로 나누어 표시한다.
   */
  function formatOwnershipRate(rate: number) {
    return format.number(rate / 100, {
      style: 'percent',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })
  }

  /*
   * 로그인 사용자 및 보유 배지 조회
   *
   * locale 변경 시 현재 선택 언어에 맞는
   * BadgeVersion 번역을 다시 조회한다.
   *
   * 이전 언어의 요청이 늦게 완료되더라도
   * 새로운 언어의 데이터를 덮어쓰지 않도록
   * AbortController를 사용한다.
   */
  useEffect(() => {
    const controller = new AbortController()

    const signal = controller.signal

    async function loadBadges() {
      setLoading(true)

      setError('')

      const accessToken = sessionStorage.getItem('accessToken')

      try {
        if (!accessToken) {
          setUser(null)
          setBadges([])
          setSelectedBadgeId(null)

          router.replace('/login')
          return
        }

        /*
         * 현재 로그인 사용자 확인
         */
        const meResponse = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',

          signal,
        })

        if (signal.aborted) {
          return
        }

        if (meResponse.status === 401 || meResponse.status === 403) {
          sessionStorage.removeItem('accessToken')
          sessionStorage.removeItem('user')

          setUser(null)
          setBadges([])
          setSelectedBadgeId(null)

          router.replace('/login')
          return
        }

        if (!meResponse.ok) {
          setError('userLoadFailed')
          return
        }

        const meData = await meResponse.json()

        if (signal.aborted) {
          return
        }

        const currentUser: User = meData.user ?? meData

        /*
         * 배지 장식장은 일반 USER만 사용
         */
        if (currentUser.role !== 'USER') {
          setUser(null)
          setBadges([])
          setSelectedBadgeId(null)

          router.replace('/my')
          return
        }

        setUser(currentUser)

        /*
         * ==================================================
         * 배지 다국어 조회
         * ==================================================
         *
         * ko:
         * 한국어 원본
         *
         * en / ja / zh-CN:
         * 실제 획득한 BadgeVersion의 해당 언어 번역
         *
         * 번역이 없다면 백엔드에서 한국어 원본을 반환한다.
         */
        const badgeResponse = await fetch(
          `${API_BASE_URL}/user-badges/me?locale=${encodeURIComponent(locale)}`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },

            cache: 'no-store',

            signal,
          },
        )

        if (signal.aborted) {
          return
        }

        if (badgeResponse.status === 401) {
          sessionStorage.removeItem('accessToken')
          sessionStorage.removeItem('user')

          setUser(null)
          setBadges([])
          setSelectedBadgeId(null)

          router.replace('/login')
          return
        }

        const badgeData = (await badgeResponse
          .json()
          .catch(() => null)) as UserBadgesResponse | null

        if (signal.aborted) {
          return
        }

        if (!badgeResponse.ok) {
          console.error('Badge cabinet load error:', badgeData?.message)

          setError('badgeLoadFailed')
          return
        }

        /*
         * 잘못된 응답을 정상적인 빈 배지 목록으로
         * 처리하지 않는다.
         */
        if (!Array.isArray(badgeData?.badges)) {
          setError('badgeLoadFailed')
          return
        }

        const receivedBadges = badgeData.badges

        setBadges(receivedBadges)

        /*
         * 언어를 변경하더라도 기존에 열어둔
         * 배지 상세 팝업의 선택 상태를 유지한다.
         *
         * 새로 조회한 목록에 해당 배지가 없다면
         * 상세 팝업을 닫는다.
         */
        setSelectedBadgeId((previous) => {
          if (previous === null) {
            return null
          }

          return receivedBadges.some((item) => item.id === previous)
            ? previous
            : null
        })

        const restoredCount =
          typeof badgeData.restoredBadgeCount === 'number'
            ? badgeData.restoredBadgeCount
            : 0

        /*
         * 언어 변경으로 다시 조회했을 때
         * 기존 복원 안내가 불필요하게 사라지지 않도록 한다.
         */
        if (restoredCount > 0) {
          setRestoredBadgeCount(restoredCount)
        }
      } catch (err) {
        if (signal.aborted) {
          return
        }

        console.error('Badge cabinet error:', err)

        setError('loadError')
      } finally {
        if (!signal.aborted) {
          setLoadedLocale(locale)
          setLoading(false)
        }
      }
    }

    void loadBadges()

    return () => {
      controller.abort()
    }
  }, [router, locale])

  /*
   * 모달이 열렸을 때 ESC 키로 닫기
   */
  useEffect(() => {
    if (selectedBadgeId === null) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setSelectedBadgeId(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [selectedBadgeId])

  /*
   * 현재 선택된 배지.
   *
   * 언어 변경 후 새로 조회된 배지 목록에서
   * 같은 UserBadge ID를 사용한다.
   */
  const selectedBadge = useMemo(() => {
    if (selectedBadgeId === null) {
      return null
    }

    return badges.find((badge) => badge.id === selectedBadgeId) ?? null
  }, [badges, selectedBadgeId])

  /*
   * 검색 및 정렬
   *
   * 다음 데이터를 모두 검색 대상으로 사용한다.
   *
   * 1. 현재 선택 언어의 배지 이름
   * 2. 한국어 원본 배지 이름
   * 3. 현재 선택 언어의 Challenge 제목
   * 4. 한국어 원본 Challenge 제목
   */
  const visibleBadges = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase(locale)

    const filtered =
      normalizedQuery.length === 0
        ? [...badges]
        : badges.filter((item) => {
            const searchableValues = [
              item.badge.name,
              item.badge.originalName,
              item.challenge.title,
              item.challenge.originalTitle,
            ]

            return searchableValues.some(
              (value) =>
                typeof value === 'string' &&
                value.toLocaleLowerCase(locale).includes(normalizedQuery),
            )
          })

    filtered.sort((a, b) => {
      let result = 0

      if (sortKey === 'COMPLETED_AT') {
        result =
          new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime()
      }

      if (sortKey === 'DIFFICULTY') {
        result = a.badge.difficulty - b.badge.difficulty
      }

      if (sortKey === 'SHAPE') {
        result =
          BADGE_SHAPE_ORDER[a.badge.shape] - BADGE_SHAPE_ORDER[b.badge.shape]
      }

      /*
       * 같은 정렬 값이면
       * 현재 선택한 언어 기준으로 이름 정렬
       */
      if (result === 0) {
        result = a.badge.name.localeCompare(b.badge.name, locale)
      }

      return sortDirection === 'ASC' ? result : -result
    })

    return filtered
  }, [badges, searchQuery, sortDirection, sortKey, locale])

  /*
   * 로딩 화면
   *
   * 현재 선택 언어와 조회한 데이터의 언어가
   * 일치할 때만 배지 목록을 표시한다.
   */
  if (loading || loadedLocale !== locale) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-20">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-sky-200 border-t-sky-600" />

          <p className="mt-4 font-semibold text-slate-500">{t('loading')}</p>
        </div>
      </main>
    )
  }

  /*
   * 오류 화면
   */
  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-20">
        <div className="w-full max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-bold tracking-widest text-red-500">
            {t('eyebrow')}
          </p>

          <h1 className="mt-2 text-2xl font-black text-slate-900">
            {t('loadFailed')}
          </h1>

          <p role="alert" className="mt-4 text-sm leading-6 text-red-600">
            {t(`errors.${error}`)}
          </p>

          <Link
            href="/my"
            className="mt-6 inline-flex rounded-xl bg-sky-600 px-5 py-3 font-bold text-white transition hover:bg-sky-700"
          >
            {t('backMy')}
          </Link>
        </div>
      </main>
    )
  }

  if (!user) {
    return null
  }

  return (
    <main className="min-h-screen bg-slate-50">
      {/* 상단 Hero */}
      <section className="relative overflow-hidden bg-sky-600 px-6 py-12 text-white sm:py-16">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-white/10" />

        <div className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-white/10" />

        <div className="relative mx-auto max-w-7xl">
          <Link
            href="/my"
            className="inline-flex items-center gap-2 text-sm font-bold text-sky-100 transition hover:text-white"
          >
            <span aria-hidden="true">←</span>

            <span>{t('backMy')}</span>
          </Link>

          <div className="mt-8 flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-sm font-bold tracking-[0.25em] text-sky-100">
                TRIP QUEST KOREA
              </p>

              <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl">
                {t('title')}
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-7 text-sky-100 sm:text-lg">
                {t('description')}
              </p>
            </div>

            {/* 보유 배지 개수 */}
            <div className="rounded-3xl bg-white/15 px-6 py-5 backdrop-blur">
              <p className="text-xs font-bold tracking-widest text-sky-100">
                {t('ownedEyebrow')}
              </p>

              <p className="mt-1 text-4xl font-black">
                {format.number(badges.length)}
              </p>

              <p className="mt-1 text-sm text-sky-100">{t('ownedBadges')}</p>
            </div>
          </div>

          {/* 과거 완료 기록 배지 복원 안내 */}
          {restoredBadgeCount > 0 && (
            <div className="mt-8 rounded-2xl border border-white/20 bg-white/10 px-5 py-4">
              <p className="font-bold text-white">
                {t('restored', {
                  count: restoredBadgeCount,
                })}
              </p>
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-10 sm:py-12">
        {/* 검색 및 정렬 */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div>
              <label
                htmlFor="badge-search"
                className="text-sm font-bold text-slate-700"
              >
                {t('search.label')}
              </label>

              <div className="relative mt-2">
                <span
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                >
                  🔎
                </span>

                <input
                  id="badge-search"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t('search.placeholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-[220px_120px]">
              {/* 정렬 기준 */}
              <div>
                <label
                  htmlFor="badge-sort"
                  className="text-sm font-bold text-slate-700"
                >
                  {t('search.sortBy')}
                </label>

                <select
                  id="badge-sort"
                  value={sortKey}
                  onChange={(event) =>
                    setSortKey(event.target.value as SortKey)
                  }
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                >
                  <option value="COMPLETED_AT">
                    {t('search.completedAt')}
                  </option>

                  <option value="DIFFICULTY">{t('search.difficulty')}</option>

                  <option value="SHAPE">{t('search.shape')}</option>
                </select>
              </div>

              {/* 정렬 방향 */}
              <div>
                <p className="text-sm font-bold text-slate-700">
                  {t('search.direction')}
                </p>

                <button
                  type="button"
                  onClick={() =>
                    setSortDirection((current) =>
                      current === 'ASC' ? 'DESC' : 'ASC',
                    )
                  }
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  <span aria-hidden="true">
                    {sortDirection === 'ASC' ? '↑' : '↓'}
                  </span>

                  <span>
                    {sortDirection === 'ASC'
                      ? t('search.ascending')
                      : t('search.descending')}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* 검색 결과 개수 */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-sm text-slate-500">
              {t.rich('search.results', {
                total: format.number(badges.length),

                visible: format.number(visibleBadges.length),

                totalBold: (chunks) => (
                  <span className="font-bold text-slate-800">{chunks}</span>
                ),

                visibleBold: (chunks) => (
                  <span className="font-bold text-sky-600">{chunks}</span>
                ),
              })}
            </p>

            {(searchQuery ||
              sortKey !== 'COMPLETED_AT' ||
              sortDirection !== 'DESC') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setSortKey('COMPLETED_AT')
                  setSortDirection('DESC')
                }}
                className="text-sm font-bold text-sky-600 transition hover:text-sky-700"
              >
                {t('search.resetAll')}
              </button>
            )}
          </div>
        </section>

        {/* 보유 배지가 없는 경우 */}
        {badges.length === 0 ? (
          <section className="mt-8 rounded-4xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-sky-50 text-5xl">
              🏅
            </div>

            <h2 className="mt-6 text-2xl font-black text-slate-900">
              {t('empty.title')}
            </h2>

            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-500">
              {t('empty.description')}
            </p>

            <Link
              href="/"
              className="mt-7 inline-flex rounded-xl bg-sky-600 px-6 py-3 font-bold text-white transition hover:bg-sky-700"
            >
              {t('empty.browse')}
            </Link>
          </section>
        ) : visibleBadges.length === 0 ? (
          /*
           * 검색 결과가 없는 경우
           */
          <section className="mt-8 rounded-4xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-slate-100 text-4xl">
              🔎
            </div>

            <h2 className="mt-5 text-xl font-black text-slate-900">
              {t('search.noResults')}
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              {t('search.noResultsDescription')}
            </p>

            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-5 rounded-xl bg-sky-600 px-5 py-3 font-bold text-white transition hover:bg-sky-700"
            >
              {t('search.resetSearch')}
            </button>
          </section>
        ) : (
          /*
           * 배지 장식장
           */
          <section className="mt-8">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm font-bold tracking-widest text-sky-600">
                  {t('collectionEyebrow')}
                </p>

                <h2 className="mt-1 text-2xl font-black text-slate-900">
                  {t('collectionTitle')}
                </h2>
              </div>

              <p className="text-sm text-slate-500">
                {t('collectionDescription')}
              </p>
            </div>

            <div className="rounded-4xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {visibleBadges.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedBadgeId(item.id)}
                    className="group h-full min-w-0 text-left"
                  >
                    <div className="relative flex h-full min-h-64 flex-col items-center overflow-hidden rounded-3xl border border-slate-200 bg-slate-50 p-4 transition duration-200 hover:-translate-y-1 hover:border-sky-300 hover:bg-sky-50 hover:shadow-md">
                      <div className="flex min-h-40 flex-1 items-center justify-center">
                        <BadgeVisual badge={item.badge} />
                      </div>

                      <div className="mt-2 w-full border-t border-slate-200 pt-4 text-center">
                        {/* 현재 언어의 배지 이름 */}
                        <p className="line-clamp-2 min-h-10 wrap-break-word font-black text-slate-900">
                          {item.badge.name}
                        </p>

                        {/*
                         * 한국어 원본 배지 이름
                         *
                         * 실제 외국어 번역이 적용된
                         * 배지에서만 표시한다.
                         *
                         * 요청한 진한 글자 색상 적용:
                         * text-slate-700
                         */}
                        {shouldShowOriginalName(item.badge, locale) && (
                          <p
                            lang="ko"
                            className="mt-1 wrap-break-word text-sm font-medium text-slate-700"
                          >
                            {item.badge.originalName}
                          </p>
                        )}

                        {/* 배지 난이도 */}
                        <p
                          className="mt-2 text-sm tracking-wide text-amber-500"
                          aria-label={t('badge.difficultyLabel', {
                            difficulty: item.badge.difficulty,
                          })}
                        >
                          {'★'.repeat(item.badge.difficulty)}
                        </p>

                        {/* 보유율 */}
                        <p className="mt-2 text-xs font-bold text-sky-700">
                          {t('badge.ownershipValue', {
                            rate: formatOwnershipRate(item.badge.ownershipRate),
                          })}
                        </p>
                      </div>

                      <div className="absolute inset-x-3 bottom-0 h-2 rounded-t-full bg-linear-to-b from-slate-300 to-slate-400 shadow-sm transition group-hover:from-sky-300 group-hover:to-sky-400" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* 배지 상세 모달 */}
      {selectedBadge && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedBadgeId(null)
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="badge-detail-title"
            className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setSelectedBadgeId(null)}
              className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-xl font-bold text-slate-500 shadow-sm transition hover:bg-slate-50 hover:text-slate-900"
              aria-label={t('detail.closeLabel')}
            >
              ×
            </button>

            <div className="grid lg:grid-cols-[330px_minmax(0,1fr)]">
              {/* 왼쪽 배지 이미지 */}
              <div className="relative flex min-h-96 items-center justify-center overflow-hidden bg-linear-to-br from-sky-50 via-white to-cyan-50 p-8 lg:min-h-full">
                <div className="absolute h-72 w-72 rounded-full bg-sky-200/30 blur-3xl" />

                <div className="relative text-center">
                  <BadgeVisual badge={selectedBadge.badge} size="large" />

                  <div className="mx-auto mt-6 h-3 w-64 max-w-full rounded-full bg-linear-to-b from-slate-200 to-slate-400 shadow-md" />

                  <p className="mt-5 text-xs font-bold tracking-[0.2em] text-slate-400">
                    {t('badge.versionLabel', {
                      version: selectedBadge.badge.version,
                    })}
                  </p>
                </div>
              </div>

              {/* 오른쪽 배지 상세 정보 */}
              <div className="min-w-0 p-6 sm:p-8">
                <div className="pr-10">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-700">
                      V{selectedBadge.badge.version}
                    </span>

                    {selectedBadge.badge.isCurrentVersion ? (
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                        {t('detail.currentVersion')}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                        {t('detail.previousVersion')}
                      </span>
                    )}

                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                      {t(`shapes.${selectedBadge.badge.shape}`)}
                    </span>
                  </div>

                  {/* 현재 언어의 배지 이름 */}
                  <h2
                    id="badge-detail-title"
                    className="mt-4 wrap-break-word text-3xl font-black tracking-tight text-slate-900"
                  >
                    {selectedBadge.badge.name}
                  </h2>

                  {/*
                   * 상세 팝업의 한국어 원본 이름.
                   *
                   * 사용자가 획득한 BadgeVersion의
                   * 한국어 원본을 사용한다.
                   */}
                  {shouldShowOriginalName(selectedBadge.badge, locale) && (
                    <p
                      lang="ko"
                      className="mt-2 wrap-break-word text-sm font-medium text-slate-700"
                    >
                      {selectedBadge.badge.originalName}
                    </p>
                  )}

                  {/* 배지 난이도 */}
                  <p
                    className="mt-3 text-2xl tracking-wider text-amber-500"
                    aria-label={t('badge.difficultyLabel', {
                      difficulty: selectedBadge.badge.difficulty,
                    })}
                  >
                    {'★'.repeat(selectedBadge.badge.difficulty)}
                  </p>
                </div>

                {/*
                 * 현재 언어의 배지 설명.
                 *
                 * 해당 언어의 번역이 없으면
                 * 백엔드에서 반환한 한국어 원본을 표시한다.
                 */}
                {selectedBadge.badge.description && (
                  <p className="mt-6 whitespace-pre-wrap wrap-break-word text-sm leading-7 text-slate-600">
                    {selectedBadge.badge.description}
                  </p>
                )}

                {/* 배지 보유율 */}
                <div className="mt-7 rounded-2xl border border-sky-100 bg-sky-50 p-5">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-sky-700">
                        {t('detail.versionOwnershipRate')}
                      </p>

                      <p className="mt-1 text-4xl font-black text-slate-900">
                        {formatOwnershipRate(selectedBadge.badge.ownershipRate)}
                      </p>
                    </div>

                    <p className="text-sm text-slate-500">
                      {t('detail.ownershipCount', {
                        owners: format.number(
                          selectedBadge.badge.ownershipCount,
                        ),

                        participants: format.number(
                          selectedBadge.badge.participantCount,
                        ),
                      })}
                    </p>
                  </div>

                  <div className="mt-5">
                    <OwnershipBar
                      ownershipRate={selectedBadge.badge.ownershipRate}
                    />
                  </div>

                  <p className="mt-3 text-xs leading-5 text-slate-500">
                    {t('detail.ownershipDescription')}
                  </p>
                </div>

                {/* 상세 정보 */}
                <div className="mt-7 grid gap-3 sm:grid-cols-2">
                  {/* Challenge 이름 */}
                  <div className={DETAIL_CARD_CLASS}>
                    <p className={DETAIL_LABEL_CLASS}>
                      {t('detail.challenge')}
                    </p>

                    <p className={DETAIL_VALUE_CLASS}>
                      {selectedBadge.challenge.title}
                    </p>
                  </div>

                  {/* 배지 획득일 */}
                  <div className={DETAIL_CARD_CLASS}>
                    <p className={DETAIL_LABEL_CLASS}>
                      {t('detail.completedAt')}
                    </p>

                    <p className={DETAIL_VALUE_CLASS}>
                      {formatDate(selectedBadge.completedAt)}
                    </p>
                  </div>

                  {/* 획득 당시 Mission 수 */}
                  <div className={DETAIL_CARD_CLASS}>
                    <p className={DETAIL_LABEL_CLASS}>
                      {t('detail.missionCount')}
                    </p>

                    <p className={DETAIL_VALUE_CLASS}>
                      {t('detail.missionCountValue', {
                        count: selectedBadge.badge.missionCount,
                      })}
                    </p>
                  </div>

                  {/* 배지 형태 */}
                  <div className={DETAIL_CARD_CLASS}>
                    <p className={DETAIL_LABEL_CLASS}>{t('detail.shape')}</p>

                    <p className={DETAIL_VALUE_CLASS}>
                      {t(`shapes.${selectedBadge.badge.shape}`)}
                    </p>
                  </div>

                  {/* 배지 버전 */}
                  <div className={DETAIL_CARD_CLASS}>
                    <p className={DETAIL_LABEL_CLASS}>{t('detail.version')}</p>

                    <p className={DETAIL_VALUE_CLASS}>
                      V{selectedBadge.badge.version}
                    </p>
                  </div>

                  {/* 발급 기록 생성일 */}
                  <div className={DETAIL_CARD_CLASS}>
                    <p className={DETAIL_LABEL_CLASS}>{t('detail.issuedAt')}</p>

                    <p className={DETAIL_VALUE_CLASS}>
                      {formatDate(selectedBadge.issuedAt)}
                    </p>
                  </div>
                </div>

                {/* 상세 모달 하단 버튼 */}
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link
                    href={`/challenges/${selectedBadge.challengeId}`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 font-bold text-white transition hover:bg-sky-700"
                  >
                    <span>{t('detail.viewChallenge')}</span>

                    <span aria-hidden="true">→</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setSelectedBadgeId(null)}
                    className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-700 transition hover:bg-slate-50"
                  >
                    {t('detail.close')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
