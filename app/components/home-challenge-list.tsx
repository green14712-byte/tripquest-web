'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'

export type Challenge = {
  id: number
  title: string
  description: string | null
  region: string | null
  status: string

  startAt: string | null
  endAt: string | null
  createdAt?: string

  hasCoverImage: boolean
  coverImageUrl: string | null

  coverPositionX: number
  coverPositionY: number

  institutionId: number

  averageRating?: number
  reviewCount?: number
}

type HomeChallengeListProps = {
  challenges: Challenge[]
  locale: string
}

type SortKey = 'DEFAULT' | 'LATEST' | 'RATING' | 'REVIEWS'

const PAGE_SIZE = 9

/*
 * 홈 화면 UI 번역
 */
const COPY = {
  ko: {
    featuredTitle: '별점 높은 챌린지',
    featuredDescription: '여행자들에게 좋은 평가를 받은 챌린지를 만나보세요.',
    allTitle: '전체 챌린지',
    allDescription: '새로운 여행지와 챌린지를 찾아보세요.',
    searchPlaceholder: '챌린지 이름 또는 지역 검색',
    searchLabel: '챌린지 검색',
    sortLabel: '챌린지 정렬',
    defaultSort: '기본순',
    latestSort: '최신 등록순',
    ratingSort: '별점 높은 순',
    reviewsSort: '후기 많은 순',
    noResults: '검색 결과가 없습니다.',
    noResultsDescription: '다른 챌린지 이름이나 지역으로 검색해 보세요.',
    resetSearch: '검색 초기화',
    previous: '이전 페이지',
    next: '다음 페이지',
    page: '페이지',
    pagination: '챌린지 목록 페이지',
    noRating: '아직 평가 없음',
    resultCount: '개의 챌린지',
    period: '운영 기간',
  },

  en: {
    featuredTitle: 'Top-rated challenges',
    featuredDescription: 'Explore challenges highly rated by travelers.',
    allTitle: 'All challenges',
    allDescription: 'Discover new destinations and travel challenges.',
    searchPlaceholder: 'Search by challenge or region',
    searchLabel: 'Search challenges',
    sortLabel: 'Sort challenges',
    defaultSort: 'Default order',
    latestSort: 'Newest first',
    ratingSort: 'Highest rated',
    reviewsSort: 'Most reviewed',
    noResults: 'No matching challenges',
    noResultsDescription: 'Try another challenge name or region.',
    resetSearch: 'Clear search',
    previous: 'Previous page',
    next: 'Next page',
    page: 'Page',
    pagination: 'Challenge list pages',
    noRating: 'Not rated yet',
    resultCount: ' challenges',
    period: 'Challenge period',
  },

  ja: {
    featuredTitle: '評価の高いチャレンジ',
    featuredDescription: '旅行者から高く評価されたチャレンジを探しましょう。',
    allTitle: 'すべてのチャレンジ',
    allDescription: '新しい旅行先やチャレンジを見つけましょう。',
    searchPlaceholder: 'チャレンジ名または地域で検索',
    searchLabel: 'チャレンジ検索',
    sortLabel: '並び替え',
    defaultSort: '標準順',
    latestSort: '新着順',
    ratingSort: '評価の高い順',
    reviewsSort: 'レビューの多い順',
    noResults: '検索結果がありません。',
    noResultsDescription: '別のチャレンジ名や地域で検索してください。',
    resetSearch: '検索をリセット',
    previous: '前のページ',
    next: '次のページ',
    page: 'ページ',
    pagination: 'チャレンジ一覧のページ',
    noRating: 'まだ評価がありません',
    resultCount: '件のチャレンジ',
    period: '開催期間',
  },

  'zh-CN': {
    featuredTitle: '高评分挑战',
    featuredDescription: '探索受到旅行者好评的旅行挑战。',
    allTitle: '全部挑战',
    allDescription: '发现新的旅行目的地和挑战。',
    searchPlaceholder: '搜索挑战名称或地区',
    searchLabel: '搜索挑战',
    sortLabel: '挑战排序',
    defaultSort: '默认排序',
    latestSort: '最新发布',
    ratingSort: '评分从高到低',
    reviewsSort: '评论最多',
    noResults: '没有找到相关挑战',
    noResultsDescription: '请尝试搜索其他挑战名称或地区。',
    resetSearch: '清除搜索',
    previous: '上一页',
    next: '下一页',
    page: '页',
    pagination: '挑战列表分页',
    noRating: '暂无评分',
    resultCount: ' 个挑战',
    period: '活动期间',
  },
}

type Copy = (typeof COPY)['ko']

function getCopy(locale: string): Copy {
  if (locale === 'en' || locale === 'ja' || locale === 'zh-CN') {
    return COPY[locale]
  }

  return COPY.ko
}

/*
 * 공통 아이콘
 */
function SearchIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  )
}

function PinIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  )
}

function StarIcon({
  className = 'h-4 w-4',
  filled = true,
}: {
  className?: string
  filled?: boolean
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.5l-5.7 3.1 1.1-6.4-4.6-4.5 6.4-.9L12 3Z" />
    </svg>
  )
}

function ArrowIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  )
}

function ImageIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-7 w-7"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="m3 17 5-5 4 4 3-3 6 6" />
    </svg>
  )
}

function GridIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  )
}

/*
 * 공통 날짜 표시
 */
function formatDate(value: string | null, locale: string, fallback: string) {
  if (!value) {
    return fallback
  }

  const date = new Date(value)

  if (!Number.isFinite(date.getTime())) {
    return fallback
  }

  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

/*
 * 별점 및 후기 개수
 */
function getRating(challenge: Challenge) {
  const rating = challenge.averageRating

  return typeof rating === 'number' && Number.isFinite(rating)
    ? Math.min(5, Math.max(0, rating))
    : 0
}

function getReviewCount(challenge: Challenge) {
  const count = challenge.reviewCount

  return typeof count === 'number' && Number.isFinite(count)
    ? Math.max(0, Math.floor(count))
    : 0
}

/*
 * 별점 내림차순
 *
 * 평균 별점이 같으면 후기 수가 많은 순서.
 * 그마저 같으면 ID 내림차순.
 */
function compareByRating(a: Challenge, b: Challenge) {
  return (
    getRating(b) - getRating(a) ||
    getReviewCount(b) - getReviewCount(a) ||
    b.id - a.id
  )
}

/*
 * 최신 등록순
 */
function compareByLatest(a: Challenge, b: Challenge) {
  const aTime = a.createdAt ? new Date(a.createdAt).getTime() : NaN

  const bTime = b.createdAt ? new Date(b.createdAt).getTime() : NaN

  if (Number.isFinite(aTime) && Number.isFinite(bTime)) {
    return bTime - aTime || b.id - a.id
  }

  return b.id - a.id
}

/*
 * 평균 별점 및 후기 개수 표시
 */
function CompactRating({
  challenge,
  locale,
}: {
  challenge: Challenge
  locale: string
}) {
  const copy = getCopy(locale)

  const reviewCount = getReviewCount(challenge)

  const rating = getRating(challenge)

  if (reviewCount === 0) {
    return (
      <div className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
        <StarIcon
          filled={false}
          className="h-3.5 w-3.5 shrink-0 text-slate-300"
        />

        <span className="truncate">{copy.noRating}</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-1.5 whitespace-nowrap">
      <StarIcon className="h-4 w-4 shrink-0 text-amber-400" />

      <span className="text-sm font-bold text-slate-900">
        {new Intl.NumberFormat(locale, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }).format(rating)}
      </span>

      <span className="text-xs text-slate-500">
        ({new Intl.NumberFormat(locale).format(reviewCount)})
      </span>
    </div>
  )
}

/*
 * 지역 표시
 */
function ChallengeRegion({ region }: { region: string | null }) {
  const t = useTranslations('Home')

  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-xs font-medium text-slate-500">
      <PinIcon className="h-3.5 w-3.5 shrink-0 text-sky-600" />

      <span className="truncate">
        {region?.trim() || t('card.undecidedRegion')}
      </span>
    </span>
  )
}

/*
 * 챌린지 운영 상태
 */
function ChallengeStatus({
  status,
  overlay = false,
}: {
  status: string
  overlay?: boolean
}) {
  const t = useTranslations('Home')

  let label = status

  let colorClass = 'bg-slate-100 text-slate-600'

  if (status === 'ACTIVE') {
    label = t('status.active')

    colorClass = 'bg-emerald-50 text-emerald-700'
  }

  if (status === 'PAUSED') {
    label = t('status.paused')

    colorClass = 'bg-amber-50 text-amber-700'
  }

  if (status === 'ENDED') {
    label = t('status.ended')
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        overlay ? 'bg-white/95 text-slate-700 shadow-sm' : colorClass
      }`}
    >
      <span
        className={`mr-1.5 h-1.5 w-1.5 rounded-full ${
          status === 'ACTIVE'
            ? 'bg-emerald-500'
            : status === 'PAUSED'
              ? 'bg-amber-500'
              : 'bg-slate-400'
        }`}
      />

      {label}
    </span>
  )
}

/*
 * 대표사진
 *
 * 추천 카드의 대표사진 높이는 112px로 축소한다.
 * 일반 챌린지 이미지 크기는 그대로 유지한다.
 */
function ChallengeImage({
  challenge,
  featured = false,
}: {
  challenge: Challenge
  featured?: boolean
}) {
  const t = useTranslations('Home')

  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  const canShowImage =
    Boolean(challenge.coverImageUrl) && failedUrl !== challenge.coverImageUrl

  return (
    <div
      className={`relative overflow-hidden bg-sky-50 ${
        featured
          ? 'h-28 w-full'
          : 'h-24 w-24 shrink-0 rounded-lg sm:h-28 sm:w-28'
      }`}
    >
      {canShowImage ? (
        <img
          src={challenge.coverImageUrl!}
          alt={challenge.title}
          loading="lazy"
          onError={() => setFailedUrl(challenge.coverImageUrl)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          style={{
            objectPosition: `${challenge.coverPositionX}% ${challenge.coverPositionY}%`,
          }}
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 px-2 text-center text-sky-400">
          <ImageIcon />

          {featured && (
            <span className="text-xs font-medium text-slate-400">
              {t('card.noCoverImage')}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/*
 * 추천 챌린지 순위 표시
 */
function RankLabel({ rank }: { rank: number }) {
  const rankStyles: Record<number, string> = {
    1: 'bg-amber-50 text-amber-700',
    2: 'bg-slate-100 text-slate-700',
    3: 'bg-orange-50 text-orange-700',
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold shadow-sm ${
        rankStyles[rank] ?? 'bg-white text-slate-700'
      }`}
    >
      <StarIcon className="h-3 w-3" />
      TOP {rank}
    </span>
  )
}

/*
 * 상단 별점 TOP 3 카드
 *
 * 기존 카드 구성은 모두 유지하고
 * 사진 크기, 글자 크기, 내부 여백만 축소한다.
 *
 * 유지되는 정보:
 *
 * - 대표사진
 * - 추천 순위
 * - 운영 상태
 * - 챌린지 제목
 * - 지역
 * - 챌린지 설명
 * - 운영 기간
 * - 평균 별점
 * - 후기 개수
 * - 파란색 상세 보기 버튼
 */
function FeaturedChallengeCard({
  challenge,
  rank,
  locale,
}: {
  challenge: Challenge
  rank: number
  locale: string
}) {
  const t = useTranslations('Home')

  const copy = getCopy(locale)

  const undecided = t('card.undecidedDate')

  const description = challenge.description?.trim() || t('card.noDescription')

  const startDate = formatDate(challenge.startAt, locale, undecided)

  const endDate = formatDate(challenge.endAt, locale, undecided)

  const period = `${startDate} – ${endDate}`

  return (
    <Link
      href={`/challenges/${challenge.id}`}
      className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-sky-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
    >
      {/* 챌린지 대표사진 */}
      <div className="relative">
        <ChallengeImage challenge={challenge} featured />

        {/* 추천 순위 */}
        <div className="absolute left-2.5 top-2.5">
          <RankLabel rank={rank} />
        </div>

        {/* 운영 상태 */}
        <div className="absolute right-2.5 top-2.5">
          <ChallengeStatus status={challenge.status} overlay />
        </div>
      </div>

      {/* 챌린지 정보 */}
      <div className="flex min-w-0 flex-1 flex-col p-3">
        {/* 챌린지 제목 */}
        <h3
          title={challenge.title}
          className="truncate text-base font-bold leading-6 tracking-tight text-slate-900 transition group-hover:text-sky-700"
        >
          {challenge.title}
        </h3>

        {/* 챌린지 지역 */}
        <div className="mt-1 flex min-w-0 items-center">
          <ChallengeRegion region={challenge.region} />
        </div>

        {/* 챌린지 설명 */}
        <p
          title={description}
          className="mt-1.5 line-clamp-1 wrap-break-word text-xs leading-5 text-slate-500"
        >
          {description}
        </p>

        {/* 챌린지 운영 기간 */}
        <p
          title={`${copy.period}: ${period}`}
          aria-label={`${copy.period}: ${period}`}
          className="mt-1.5 text-[11px] leading-4 text-slate-500"
        >
          {period}
        </p>

        {/* 평균 별점 및 상세 보기 버튼 */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <CompactRating challenge={challenge} locale={locale} />

          <span className="inline-flex max-w-full items-center justify-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold leading-4 text-white transition group-hover:bg-sky-700">
            <span>{t('card.viewChallenge')}</span>

            <ArrowIcon className="h-3 w-3 shrink-0" />
          </span>
        </div>
      </div>
    </Link>
  )
}

/*
 * 전체 챌린지의 가로형 소형 카드
 *
 * 기존 디자인 유지
 */
function CompactChallengeCard({
  challenge,
  locale,
}: {
  challenge: Challenge
  locale: string
}) {
  const t = useTranslations('Home')

  const undecided = t('card.undecidedDate')

  return (
    <Link
      href={`/challenges/${challenge.id}`}
      className="group flex min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-sky-300 hover:bg-sky-50/40 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
    >
      {/* 왼쪽 대표사진 */}
      <ChallengeImage challenge={challenge} />

      {/* 오른쪽 챌린지 정보 */}
      <div className="flex min-h-24 min-w-0 flex-1 flex-col">
        <div className="flex items-start gap-1.5">
          <h3 className="min-w-0 flex-1 line-clamp-2 wrap-break-word text-sm font-bold leading-5 text-slate-900 sm:text-base">
            {challenge.title}
          </h3>

          <ArrowIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-sky-600" />
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <ChallengeRegion region={challenge.region} />

          <ChallengeStatus status={challenge.status} />
        </div>

        <p className="mt-1.5 line-clamp-1 wrap-break-word text-xs leading-5 text-slate-500">
          {challenge.description?.trim() || t('card.noDescription')}
        </p>

        <p className="mt-1 text-[10px] leading-4 text-slate-500">
          {formatDate(challenge.startAt, locale, undecided)}
          {' – '}
          {formatDate(challenge.endAt, locale, undecided)}
        </p>

        <div className="mt-auto pt-1.5">
          <CompactRating challenge={challenge} locale={locale} />
        </div>
      </div>
    </Link>
  )
}

/*
 * 페이지 번호 생성
 */
function getPageNumbers(
  current: number,
  total: number,
): Array<number | 'left-dots' | 'right-dots'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1)
  }

  if (current <= 4) {
    return [1, 2, 3, 4, 5, 'right-dots', total]
  }

  if (current >= total - 3) {
    return [1, 'left-dots', total - 4, total - 3, total - 2, total - 1, total]
  }

  return [
    1,
    'left-dots',
    current - 1,
    current,
    current + 1,
    'right-dots',
    total,
  ]
}

/*
 * 페이지네이션
 */
function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  locale,
}: {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  locale: string
}) {
  const copy = getCopy(locale)

  if (totalPages <= 1) {
    return null
  }

  return (
    <nav
      aria-label={copy.pagination}
      className="mt-6 flex flex-wrap items-center justify-center gap-1.5"
    >
      <button
        type="button"
        aria-label={copy.previous}
        disabled={currentPage === 1}
        onClick={() => onPageChange(currentPage - 1)}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-sky-300 hover:text-sky-600 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ArrowIcon className="h-4 w-4 rotate-180" />
      </button>

      {getPageNumbers(currentPage, totalPages).map((page) => {
        if (typeof page !== 'number') {
          return (
            <span key={page} className="px-1 text-sm text-slate-400">
              …
            </span>
          )
        }

        const selected = page === currentPage

        return (
          <button
            key={page}
            type="button"
            aria-label={`${copy.page} ${page}`}
            aria-current={selected ? 'page' : undefined}
            onClick={() => onPageChange(page)}
            className={`flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-semibold transition ${
              selected
                ? 'bg-sky-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-sky-600'
            }`}
          >
            {page}
          </button>
        )
      })}

      <button
        type="button"
        aria-label={copy.next}
        disabled={currentPage === totalPages}
        onClick={() => onPageChange(currentPage + 1)}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-sky-300 hover:text-sky-600 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ArrowIcon />
      </button>
    </nav>
  )
}

/*
 * 홈 화면 추천 챌린지 및 전체 챌린지
 */
export default function HomeChallengeList({
  challenges,
  locale,
}: HomeChallengeListProps) {
  const t = useTranslations('Home')

  const copy = getCopy(locale)

  const [searchQuery, setSearchQuery] = useState('')

  const [sortKey, setSortKey] = useState<SortKey>('DEFAULT')

  const [currentPage, setCurrentPage] = useState(1)

  /*
   * 별점 TOP 3
   *
   * 기존 추천 챌린지 선정 기준 유지.
   *
   * 1. ACTIVE 챌린지
   * 2. 현재 운영 기간에 포함
   * 3. 실제 후기 존재
   * 4. 평균 별점 내림차순
   * 5. 후기 수 내림차순
   */
  const featuredChallenges = useMemo(() => {
    const now = Date.now()

    return challenges
      .filter((challenge) => {
        if (challenge.status !== 'ACTIVE') {
          return false
        }

        if (getReviewCount(challenge) <= 0) {
          return false
        }

        if (getRating(challenge) <= 0) {
          return false
        }

        const startTime = challenge.startAt
          ? new Date(challenge.startAt).getTime()
          : null

        const endTime = challenge.endAt
          ? new Date(challenge.endAt).getTime()
          : null

        if (
          startTime !== null &&
          Number.isFinite(startTime) &&
          startTime > now
        ) {
          return false
        }

        if (endTime !== null && Number.isFinite(endTime) && endTime < now) {
          return false
        }

        return true
      })
      .sort(compareByRating)
      .slice(0, 3)
  }, [challenges])

  /*
   * 챌린지 제목과 지역 통합 검색
   */
  const filteredChallenges = useMemo(() => {
    const normalizedQuery = searchQuery
      .trim()
      .normalize('NFKC')
      .toLocaleLowerCase(locale)

    const result = challenges.filter((challenge) => {
      if (!normalizedQuery) {
        return true
      }

      const searchableValues = [challenge.title, challenge.region ?? '']

      return searchableValues.some((value) =>
        value
          .normalize('NFKC')
          .toLocaleLowerCase(locale)
          .includes(normalizedQuery),
      )
    })

    switch (sortKey) {
      case 'LATEST':
        return result.sort(compareByLatest)

      case 'RATING':
        return result.sort(compareByRating)

      case 'REVIEWS':
        return result.sort(
          (a, b) =>
            getReviewCount(b) - getReviewCount(a) || compareByRating(a, b),
        )

      default:
        return result
    }
  }, [challenges, searchQuery, sortKey, locale])

  const totalPages = Math.max(
    1,
    Math.ceil(filteredChallenges.length / PAGE_SIZE),
  )

  const safePage = Math.min(Math.max(currentPage, 1), totalPages)

  const visibleChallenges = filteredChallenges.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  function handleSearch(value: string) {
    setSearchQuery(value)
    setCurrentPage(1)
  }

  function handleSort(value: SortKey) {
    setSortKey(value)
    setCurrentPage(1)
  }

  function resetSearch() {
    setSearchQuery('')
    setCurrentPage(1)
  }

  return (
    <div className="mx-auto max-w-360 px-5 pb-10 pt-5 sm:px-8 lg:px-12">
      {/* 별점 높은 챌린지 TOP 3 */}
      {featuredChallenges.length > 0 && (
        <section aria-labelledby="featured-challenges-title" className="mb-5">
          {/* 추천 영역 제목 */}
          <div className="mb-3">
            <div className="flex items-center gap-2">
              <StarIcon
                filled={false}
                className="h-5 w-5 shrink-0 text-sky-600"
              />

              <h2
                id="featured-challenges-title"
                className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl"
              >
                {copy.featuredTitle}
              </h2>
            </div>

            <p className="mt-0.5 text-xs leading-5 text-slate-500">
              {copy.featuredDescription}
            </p>
          </div>

          {/* 추천 챌린지 카드 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featuredChallenges.map((challenge, index) => (
              <FeaturedChallengeCard
                key={challenge.id}
                challenge={challenge}
                rank={index + 1}
                locale={locale}
              />
            ))}
          </div>
        </section>
      )}

      {/* 전체 챌린지 */}
      <section
        aria-labelledby="all-challenges-title"
        className={
          featuredChallenges.length > 0 ? 'border-t border-slate-200 pt-5' : ''
        }
      >
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sky-600">
                <GridIcon />
              </span>

              <h2
                id="all-challenges-title"
                className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl"
              >
                {copy.allTitle}
              </h2>
            </div>

            <p className="mt-1 text-sm leading-5 text-slate-500">
              {copy.allDescription}
            </p>
          </div>

          <span className="text-xs font-medium text-slate-500">
            {new Intl.NumberFormat(locale).format(filteredChallenges.length)}
            {copy.resultCount}
          </span>
        </div>

        {/* 검색 및 정렬 */}
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-md">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <SearchIcon />
            </span>

            <input
              type="search"
              aria-label={copy.searchLabel}
              value={searchQuery}
              onChange={(event) => handleSearch(event.target.value)}
              placeholder={copy.searchPlaceholder}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div className="hidden flex-1 sm:block" />

          <select
            aria-label={copy.sortLabel}
            value={sortKey}
            onChange={(event) => handleSort(event.target.value as SortKey)}
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 sm:w-auto sm:min-w-36"
          >
            <option value="DEFAULT">{copy.defaultSort}</option>

            <option value="LATEST">{copy.latestSort}</option>

            <option value="RATING">{copy.ratingSort}</option>

            <option value="REVIEWS">{copy.reviewsSort}</option>
          </select>
        </div>

        {/* 등록된 챌린지가 없는 경우 */}
        {challenges.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-sky-400">
              <ImageIcon />
            </div>

            <p className="mt-4 font-semibold text-slate-800">
              {t('empty.title')}
            </p>

            <p className="mt-1 text-sm leading-6 text-slate-500">
              {t('empty.description')}
            </p>
          </div>
        ) : filteredChallenges.length === 0 ? (
          /* 검색 결과 없음 */
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
              <SearchIcon className="h-6 w-6" />
            </div>

            <p className="mt-3 font-bold text-slate-800">{copy.noResults}</p>

            <p className="mt-1 text-sm text-slate-500">
              {copy.noResultsDescription}
            </p>

            <button
              type="button"
              onClick={resetSearch}
              className="mt-4 rounded-lg bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-700 transition hover:bg-sky-100"
            >
              {copy.resetSearch}
            </button>
          </div>
        ) : (
          <>
            {/* 가로형 소형 카드 목록 */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visibleChallenges.map((challenge) => (
                <CompactChallengeCard
                  key={challenge.id}
                  challenge={challenge}
                  locale={locale}
                />
              ))}
            </div>

            {/* 페이지네이션 */}
            <Pagination
              currentPage={safePage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              locale={locale}
            />
          </>
        )}
      </section>
    </div>
  )
}
