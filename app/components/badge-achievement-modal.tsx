'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'

import { API_BASE_URL } from '../lib/api'

/*
 * Mission 인증 API에서 반환하는
 * Challenge 완료 및 배지 지급 정보
 */
export type ChallengeCompletionResult = {
  completed: boolean
  justCompleted: boolean
  completedAt: string | null
  badgeAwarded: boolean
  userBadgeId: number | null
  badgeVersionId: number | null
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
     * 현재 선택 언어에 맞는
     * 배지 이름 및 설명
     */
    name: string
    description: string | null

    /*
     * 실제 지급된 BadgeVersion의
     * 한국어 원본 이름 및 설명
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

type BadgeAchievementModalProps = {
  userBadgeId: number
  badgeVersionId: number
  accessToken: string
  onClose: () => void
}

type BadgeLoadError = 'loadFailed' | 'badgeNotFound' | 'loadError' | ''

/*
 * 이번 인증에서 실제로 신규 배지를
 * 획득했는지 확인한다.
 *
 * 단순히 Challenge 완료 상태라는 이유로
 * 축하 팝업을 다시 표시하지 않는다.
 */
export function hasNewBadgeAward(
  completion: ChallengeCompletionResult | null | undefined,
): completion is ChallengeCompletionResult & {
  userBadgeId: number
  badgeVersionId: number
} {
  return (
    completion?.justCompleted === true &&
    completion.badgeAwarded === true &&
    typeof completion.userBadgeId === 'number' &&
    typeof completion.badgeVersionId === 'number'
  )
}

/*
 * 한국어 원본 이름을 함께 표시할지 확인한다.
 *
 * 한국어 화면에서는 원본 이름을 중복 표시하지 않는다.
 *
 * 외국어 화면에서도 번역이 없거나
 * 번역된 이름과 한국어 원본이 같은 경우
 * 한 번만 표시한다.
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

/*
 * 기존 배지 장식장과 동일한 SVG 모양
 */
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

/*
 * 기존 배지 장식장과 동일한 기본 아이콘
 */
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
 * 실제 지급된 BadgeVersion 렌더링
 *
 * 배지 디자인 및 이미지 변환 설정은
 * 기존 지급 버전 정보를 그대로 사용한다.
 */
function BadgeVisual({ badge }: { badge: UserBadgeItem['badge'] }) {
  const t = useTranslations('BadgeCabinet')

  const uniqueId = useId()

  const clipId = `achievement-badge-${uniqueId.replace(/[^a-zA-Z0-9_-]/g, '')}`

  const path = getBadgeSvgPath(badge.shape)

  const baseImageSize = 176

  const scaledImageSize = baseImageSize * (badge.imageScale / 100)

  const movableSpace = baseImageSize - scaledImageSize

  const imageX = 12 + movableSpace * (badge.imagePositionX / 100)

  const imageY = 12 + movableSpace * (badge.imagePositionY / 100)

  return (
    <div className="relative h-52 w-52 shrink-0 sm:h-64 sm:w-64">
      <svg
        viewBox="0 0 200 200"
        className="h-full w-full drop-shadow-xl"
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
          <span className="text-6xl sm:text-7xl" aria-hidden="true">
            {getBadgeIcon(badge.icon)}
          </span>
        </div>
      )}
    </div>
  )
}

/*
 * 축하용 색종이 효과
 */
const CONFETTI_COLORS = [
  '#38BDF8',
  '#FBBF24',
  '#34D399',
  '#A78BFA',
  '#FB7185',
  '#F97316',
]

function CelebrationConfetti() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {Array.from({ length: 36 }, (_, index) => {
        const left = (index * 37 + 11) % 100

        const delay = (index % 9) * 0.1

        const duration = 2.4 + (index % 5) * 0.25

        const rotation = index * 47

        return (
          <span
            key={index}
            className="achievement-confetti absolute -top-5"
            style={{
              left: `${left}%`,

              width: index % 2 === 0 ? 7 : 5,

              height: index % 2 === 0 ? 11 : 7,

              borderRadius: index % 3 === 0 ? '50%' : '2px',

              backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length],

              animationDelay: `${delay}s`,

              animationDuration: `${duration}s`,

              transform: `rotate(${rotation}deg)`,
            }}
          />
        )
      })}
    </div>
  )
}

/*
 * 배지 획득 축하 팝업
 */
export default function BadgeAchievementModal({
  userBadgeId,
  badgeVersionId,
  accessToken,
  onClose,
}: BadgeAchievementModalProps) {
  const t = useTranslations('BadgeAchievement')

  const cabinetT = useTranslations('BadgeCabinet')

  const myT = useTranslations('My')

  /*
   * 현재 선택된 사이트 언어
   */
  const locale = useLocale()

  const dialogRef = useRef<HTMLDialogElement | null>(null)

  const titleId = useId()

  const [item, setItem] = useState<UserBadgeItem | null>(null)

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState<BadgeLoadError>('')

  const [retryCount, setRetryCount] = useState(0)

  /*
   * 현재 배지 데이터가 조회된 언어.
   *
   * 선택 언어가 변경되었을 때
   * 이전 언어의 배지 이름이 잠시 나타나는 것을
   * 방지하기 위해 사용한다.
   */
  const [loadedLocale, setLoadedLocale] = useState<string | null>(null)

  /*
   * 데이터가 조회된 배지 식별 정보.
   *
   * 다른 배지가 전달되는 경우
   * 이전 배지 데이터를 표시하지 않는다.
   */
  const [loadedTarget, setLoadedTarget] = useState<string | null>(null)

  const targetKey = `${userBadgeId}-${badgeVersionId}`

  /*
   * 네이티브 dialog를 사용하여
   * 다른 화면보다 위에 팝업을 표시한다.
   */
  useEffect(() => {
    const dialog = dialogRef.current

    if (dialog && !dialog.open) {
      dialog.showModal()
    }

    return () => {
      if (dialog?.open) {
        dialog.close()
      }
    }
  }, [])

  /*
   * 실제 사용자에게 지급된 배지를 조회한다.
   *
   * UserBadge ID와 BadgeVersion ID를 모두 비교하여
   * 정확히 이번에 지급된 배지만 표시한다.
   *
   * 현재 선택 언어를 locale 파라미터로 전달한다.
   *
   * 예:
   *
   * /user-badges/me?locale=ko
   * /user-badges/me?locale=en
   * /user-badges/me?locale=ja
   * /user-badges/me?locale=zh-CN
   *
   * 실제로 획득한 BadgeVersion에 저장된
   * 번역을 사용한다.
   *
   * 해당 언어의 번역이 없는 경우
   * 백엔드에서 한국어 원본을 반환한다.
   */
  useEffect(() => {
    const controller = new AbortController()

    let disposed = false

    async function loadAwardedBadge() {
      setLoading(true)
      setError('')
      setItem(null)

      setLoadedLocale(null)
      setLoadedTarget(null)

      try {
        const response = await fetch(
          `${API_BASE_URL}/user-badges/me?locale=${encodeURIComponent(locale)}`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },

            cache: 'no-store',

            signal: controller.signal,
          },
        )

        const data = (await response
          .json()
          .catch(() => null)) as UserBadgesResponse | null

        if (disposed || controller.signal.aborted) {
          return
        }

        if (!response.ok) {
          console.error('Awarded badge load error:', data?.message)

          setError('loadFailed')

          return
        }

        /*
         * 잘못된 API 응답을
         * 정상적인 빈 배지 목록으로 처리하지 않는다.
         */
        if (!Array.isArray(data?.badges)) {
          setError('loadFailed')

          return
        }

        const badges = data.badges

        /*
         * 실제 이번 인증에서 지급된
         * UserBadge와 BadgeVersion을 모두 검사한다.
         */
        const awardedBadge = badges.find(
          (badge) =>
            badge.id === userBadgeId && badge.badgeVersionId === badgeVersionId,
        )

        if (!awardedBadge) {
          setError('badgeNotFound')

          return
        }

        /*
         * 실제 지급 버전 정보와
         * 응답의 배지 버전이 일치하는지 추가 확인한다.
         */
        if (!awardedBadge.badge || awardedBadge.badge.id !== badgeVersionId) {
          setError('badgeNotFound')

          return
        }

        if (!disposed && !controller.signal.aborted) {
          setItem(awardedBadge)
        }
      } catch (err) {
        if (disposed || controller.signal.aborted) {
          return
        }

        console.error('Badge achievement error:', err)

        setError('loadError')
      } finally {
        if (!disposed && !controller.signal.aborted) {
          setLoadedLocale(locale)
          setLoadedTarget(targetKey)

          setLoading(false)
        }
      }
    }

    void loadAwardedBadge()

    return () => {
      disposed = true

      controller.abort()
    }
  }, [accessToken, userBadgeId, badgeVersionId, retryCount, locale, targetKey])

  /*
   * 요청한 언어 및 배지 정보가
   * 현재 화면과 일치할 때만 표시한다.
   */
  const displayLoading =
    loading || loadedLocale !== locale || loadedTarget !== targetKey

  const displayItem = displayLoading ? null : item

  const displayError = displayLoading ? '' : error

  const difficulty = displayItem
    ? Math.min(5, Math.max(0, Math.floor(displayItem.badge.difficulty)))
    : 0

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-3xl border-0 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/70 backdrop:backdrop-blur-sm"
    >
      <div className="achievement-modal-enter relative overflow-hidden rounded-3xl bg-white">
        {/* 닫기 버튼 */}
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label={t('closeLabel')}
          className="absolute right-4 top-4 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-2xl font-bold text-slate-500 shadow-sm transition hover:bg-slate-100 hover:text-slate-900"
        >
          ×
        </button>

        {/* 상단 배경 및 축하 문구 */}
        <div className="relative overflow-hidden bg-linear-to-b from-sky-100 via-sky-50 to-white px-5 pb-6 pt-12 text-center sm:px-8">
          <div className="absolute -left-20 -top-20 h-48 w-48 rounded-full bg-sky-200/40 blur-2xl" />

          <div className="absolute -right-20 top-20 h-48 w-48 rounded-full bg-cyan-200/40 blur-2xl" />

          {displayItem && <CelebrationConfetti />}

          <div className="relative z-10">
            <p className="text-xs font-black tracking-[0.22em] text-sky-600 sm:text-sm">
              {t('eyebrow')}
            </p>

            <h2
              id={titleId}
              className="mt-3 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl"
            >
              {t('title')}
            </h2>

            <p className="mt-3 text-sm leading-6 text-slate-500">
              {t('description')}
            </p>
          </div>

          {/* 배지 로딩 */}
          {displayLoading && (
            <div
              role="status"
              className="relative flex min-h-64 flex-col items-center justify-center"
            >
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-sky-200 border-t-sky-600 motion-reduce:animate-none" />

              <p className="mt-5 text-sm font-bold text-slate-500">
                {t('loading')}
              </p>
            </div>
          )}

          {/* 실제 획득 배지 */}
          {!displayLoading && displayItem && (
            <div className="relative mt-5 flex min-h-64 items-center justify-center">
              {/* 배지 뒤쪽 빛 효과 */}
              <div
                aria-hidden="true"
                className="achievement-glow absolute h-52 w-52 rounded-full bg-sky-300/40 blur-3xl sm:h-64 sm:w-64"
              />

              <span
                aria-hidden="true"
                className="achievement-sparkle absolute left-[13%] top-[20%] text-3xl text-amber-400"
              >
                ✦
              </span>

              <span
                aria-hidden="true"
                className="achievement-sparkle absolute right-[13%] top-[18%] text-2xl text-sky-400"
                style={{
                  animationDelay: '0.4s',
                }}
              >
                ✦
              </span>

              <span
                aria-hidden="true"
                className="achievement-sparkle absolute bottom-[18%] left-[16%] text-xl text-sky-400"
                style={{
                  animationDelay: '0.8s',
                }}
              >
                ✧
              </span>

              <span
                aria-hidden="true"
                className="achievement-sparkle absolute bottom-[14%] right-[15%] text-3xl text-amber-400"
                style={{
                  animationDelay: '0.6s',
                }}
              >
                ✦
              </span>

              <div className="achievement-badge-enter relative z-10">
                <BadgeVisual badge={displayItem.badge} />
              </div>
            </div>
          )}

          {/* 배지 이름 및 난이도 */}
          {!displayLoading && displayItem && (
            <div className="achievement-text-enter relative z-10 mt-3">
              <p className="text-xs font-black tracking-[0.2em] text-sky-500">
                {t('newBadge')}
              </p>

              {/*
               * 현재 언어에 맞는 배지 이름.
               *
               * 실제 지급받은 BadgeVersion의
               * 번역을 표시한다.
               */}
              <h3 className="mt-2 wrap-break-word text-2xl font-black text-slate-900 sm:text-3xl">
                {displayItem.badge.name}
              </h3>

              {/*
               * 한국어 원본 배지 이름 병기.
               *
               * 외국어 화면에서만 표시하며
               * 번역된 이름과 원본 이름이 같으면
               * 중복 표시하지 않는다.
               *
               * 배지 장식장 및 기관 미리보기와
               * 동일한 글자 색상을 적용한다.
               */}
              {shouldShowOriginalName(displayItem.badge, locale) && (
                <p
                  lang="ko"
                  className="mt-2 wrap-break-word text-sm font-medium text-slate-700"
                >
                  {displayItem.badge.originalName}
                </p>
              )}

              {/* 배지 난이도 */}
              <div
                aria-label={cabinetT('badge.difficultyLabel', {
                  difficulty,
                })}
                className="mt-3 flex items-center justify-center gap-1 text-2xl"
              >
                {Array.from({ length: 5 }, (_, index) => (
                  <span
                    key={index}
                    className={
                      index < difficulty ? 'text-amber-400' : 'text-slate-200'
                    }
                  >
                    ★
                  </span>
                ))}
              </div>

              {/*
               * 현재 선택 언어의 Challenge 제목
               */}
              <p className="mt-3 wrap-break-word text-sm font-bold text-slate-500">
                {displayItem.challenge.title}
              </p>

              {/*
               * 현재 선택 언어의 배지 설명.
               *
               * 번역이 없다면 백엔드에서
               * 반환한 한국어 원본을 표시한다.
               */}
              {displayItem.badge.description && (
                <p className="mx-auto mt-3 max-w-sm whitespace-pre-wrap wrap-break-word text-sm leading-6 text-slate-600">
                  {displayItem.badge.description}
                </p>
              )}
            </div>
          )}

          {/* 배지 조회 실패 */}
          {!displayLoading && displayError && (
            <div
              role="alert"
              className="relative mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5"
            >
              <div className="text-4xl">🏅</div>

              <p className="mt-3 font-bold text-amber-800">{t('awarded')}</p>

              <p className="mt-2 text-sm leading-6 text-amber-700">
                {t('designLoadFailed')}
              </p>

              <p className="mt-2 text-xs text-amber-600">
                {t(`errors.${displayError}`)}
              </p>

              <button
                type="button"
                onClick={() => setRetryCount((current) => current + 1)}
                className="mt-4 rounded-xl border border-amber-300 bg-white px-5 py-2.5 text-sm font-bold text-amber-800 transition hover:bg-amber-100"
              >
                {t('retry')}
              </button>
            </div>
          )}
        </div>

        {/* 하단 이동 버튼 */}
        <div className="relative z-20 px-5 pb-6 sm:px-8 sm:pb-8">
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-sky-100 bg-sky-50 px-4 py-4 text-center">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-600 text-xs font-black text-white"
            >
              ✓
            </span>

            <p className="text-sm font-bold text-sky-700">{t('saved')}</p>
          </div>

          <Link
            href="/my/badges"
            onClick={onClose}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 px-5 py-4 text-sm font-black text-white shadow-lg shadow-sky-200/70 transition hover:bg-sky-700 sm:text-base"
          >
            <span aria-hidden="true">🏅</span>

            <span>{myT('badge.view')}</span>

            <span aria-hidden="true">→</span>
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="mt-3 w-full rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            {t('continueExploring')}
          </button>
        </div>
      </div>

      {/* 배지 획득 애니메이션 */}
      <style jsx>{`
        .achievement-modal-enter {
          animation: modalEnter 0.35s ease-out both;
        }

        .achievement-badge-enter {
          animation: badgeEnter 0.85s cubic-bezier(0.2, 0.8, 0.3, 1.2) both;
        }

        .achievement-text-enter {
          animation: textEnter 0.6s 0.35s ease-out both;
        }

        .achievement-glow {
          animation: glowPulse 2.5s ease-in-out infinite;
        }

        .achievement-sparkle {
          animation: sparkle 1.8s ease-in-out infinite;
        }

        .achievement-confetti {
          animation-name: confettiFall;
          animation-timing-function: linear;
          animation-fill-mode: both;
        }

        @keyframes modalEnter {
          from {
            opacity: 0;
            transform: translateY(20px) scale(0.96);
          }

          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes badgeEnter {
          0% {
            opacity: 0;
            transform: scale(0.15) rotate(-12deg);
          }

          65% {
            opacity: 1;
            transform: scale(1.12) rotate(3deg);
          }

          100% {
            opacity: 1;
            transform: scale(1) rotate(0deg);
          }
        }

        @keyframes textEnter {
          from {
            opacity: 0;
            transform: translateY(12px);
          }

          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes glowPulse {
          0%,
          100% {
            opacity: 0.45;
            transform: scale(0.9);
          }

          50% {
            opacity: 0.9;
            transform: scale(1.15);
          }
        }

        @keyframes sparkle {
          0%,
          100% {
            opacity: 0.25;
            transform: scale(0.65) rotate(0deg);
          }

          50% {
            opacity: 1;
            transform: scale(1.2) rotate(20deg);
          }
        }

        @keyframes confettiFall {
          0% {
            opacity: 0;
            translate: 0 -20px;
            rotate: 0deg;
          }

          10% {
            opacity: 1;
          }

          85% {
            opacity: 0.9;
          }

          100% {
            opacity: 0;
            translate: 20px 580px;
            rotate: 360deg;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .achievement-modal-enter,
          .achievement-badge-enter,
          .achievement-text-enter,
          .achievement-glow,
          .achievement-sparkle,
          .achievement-confetti {
            animation: none !important;
          }

          .achievement-confetti {
            display: none;
          }
        }
      `}</style>
    </dialog>
  )
}
