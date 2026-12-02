'use client'

import Link from 'next/link'
import { useTranslations, useLocale } from 'next-intl'
import { useParams, useRouter } from 'next/navigation'
import { ChangeEvent, useCallback, useEffect, useState } from 'react'

import ChallengeSummaryMap from '../../components/challenge-summary-map'
import MissionLocationMap from '../../components/mission-location-map'
import ChallengeRating from '../../components/challenge-rating'

import BadgeAchievementModal, {
  hasNewBadgeAward,
  type ChallengeCompletionResult,
} from '../../components/badge-achievement-modal'

import { API_BASE_URL } from '../../lib/api'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../../lib/api-error'

type VerificationMode = 'LOCATION_ONLY' | 'LOCATION_AND_QR' | 'LOCATION_OR_QR'

type ChallengeRouteMode = 'WALKING' | 'CYCLING' | 'DRIVING'

type UserRole = 'USER' | 'INSTITUTION' | 'ADMIN'

type LocalizedBadge = {
  locale: 'ko' | 'en' | 'ja' | 'zh-CN'
  name: string | null
  description: string | null
  originalName: string | null
  originalDescription: string | null
  hasTranslatedName: boolean
  hasTranslatedDescription: boolean
}

type Challenge = {
  id: number
  title: string
  description: string | null
  region: string | null
  status: string
  startAt: string | null
  endAt: string | null

  routeMode: ChallengeRouteMode

  hasCoverImage: boolean
  coverImageUrl: string | null

  coverPositionX: number
  coverPositionY: number

  institutionId: number

  averageRating?: number
  reviewCount?: number

  currentBadgeVersionId?: number | null
  difficulty?: number | null
  badgeBorderColor?: string | null
  badgeCenterType?: 'IMAGE' | 'ICON' | null
  badgeCenterImageUrl?: string | null
  badgeImageScale?: number
  badgeImagePositionX?: number
  badgeImagePositionY?: number
  badgeIcon?: string | null
  localizedBadge?: LocalizedBadge | null
}

type Mission = {
  id: number
  title: string
  description: string | null
  address: string | null

  hasPhotoImage: boolean
  photoImageUrl: string | null

  photoPositionX: number
  photoPositionY: number

  latitude: number
  longitude: number
  verificationRadius: number
  verificationMode: VerificationMode
  qrLocationNote: string | null
  qrActive: boolean
  qrAvailable: boolean
  sortOrder: number
  challengeId: number
}

type ChallengeDetailResponse = {
  challenge: Challenge
  missions: Mission[]
}

type Progress = {
  challengeId: number
  joined: boolean
  joinedAt: string | null
  totalMissionCount: number
  completedMissionCount: number
  progressPercent: number
  completed: boolean
  completedMissionIds: number[]
}

type AuthUser = {
  id: number
  role: UserRole
  nickname?: string
  email?: string
  institutionId?: number | null
}

type AuthMeResponse = {
  user: AuthUser
}

type MissionVerificationResult = {
  statusCode?: number
  code?: string
  message?: string | string[]
  error?: string

  challengeCompletion?: ChallengeCompletionResult

  verification?: {
    missionId?: number
    challengeId?: number
    verificationMode?: VerificationMode
    method?: 'LOCATION' | 'QR' | 'BOTH'
    locationVerified?: boolean
    qrVerified?: boolean
    distanceMeters?: number | null
    allowedRadiusMeters?: number
  }
}

type MyReviewEligibility = {
  canWriteReview: boolean
  canEditReview: boolean
}

type BadgeAchievementState = {
  userBadgeId: number
  badgeVersionId: number
  accessToken: string
}

type CompletionPhotoResponse = {
  statusCode?: number
  code?: string
  message?: string | string[]
  error?: string

  missionId: number
  completionId: number
  hasPhotoImage: boolean
  photoImageUrl: string | null
}

/*
 * 기존 화면 번역 키 또는
 * Backend 상세 오류 응답을 저장한다.
 *
 * 문자열:
 * 기존 ChallengeDetail 번역 키
 *
 * 객체:
 * Backend 오류 응답 + 기본 번역 키
 */
type LocalizedError =
  | string
  | {
      fallbackKey: string
      apiData: unknown
    }

type CompletionPhotoState = {
  loading: boolean
  saving: boolean
  deleting: boolean

  hasPhotoImage: boolean
  photoImageUrl: string | null

  selectedFile: File | null
  previewUrl: string | null

  error: LocalizedError
  message: string
}

const MAX_COMPLETION_PHOTO_SIZE = 10 * 1024 * 1024

const ALLOWED_COMPLETION_PHOTO_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

function createEmptyCompletionPhotoState(): CompletionPhotoState {
  return {
    loading: false,
    saving: false,
    deleting: false,

    hasPhotoImage: false,
    photoImageUrl: null,

    selectedFile: null,
    previewUrl: null,

    error: '',
    message: '',
  }
}

/*
 * Backend API 오류 기록
 *
 * 예상된 API 실패는 console.warn으로 기록하고
 * 사용자에게는 번역된 오류 메시지를 표시한다.
 */
function logApiError(context: string, response: Response, data: unknown) {
  console.warn(context, {
    statusCode: response.status,
    code: getApiErrorCode(data),
    message: getApiErrorMessage(data),
  })
}

/*
 * Mission 관광지 대표사진
 */
function MissionPhoto({
  mission,
  completed,
}: {
  mission: Mission
  completed: boolean
}) {
  const t = useTranslations('ChallengeDetail')

  const [imageError, setImageError] = useState(false)

  useEffect(() => {
    setImageError(false)
  }, [mission.photoImageUrl])

  const canDisplay = Boolean(mission.photoImageUrl) && !imageError

  return (
    <div className="relative h-44 self-start overflow-hidden bg-slate-100 sm:h-48">
      {canDisplay ? (
        <img
          src={mission.photoImageUrl!}
          alt={t('missionPhotoAlt', {
            name: mission.title,
          })}
          onError={() => setImageError(true)}
          className={`h-full w-full object-cover transition ${
            completed ? 'brightness-90' : ''
          }`}
          style={{
            objectPosition: `${mission.photoPositionX}% ${mission.photoPositionY}%`,
          }}
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center px-3 text-center">
          <span className="text-3xl" aria-hidden="true">
            🏞️
          </span>

          <p className="mt-2 text-xs font-bold text-slate-600">
            {!mission.hasPhotoImage
              ? t('missionPhotoMissing')
              : t('missionPhotoFailed')}
          </p>
        </div>
      )}

      <div className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-1 text-xs font-bold text-white backdrop-blur">
        {t('destination')}
      </div>

      {completed && (
        <div className="absolute right-2 top-2 flex items-center gap-1.5 rounded-full bg-emerald-500 px-2 py-1 text-xs font-bold text-white shadow">
          <span>✓</span>
          <span>{t('completed')}</span>
        </div>
      )}
    </div>
  )
}

/*
 * USER가 Mission 완료 후 등록한 개인 사진
 */
function CompletionPhotoPreview({
  missionTitle,
  photoImageUrl,
}: {
  missionTitle: string
  photoImageUrl: string
}) {
  const t = useTranslations('ChallengeDetail')

  const [imageError, setImageError] = useState(false)

  useEffect(() => {
    setImageError(false)
  }, [photoImageUrl])

  if (imageError) {
    return (
      <div className="flex h-52 items-center justify-center rounded-2xl bg-slate-100 px-6 text-center">
        <p className="text-sm font-semibold text-slate-500">
          {t('photoFailed')}
        </p>
      </div>
    )
  }

  return (
    <div className="relative overflow-hidden rounded-2xl bg-slate-100">
      <img
        src={photoImageUrl}
        alt={t('completionPhotoAlt', {
          name: missionTitle,
        })}
        onError={() => setImageError(true)}
        className="h-64 w-full object-cover sm:h-80"
      />

      <div className="absolute left-4 top-4 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
        {t('myPhoto')}
      </div>
    </div>
  )
}

/*
 * 현재 운영 중인 완료 배지 미리보기.
 * 배지 번역은 현재 지급 버전의 localizedBadge를 사용한다.
 * 이미 완료한 여행자의 실제 보유 배지는 장식장에서 확인한다.
 */
const REWARD_COPY = {
  ko: {
    title: '챌린지 완료 배지',
    description: '현재 챌린지를 완료하면 받을 수 있는 배지입니다.',
    completedDescription:
      '현재 지급 중인 배지입니다. 실제 획득한 배지는 장식장에서 확인할 수 있습니다.',
    cabinet: '내 배지 장식장',
    difficulty: '난이도',
  },
  en: {
    title: 'Challenge completion badge',
    description: 'Complete this challenge to earn the current reward badge.',
    completedDescription:
      'This is the current reward badge. Check your collection for the badge you actually earned.',
    cabinet: 'My badge collection',
    difficulty: 'Difficulty',
  },
  ja: {
    title: 'チャレンジ達成バッジ',
    description: 'このチャレンジを達成すると獲得できる現在のバッジです。',
    completedDescription:
      '現在の報酬バッジです。実際に獲得したバッジはコレクションで確認できます。',
    cabinet: 'マイバッジコレクション',
    difficulty: '難易度',
  },
  'zh-CN': {
    title: '挑战完成徽章',
    description: '完成此挑战即可获得当前奖励徽章。',
    completedDescription:
      '这是当前奖励徽章。实际获得的徽章可在我的收藏中查看。',
    cabinet: '我的徽章收藏',
    difficulty: '难度',
  },
} as const

function RewardBadgePreview({
  challenge,
  missionCount,
  locale,
  completed,
}: {
  challenge: Challenge
  missionCount: number
  locale: string
  completed: boolean
}) {
  const copy = REWARD_COPY[locale as keyof typeof REWARD_COPY] ?? REWARD_COPY.ko
  const badge = challenge.localizedBadge
  const difficulty = challenge.difficulty
  const borderColor = challenge.badgeBorderColor

  // 기존 ACTIVE 챌린지의 디자인 설정과 미션 수를 사용한다.
  // 번역 데이터 또는 필수 설정이 없는 경우 미리보기를 표시하지 않는다.
  if (
    !challenge.currentBadgeVersionId ||
    !badge ||
    badge.locale !== locale ||
    !badge.name?.trim() ||
    typeof difficulty !== 'number' ||
    !Number.isInteger(difficulty) ||
    difficulty < 1 ||
    difficulty > 5 ||
    !borderColor ||
    !/^#[0-9a-f]{6}$/i.test(borderColor) ||
    (challenge.badgeCenterType !== 'IMAGE' &&
      challenge.badgeCenterType !== 'ICON') ||
    missionCount < 1
  ) {
    return null
  }

  const path =
    missionCount <= 2
      ? 'M100 12 A88 88 0 1 1 99.99 12 Z'
      : missionCount === 3
        ? 'M100 14 L184 170 L16 170 Z'
        : missionCount === 4
          ? 'M100 10 L190 100 L100 190 L10 100 Z'
          : missionCount === 5
            ? 'M100 10 L186 73 L153 175 L47 175 L14 73 Z'
            : missionCount === 6
              ? 'M50 14 L150 14 L190 100 L150 186 L50 186 L10 100 Z'
              : 'M100 10 L178 38 L168 122 C160 158 132 181 100 190 C68 181 40 158 32 122 L22 38 Z'

  const icon =
    challenge.badgeIcon === 'PALACE'
      ? '🏯'
      : challenge.badgeIcon === 'BICYCLE'
        ? '🚲'
        : challenge.badgeIcon === 'MOUNTAIN'
          ? '⛰️'
          : challenge.badgeIcon === 'SEA'
            ? '🌊'
            : '🏅'

  const scale = Math.max(40, Math.min(100, challenge.badgeImageScale ?? 100))
  const positionX = Math.max(
    0,
    Math.min(100, challenge.badgeImagePositionX ?? 50),
  )
  const positionY = Math.max(
    0,
    Math.min(100, challenge.badgeImagePositionY ?? 50),
  )
  const imageSize = (176 * scale) / 100
  const imageX = 12 + ((176 - imageSize) * positionX) / 100
  const imageY = 12 + ((176 - imageSize) * positionY) / 100
  const clipId = `reward-badge-clip-${challenge.id}`
  const showOriginal =
    locale !== 'ko' &&
    badge.hasTranslatedName &&
    Boolean(badge.originalName?.trim()) &&
    badge.originalName?.trim() !== badge.name.trim()

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-base font-extrabold text-slate-900">{copy.title}</h2>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        {completed ? copy.completedDescription : copy.description}
      </p>
      <div className="mt-3 flex flex-col items-center gap-3 rounded-xl bg-slate-50 p-3">
        <div className="relative h-24 w-24 shrink-0">
          <svg
            viewBox="0 0 200 200"
            className="h-full w-full drop-shadow-lg"
            role="img"
            aria-label={badge.name}
          >
            <defs>
              <clipPath id={clipId}>
                <path d={path} />
              </clipPath>
            </defs>
            <path d={path} fill="#FFFFFF" />
            {challenge.badgeCenterType === 'IMAGE' &&
              challenge.badgeCenterImageUrl && (
                <image
                  href={challenge.badgeCenterImageUrl}
                  x={imageX}
                  y={imageY}
                  width={imageSize}
                  height={imageSize}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#${clipId})`}
                />
              )}
            <path
              d={path}
              fill="none"
              stroke={borderColor}
              strokeWidth="12"
              strokeLinejoin="round"
            />
          </svg>
          {challenge.badgeCenterType === 'ICON' && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center text-3xl"
              aria-hidden="true"
            >
              {icon}
            </div>
          )}
        </div>
        <div className="w-full min-w-0 text-center">
          <h3 className="wrap-break-word text-base font-extrabold text-slate-900">
            {badge.name}
          </h3>
          {showOriginal && (
            <p
              lang="ko"
              className="mt-1 wrap-break-word text-sm font-medium text-slate-700"
            >
              {badge.originalName}
            </p>
          )}
          <p
            className="mt-1 text-base tracking-wide text-amber-500"
            aria-label={`${copy.difficulty}: ${difficulty}/5`}
          >
            {'★'.repeat(difficulty)}
          </p>
          {badge.description && (
            <p className="mt-2 whitespace-pre-wrap wrap-break-word text-xs leading-5 text-slate-600">
              {badge.description}
            </p>
          )}
          {completed && (
            <Link
              href="/my/badges"
              className="mt-3 inline-flex text-sm font-bold text-sky-700 hover:text-sky-900"
            >
              {copy.cabinet} →
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}

export default function ChallengeDetailPage() {
  const t = useTranslations('ChallengeDetail')

  const apiErrorT = useTranslations('ApiErrors')

  const homeT = useTranslations('Home')

  const locale = useLocale()

  const params = useParams()

  const router = useRouter()

  const challengeId = Array.isArray(params.id) ? params.id[0] : params.id

  const [challenge, setChallenge] = useState<Challenge | null>(null)

  const [missions, setMissions] = useState<Mission[]>([])

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)

  const [progress, setProgress] = useState<Progress | null>(null)

  const [reviewRefreshKey, setReviewRefreshKey] = useState(0)

  const [reviewEligibility, setReviewEligibility] =
    useState<MyReviewEligibility | null>(null)

  const [loading, setLoading] = useState(true)

  const [progressLoading, setProgressLoading] = useState(false)

  const [joining, setJoining] = useState(false)

  const [error, setError] = useState<LocalizedError>('')

  const [joinError, setJoinError] = useState<LocalizedError>('')

  const [verifyingMissionId, setVerifyingMissionId] = useState<number | null>(
    null,
  )

  /*
   * Mission별 인증 오류
   *
   * 기존 번역 키와 Backend 상세 오류를
   * 모두 저장할 수 있다.
   */
  const [missionErrors, setMissionErrors] = useState<
    Record<number, LocalizedError>
  >({})

  const [missionDistances, setMissionDistances] = useState<
    Record<number, number>
  >({})

  const [missionMessages, setMissionMessages] = useState<
    Record<number, string>
  >({})

  /*
   * 신규 배지 획득 팝업
   */
  const [badgeAchievement, setBadgeAchievement] =
    useState<BadgeAchievementState | null>(null)

  /*
   * 웹 내부 QR 스캐너
   */
  const [qrScannerMissionId, setQrScannerMissionId] = useState<number | null>(
    null,
  )

  const [qrScannerStarting, setQrScannerStarting] = useState(false)

  const [qrScannerError, setQrScannerError] = useState('')

  /*
   * Mission 지도 접기 / 펼치기
   */
  const [expandedMaps, setExpandedMaps] = useState<Record<number, boolean>>({})

  /*
   * USER Mission 완료사진 상태
   */
  const [completionPhotos, setCompletionPhotos] = useState<
    Record<number, CompletionPhotoState>
  >({})

  /*
   * 등록된 완료사진 보기 / 관리 모달
   */
  const [completionPhotoModalMissionId, setCompletionPhotoModalMissionId] =
    useState<number | null>(null)

  /*
   * 오류 메시지 번역
   *
   * Backend 오류 코드가 등록되어 있으면
   * ApiErrors 번역을 우선 사용한다.
   *
   * 오류 코드가 없거나 등록되지 않았다면
   * 기존 ChallengeDetail 번역을 사용한다.
   *
   * distanceMeters, allowedRadiusMeters 등
   * details 값은 translateApiError가 전달한다.
   */
  function getLocalizedErrorMessage(
    errorState: LocalizedError | undefined,
    defaultKey?: string,
  ): string {
    if (!errorState) {
      return defaultKey ? t(defaultKey) : ''
    }

    if (typeof errorState === 'string') {
      return t(errorState)
    }

    return translateApiError(
      errorState.apiData,
      apiErrorT,
      t(errorState.fallbackKey),
    )
  }

  const updateCompletionPhotoState = useCallback(
    (missionId: number, patch: Partial<CompletionPhotoState>) => {
      setCompletionPhotos((current) => ({
        ...current,

        [missionId]: {
          ...(current[missionId] ?? createEmptyCompletionPhotoState()),

          ...patch,
        },
      }))
    },
    [],
  )

  /*
   * 완료된 Mission들의 USER 완료사진 조회
   */
  const loadCompletionPhotos = useCallback(
    async (accessToken: string, missionIds: number[]) => {
      if (missionIds.length === 0) {
        return
      }

      await Promise.all(
        missionIds.map(async (missionId) => {
          updateCompletionPhotoState(missionId, {
            loading: true,
            error: '',
          })

          try {
            const response = await fetch(
              `${API_BASE_URL}/mission-completions/${missionId}/photo`,
              {
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                },

                cache: 'no-store',
              },
            )

            if (response.status === 401) {
              sessionStorage.removeItem('accessToken')
              sessionStorage.removeItem('user')

              updateCompletionPhotoState(missionId, {
                loading: false,
              })

              return
            }

            const data = (await response
              .json()
              .catch(() => null)) as CompletionPhotoResponse | null

            /*
             * 완료사진 조회 실패
             *
             * 기존 오류 키뿐 아니라
             * Backend 오류 응답도 보존한다.
             */
            if (!response.ok) {
              logApiError('Completion photo load failed:', response, data)

              updateCompletionPhotoState(missionId, {
                loading: false,

                error: {
                  fallbackKey: 'photoLoadError',
                  apiData: data,
                },
              })

              return
            }

            updateCompletionPhotoState(missionId, {
              loading: false,

              hasPhotoImage: Boolean(data?.hasPhotoImage),

              photoImageUrl: data?.photoImageUrl ?? null,

              error: '',
            })
          } catch (err) {
            console.error('Completion photo load error:', err)

            updateCompletionPhotoState(missionId, {
              loading: false,
              error: 'photoLoadError',
            })
          }
        }),
      )
    },
    [updateCompletionPhotoState],
  )

  /*
   * Challenge 참여 및 진행률 조회
   */
  const loadProgress = useCallback(
    async (accessToken: string, id: string) => {
      setProgressLoading(true)

      try {
        const response = await fetch(
          `${API_BASE_URL}/challenges/${id}/progress`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },

            cache: 'no-store',
          },
        )

        if (response.status === 401) {
          sessionStorage.removeItem('accessToken')
          sessionStorage.removeItem('user')

          setCurrentUser(null)
          setProgress(null)

          return
        }

        if (!response.ok) {
          return
        }

        const data = (await response.json()) as Progress

        setProgress(data)

        await loadCompletionPhotos(accessToken, data.completedMissionIds ?? [])
      } catch {
        // 공개 Challenge 화면 자체는 유지한다.
      } finally {
        setProgressLoading(false)
      }
    },
    [loadCompletionPhotos],
  )

  /*
   * Challenge 상세 페이지 초기 조회
   */
  useEffect(() => {
    const controller = new AbortController()

    async function loadPage() {
      if (!challengeId) {
        setError('invalidChallenge')
        setLoading(false)

        return
      }

      setError('')

      try {
        const challengeResponse = await fetch(
          `${API_BASE_URL}/challenges/${challengeId}?locale=${encodeURIComponent(locale)}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          },
        )

        if (controller.signal.aborted) return

        if (!challengeResponse.ok) {
          const errorData = await challengeResponse.json().catch(() => null)

          if (controller.signal.aborted) return

          logApiError('Challenge load failed:', challengeResponse, errorData)

          setError({
            fallbackKey:
              challengeResponse.status === 404 ? 'notFound' : 'loadFailed',

            apiData: errorData,
          })

          return
        }

        const challengeData =
          (await challengeResponse.json()) as ChallengeDetailResponse

        if (controller.signal.aborted) return

        setChallenge({
          ...challengeData.challenge,

          hasCoverImage: Boolean(challengeData.challenge.hasCoverImage),

          routeMode:
            challengeData.challenge.routeMode === 'CYCLING' ||
            challengeData.challenge.routeMode === 'DRIVING'
              ? challengeData.challenge.routeMode
              : 'WALKING',

          coverImageUrl: challengeData.challenge.coverImageUrl ?? null,

          coverPositionX:
            typeof challengeData.challenge.coverPositionX === 'number'
              ? challengeData.challenge.coverPositionX
              : 50,

          coverPositionY:
            typeof challengeData.challenge.coverPositionY === 'number'
              ? challengeData.challenge.coverPositionY
              : 50,
        })

        setMissions(
          Array.isArray(challengeData.missions)
            ? challengeData.missions.map((mission) => ({
                ...mission,

                hasPhotoImage: Boolean(mission.hasPhotoImage),

                photoImageUrl: mission.photoImageUrl ?? null,

                photoPositionX:
                  typeof mission.photoPositionX === 'number'
                    ? mission.photoPositionX
                    : 50,

                photoPositionY:
                  typeof mission.photoPositionY === 'number'
                    ? mission.photoPositionY
                    : 50,
              }))
            : [],
        )

        const accessToken = sessionStorage.getItem('accessToken')

        if (!accessToken) {
          setCurrentUser(null)
          setProgress(null)
          return
        }

        const meResponse = await fetch(`${API_BASE_URL}/auth/me`, {
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        })

        if (controller.signal.aborted) return

        if (meResponse.status === 401) {
          sessionStorage.removeItem('accessToken')
          sessionStorage.removeItem('user')
          setCurrentUser(null)
          setProgress(null)

          return
        }

        if (!meResponse.ok) {
          return
        }

        const meData = (await meResponse.json()) as AuthMeResponse

        if (controller.signal.aborted) return

        const user = meData.user

        setCurrentUser(user)

        if (user.role === 'USER') {
          await loadProgress(accessToken, challengeId)
        }
      } catch (err) {
        if (controller.signal.aborted) return

        console.error('Challenge page load error:', err)

        setError('loadError')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadPage()

    return () => controller.abort()
  }, [challengeId, locale, loadProgress])

  /*
   * 기존 후기 API를 기준으로
   * 후기 버튼 문구 결정
   */
  useEffect(() => {
    setReviewEligibility(null)

    if (!challengeId || currentUser?.role !== 'USER') {
      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      return
    }

    const controller = new AbortController()

    async function loadReviewEligibility() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/challenges/${challengeId}/reviews/me`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },

            cache: 'no-store',

            signal: controller.signal,
          },
        )

        if (!response.ok || controller.signal.aborted) {
          return
        }

        const data = (await response.json()) as MyReviewEligibility

        if (!controller.signal.aborted) {
          setReviewEligibility({
            canWriteReview: data.canWriteReview === true,

            canEditReview: data.canEditReview === true,
          })
        }
      } catch {
        // 후기 작성 권한 조회에 실패해도
        // 공개 후기 열람은 유지한다.
      }
    }

    void loadReviewEligibility()

    return () => controller.abort()
  }, [challengeId, currentUser?.id, currentUser?.role, reviewRefreshKey])

  /*
   * 브라우저 뒤로 가기로 복원된 화면의
   * 별점과 후기 작성 상태 갱신
   */
  useEffect(() => {
    if (!challengeId) {
      return
    }

    const controller = new AbortController()

    function refreshAfterRestore(event: PageTransitionEvent) {
      if (!event.persisted) {
        return
      }

      setReviewRefreshKey((current) => current + 1)

      void fetch(
        `${API_BASE_URL}/challenges/${challengeId}?locale=${encodeURIComponent(locale)}`,
        {
          cache: 'no-store',

          signal: controller.signal,
        },
      )
        .then(async (response) => {
          if (!response.ok) {
            return
          }

          const data = (await response.json()) as ChallengeDetailResponse

          if (controller.signal.aborted) {
            return
          }

          setChallenge((current) =>
            current && current.id === data.challenge.id
              ? {
                  ...current,

                  averageRating: data.challenge.averageRating,

                  reviewCount: data.challenge.reviewCount,
                }
              : current,
          )
        })
        .catch(() => undefined)
    }

    window.addEventListener('pageshow', refreshAfterRestore)

    return () => {
      controller.abort()

      window.removeEventListener('pageshow', refreshAfterRestore)
    }
  }, [challengeId, locale])

  /*
   * Challenge 참여
   */
  async function handleJoin() {
    if (!challengeId || joining) {
      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.push('/login')

      return
    }

    setJoining(true)
    setJoinError('')

    try {
      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}/join`,
        {
          method: 'POST',

          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      if (response.status === 401) {
        sessionStorage.removeItem('accessToken')
        sessionStorage.removeItem('user')

        router.push('/login')

        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        logApiError('Challenge join failed:', response, data)

        setJoinError({
          fallbackKey: 'joinFailed',
          apiData: data,
        })

        return
      }

      await loadProgress(accessToken, challengeId)
    } catch (err) {
      console.error('Challenge join error:', err)

      setJoinError('joinError')
    } finally {
      setJoining(false)
    }
  }

  /*
   * 현재 위치 조회
   */
  function getCurrentPosition() {
    return new Promise<GeolocationPosition>((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('geoUnsupported'))

        return
      }

      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,

        timeout: 15_000,

        maximumAge: 0,
      })
    })
  }

  /*
   * 브라우저 위치 오류 코드 처리
   *
   * 브라우저의 위치 권한 및 GPS 오류는
   * Backend 오류 코드와 구분한다.
   */
  function getGeolocationErrorMessage(error: unknown) {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      switch (error.code) {
        case 1:
          return 'geoDenied'

        case 2:
          return 'geoUnavailable'

        case 3:
          return 'geoTimeout'
      }
    }

    if (error instanceof Error && error.message === 'geoUnsupported') {
      return 'geoUnsupported'
    }

    return 'geoFailed'
  }

  /*
   * QR 코드에서 Mission 인증 경로 추출
   */
  function getCheckinPathFromQr(decodedText: string) {
    const value = decodedText.trim()

    if (!value) {
      return null
    }

    try {
      const url = new URL(value, window.location.origin)

      const match = url.pathname.match(/^\/checkin\/([^/?#]+)\/?$/)

      if (!match?.[1]) {
        return null
      }

      return `/checkin/${match[1]}`
    } catch {
      return null
    }
  }

  /*
   * QR 스캐너 열기
   */
  function openQrScanner(mission: Mission) {
    if (verifyingMissionId !== null) {
      return
    }

    if (!mission.qrActive || !mission.qrAvailable) {
      setMissionErrors((current) => ({
        ...current,

        [mission.id]: 'qrMissing',
      }))

      return
    }

    setMissionErrors((current) => ({
      ...current,

      [mission.id]: '',
    }))

    setQrScannerError('')
    setQrScannerMissionId(mission.id)
  }

  /*
   * QR 스캐너 닫기
   */
  function closeQrScanner() {
    setQrScannerMissionId(null)
    setQrScannerStarting(false)
    setQrScannerError('')
  }

  /*
   * QR 스캐너 실행 및 종료 처리
   */
  useEffect(() => {
    if (qrScannerMissionId === null) {
      return
    }

    let disposed = false

    let handled = false

    let scanner: import('html5-qrcode').Html5Qrcode | null = null

    async function startScanner() {
      setQrScannerStarting(true)
      setQrScannerError('')

      try {
        const { Html5Qrcode } = await import('html5-qrcode')

        if (disposed) {
          return
        }

        scanner = new Html5Qrcode('tripquest-qr-reader')

        await scanner.start(
          {
            facingMode: 'environment',
          },
          {
            fps: 10,

            qrbox: {
              width: 240,
              height: 240,
            },
          },
          (decodedText) => {
            if (handled) {
              return
            }

            const checkinPath = getCheckinPathFromQr(decodedText)

            if (!checkinPath) {
              setQrScannerError('qrInvalid')

              return
            }

            handled = true

            void (async () => {
              try {
                await scanner?.stop()
              } catch {
                // 이미 중지된 경우 무시
              }

              try {
                scanner?.clear()
              } catch {
                // 정리 중 오류는 화면 이동을 막지 않는다.
              }

              if (disposed) {
                return
              }

              setQrScannerMissionId(null)
              setQrScannerStarting(false)
              setQrScannerError('')

              router.push(checkinPath)
            })()
          },
          () => {
            // QR 미검출 오류는 사용자에게 표시하지 않는다.
          },
        )

        if (!disposed) {
          setQrScannerStarting(false)
        }
      } catch (err) {
        if (disposed) {
          return
        }

        setQrScannerStarting(false)

        console.error('Camera start error:', err)

        setQrScannerError('cameraFailed')
      }
    }

    void startScanner()

    return () => {
      disposed = true

      const activeScanner = scanner

      if (!activeScanner) {
        return
      }

      void activeScanner
        .stop()
        .catch(() => undefined)
        .finally(() => {
          try {
            activeScanner.clear()
          } catch {
            // 정리 중 오류 무시
          }
        })
    }
  }, [qrScannerMissionId, router])

  /*
   * Mission 위치 인증
   */
  async function handleLocationVerification(mission: Mission) {
    if (
      !challengeId ||
      verifyingMissionId !== null ||
      qrScannerMissionId !== null
    ) {
      return
    }

    if (!currentUser) {
      router.push('/login')

      return
    }

    if (currentUser.role !== 'USER') {
      setMissionErrors((current) => ({
        ...current,

        [mission.id]: 'travelerOnly',
      }))

      return
    }

    if (!progress?.joined) {
      setMissionErrors((current) => ({
        ...current,

        [mission.id]: 'joinFirst',
      }))

      return
    }

    if (isMissionCompleted(mission.id)) {
      return
    }

    if (mission.verificationMode === 'LOCATION_AND_QR') {
      setMissionErrors((current) => ({
        ...current,

        [mission.id]: 'bothRequired',
      }))

      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.push('/login')

      return
    }

    setVerifyingMissionId(mission.id)

    setMissionErrors((current) => ({
      ...current,

      [mission.id]: '',
    }))

    setMissionMessages((current) => ({
      ...current,

      [mission.id]: '',
    }))

    try {
      /*
       * 브라우저 GPS 위치 조회
       *
       * 위치 권한 오류와 API 인증 오류를
       * 서로 분리하여 처리한다.
       */
      let position: GeolocationPosition

      try {
        position = await getCurrentPosition()
      } catch (err) {
        setMissionErrors((current) => ({
          ...current,

          [mission.id]: getGeolocationErrorMessage(err),
        }))

        return
      }

      const latitude = position.coords.latitude

      const longitude = position.coords.longitude

      const accuracy = position.coords.accuracy

      const response = await fetch(
        `${API_BASE_URL}/mission-completions/verify`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',

            Authorization: `Bearer ${accessToken}`,
          },

          body: JSON.stringify({
            missionId: mission.id,

            latitude,

            longitude,

            accuracy,
          }),
        },
      )

      /*
       * 기존 로그인 세션 만료 처리 유지
       */
      if (response.status === 401) {
        sessionStorage.removeItem('accessToken')
        sessionStorage.removeItem('user')

        router.push('/login')

        return
      }

      const data = (await response
        .json()
        .catch(() => null)) as MissionVerificationResult | null

      /*
       * Backend Mission 인증 실패
       *
       * 인증 반경 초과,
       * GPS 정확도 부족,
       * 이미 완료한 Mission,
       * 비활성 Mission,
       * Challenge 미참여 등
       * 상세 오류를 현재 언어로 표시한다.
       */
      if (!response.ok) {
        logApiError('Mission verification failed:', response, data)

        setMissionErrors((current) => ({
          ...current,

          [mission.id]: {
            fallbackKey: 'verifyFailed',
            apiData: data,
          },
        }))

        return
      }

      /*
       * 기존 인증 성공 처리 유지
       */
      const distanceMeters = data?.verification?.distanceMeters

      const successMessage =
        typeof distanceMeters === 'number' ? 'verifiedDistance' : 'verified'

      if (typeof distanceMeters === 'number') {
        setMissionDistances((current) => ({
          ...current,

          [mission.id]: distanceMeters,
        }))
      }

      setMissionMessages((current) => ({
        ...current,

        [mission.id]: successMessage,
      }))

      /*
       * 실제 신규 배지 획득 여부 확인
       */
      const challengeCompletion = data?.challengeCompletion

      if (hasNewBadgeAward(challengeCompletion)) {
        setBadgeAchievement({
          userBadgeId: challengeCompletion.userBadgeId,

          badgeVersionId: challengeCompletion.badgeVersionId,

          accessToken,
        })
      }

      /*
       * Challenge 최초 완료 후
       * 후기 작성 자격 갱신
       */
      if (challengeCompletion?.justCompleted) {
        setReviewRefreshKey((current) => current + 1)
      }

      /*
       * 기존 진행률 및 완료사진 갱신
       */
      await loadProgress(accessToken, challengeId)
    } catch (err) {
      console.error('Mission verification request error:', err)

      setMissionErrors((current) => ({
        ...current,

        [mission.id]: 'verifyError',
      }))
    } finally {
      setVerifyingMissionId(null)
    }
  }

  /*
   * 완료사진 선택
   */
  function handleCompletionPhotoSelect(
    missionId: number,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0]

    event.target.value = ''

    if (!file) {
      return
    }

    const currentPhotoState = completionPhotos[missionId]

    if (currentPhotoState?.saving || currentPhotoState?.deleting) {
      return
    }

    if (!ALLOWED_COMPLETION_PHOTO_TYPES.has(file.type)) {
      updateCompletionPhotoState(missionId, {
        error: 'invalidPhoto',

        message: '',
      })

      return
    }

    if (file.size <= 0) {
      updateCompletionPhotoState(missionId, {
        error: 'emptyPhoto',

        message: '',
      })

      return
    }

    if (file.size > MAX_COMPLETION_PHOTO_SIZE) {
      updateCompletionPhotoState(missionId, {
        error: 'photoTooLarge',

        message: '',
      })

      return
    }

    const previousPreviewUrl = currentPhotoState?.previewUrl ?? null

    if (previousPreviewUrl) {
      URL.revokeObjectURL(previousPreviewUrl)
    }

    const previewUrl = URL.createObjectURL(file)

    updateCompletionPhotoState(missionId, {
      selectedFile: file,

      previewUrl,

      error: '',
      message: '',
    })
  }

  /*
   * 완료사진 선택 취소
   */
  function cancelCompletionPhotoSelection(missionId: number) {
    const photoState = completionPhotos[missionId]

    if (photoState?.saving || photoState?.deleting) {
      return
    }

    const previewUrl = photoState?.previewUrl

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }

    updateCompletionPhotoState(missionId, {
      selectedFile: null,

      previewUrl: null,

      error: '',
      message: '',
    })
  }

  /*
   * 완료사진 등록 및 변경
   */
  async function handleCompletionPhotoUpload(missionId: number) {
    const photoState =
      completionPhotos[missionId] ?? createEmptyCompletionPhotoState()

    if (photoState.saving || photoState.deleting) {
      return
    }

    if (!photoState.selectedFile) {
      updateCompletionPhotoState(missionId, {
        error: 'selectPhotoFirst',

        message: '',
      })

      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.push('/login')

      return
    }

    updateCompletionPhotoState(missionId, {
      saving: true,

      error: '',
      message: '',
    })

    try {
      const formData = new FormData()

      formData.append('photoImage', photoState.selectedFile)

      const response = await fetch(
        `${API_BASE_URL}/mission-completions/${missionId}/photo`,
        {
          method: 'POST',

          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          body: formData,
        },
      )

      if (response.status === 401) {
        sessionStorage.removeItem('accessToken')
        sessionStorage.removeItem('user')

        router.push('/login')

        return
      }

      const data = (await response
        .json()
        .catch(() => null)) as CompletionPhotoResponse | null

      /*
       * 완료사진 등록 및 교체 실패
       */
      if (!response.ok) {
        logApiError('Completion photo upload failed:', response, data)

        updateCompletionPhotoState(missionId, {
          error: {
            fallbackKey: 'photoUploadFailed',
            apiData: data,
          },
        })

        return
      }

      if (photoState.previewUrl) {
        URL.revokeObjectURL(photoState.previewUrl)
      }

      updateCompletionPhotoState(missionId, {
        hasPhotoImage: true,

        photoImageUrl: data?.photoImageUrl ?? null,

        selectedFile: null,

        previewUrl: null,

        error: '',

        message: 'photoUploaded',
      })

      /*
       * Storage 등록은 완료되었지만
       * Signed URL이 없는 경우 다시 조회한다.
       */
      if (!data?.photoImageUrl) {
        await loadCompletionPhotos(accessToken, [missionId])
      }
    } catch (err) {
      console.error('Completion photo upload error:', err)

      updateCompletionPhotoState(missionId, {
        error: 'photoUploadError',
      })
    } finally {
      updateCompletionPhotoState(missionId, {
        saving: false,
      })
    }
  }

  /*
   * 완료사진 삭제
   *
   * Mission 완료 기록은 유지한다.
   */
  async function handleCompletionPhotoDelete(missionId: number) {
    const photoState = completionPhotos[missionId]

    if (photoState?.saving || photoState?.deleting) {
      return
    }

    const confirmed = window.confirm(t('confirmDelete'))

    if (!confirmed) {
      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.push('/login')

      return
    }

    updateCompletionPhotoState(missionId, {
      deleting: true,

      error: '',
      message: '',
    })

    try {
      const response = await fetch(
        `${API_BASE_URL}/mission-completions/${missionId}/photo`,
        {
          method: 'DELETE',

          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      if (response.status === 401) {
        sessionStorage.removeItem('accessToken')
        sessionStorage.removeItem('user')

        router.push('/login')

        return
      }

      const data = (await response
        .json()
        .catch(() => null)) as CompletionPhotoResponse | null

      /*
       * 완료사진 삭제 실패
       */
      if (!response.ok) {
        logApiError('Completion photo delete failed:', response, data)

        updateCompletionPhotoState(missionId, {
          error: {
            fallbackKey: 'photoDeleteFailed',
            apiData: data,
          },
        })

        return
      }

      const previewUrl = completionPhotos[missionId]?.previewUrl

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }

      updateCompletionPhotoState(missionId, {
        hasPhotoImage: false,

        photoImageUrl: null,

        selectedFile: null,

        previewUrl: null,

        error: '',

        message: 'photoDeleted',
      })

      setCompletionPhotoModalMissionId((current) =>
        current === missionId ? null : current,
      )
    } catch (err) {
      console.error('Completion photo delete error:', err)

      updateCompletionPhotoState(missionId, {
        error: 'photoDeleteError',
      })
    } finally {
      updateCompletionPhotoState(missionId, {
        deleting: false,
      })
    }
  }

  /*
   * Mission 지도 접기 / 펼치기
   */
  function toggleMissionMap(missionId: number) {
    setExpandedMaps((current) => ({
      ...current,

      [missionId]: !current[missionId],
    }))
  }

  /*
   * 현재 언어에 따른 날짜 형식
   */
  function formatDate(date: string | null) {
    if (!date) {
      return t('undecided')
    }

    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(date))
  }

  function formatDateTime(date: string | null) {
    if (!date) {
      return t('unknown')
    }

    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(date))
  }

  /*
   * 인증 방식 번역
   */
  function getVerificationModeLabel(mode: VerificationMode) {
    switch (mode) {
      case 'LOCATION_ONLY':
        return t('locationOnly')

      case 'LOCATION_AND_QR':
        return t('locationAndQr')

      case 'LOCATION_OR_QR':
        return t('locationOrQr')

      default:
        return t('unknownMode')
    }
  }

  function getVerificationModeStyle(mode: VerificationMode) {
    switch (mode) {
      case 'LOCATION_ONLY':
        return 'bg-sky-100 text-sky-700'

      case 'LOCATION_AND_QR':
        return 'bg-violet-100 text-violet-700'

      case 'LOCATION_OR_QR':
        return 'bg-amber-100 text-amber-700'

      default:
        return 'bg-slate-100 text-slate-600'
    }
  }

  function isMissionCompleted(missionId: number) {
    return progress?.completedMissionIds.includes(missionId) ?? false
  }

  function canUseLocationVerification(mission: Mission) {
    return (
      mission.verificationMode === 'LOCATION_ONLY' ||
      mission.verificationMode === 'LOCATION_OR_QR'
    )
  }

  const completionPhotoModalMission =
    completionPhotoModalMissionId === null
      ? null
      : (missions.find(
          (mission) => mission.id === completionPhotoModalMissionId,
        ) ?? null)

  const completionPhotoModalState = completionPhotoModalMission
    ? (completionPhotos[completionPhotoModalMission.id] ??
      createEmptyCompletionPhotoState())
    : null

  const completionPhotoModalImage =
    completionPhotoModalState?.previewUrl ??
    completionPhotoModalState?.photoImageUrl ??
    null

  /*
   * 로딩 화면
   */
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <p className="font-semibold text-slate-500">{t('loading')}</p>
      </main>
    )
  }

  /*
   * 오류 화면
   */
  if (error || !challenge) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">
            {t('unavailableTitle')}
          </h1>

          <p role="alert" className="mt-3 text-slate-600">
            {getLocalizedErrorMessage(error, 'loadFailed')}
          </p>

          <Link
            href="/"
            className="mt-6 inline-block font-bold text-sky-600 hover:text-sky-700"
          >
            ← {t('backList')}
          </Link>
        </div>
      </main>
    )
  }

  const statusLabel =
    challenge.status === 'ACTIVE'
      ? t('active')
      : challenge.status === 'PAUSED'
        ? homeT('status.paused')
        : challenge.status === 'ENDED'
          ? homeT('status.ended')
          : challenge.status

  const statusStyle =
    challenge.status === 'ACTIVE'
      ? 'bg-emerald-500/80 text-white'
      : challenge.status === 'PAUSED'
        ? 'bg-amber-500/90 text-slate-900'
        : 'bg-slate-700/80 text-white'

  const routeModeLabel =
    challenge.routeMode === 'WALKING'
      ? t('walking')
      : challenge.routeMode === 'CYCLING'
        ? t('cycling')
        : t('driving')

  const reviewButtonLabel =
    currentUser?.role === 'USER' && reviewEligibility?.canEditReview
      ? t('editReview')
      : currentUser?.role === 'USER' && reviewEligibility?.canWriteReview
        ? t('writeReview')
        : t('viewReviews')

  const progressPercent =
    progress && Number.isFinite(progress.progressPercent)
      ? Math.min(100, Math.max(0, progress.progressPercent))
      : 0

  const progressBarColor = progress?.completed ? 'bg-emerald-500' : 'bg-sky-500'

  return (
    <main className="min-h-screen bg-slate-50 pb-12">
      {/* 상단 네비게이션 */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 transition hover:text-sky-600"
          >
            <span>←</span>

            <span>{t('list')}</span>
          </Link>
        </div>
      </section>

      {/* Challenge Hero */}
      <section className="relative overflow-hidden bg-sky-700 text-white">
        {challenge.coverImageUrl ? (
          <>
            <img
              src={challenge.coverImageUrl}
              alt={t('coverAlt', {
                name: challenge.title,
              })}
              className="absolute inset-0 h-full w-full object-cover"
              style={{
                objectPosition: `${challenge.coverPositionX}% ${challenge.coverPositionY}%`,
              }}
            />

            <div className="absolute inset-0 bg-black/55" />

            <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/35 to-black/20" />
          </>
        ) : (
          <>
            <div className="absolute inset-0 bg-linear-to-br from-sky-600 via-sky-700 to-indigo-800" />

            <div className="absolute -right-28 -top-28 h-96 w-96 rounded-full bg-white/10" />

            <div className="absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-white/10" />
          </>
        )}

        <div className="relative mx-auto flex min-h-105 max-w-6xl flex-col justify-end px-4 py-10 sm:px-6 sm:py-14 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <div className="min-w-0 max-w-3xl">
            <div className="mb-5 flex flex-wrap gap-2">
              <span className="rounded-full border border-white/20 bg-black/20 px-3 py-1.5 text-xs font-bold backdrop-blur">
                📍 {challenge.region ?? t('regionUnknown')}
              </span>

              <span
                className={`rounded-full border border-white/20 ${statusStyle} px-3 py-1.5 text-xs font-bold shadow-sm backdrop-blur`}
              >
                {statusLabel}
              </span>
            </div>

            {/* 기관이 작성한 Challenge 제목 */}
            <h1 className="wrap-break-word text-3xl font-black tracking-tight sm:text-5xl">
              {challenge.title}
            </h1>

            {/* 기관이 작성한 Challenge 설명 */}
            <p className="mt-4 max-w-2xl whitespace-pre-wrap wrap-break-word text-sm leading-7 text-white/85 sm:text-base">
              {challenge.description ?? t('noDescription')}
            </p>

            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-white/80">
              <span>
                {t('startDate', {
                  date: formatDate(challenge.startAt),
                })}
              </span>

              <span className="hidden text-white/40 sm:inline">•</span>

              <span>
                {t('endDate', {
                  date: formatDate(challenge.endAt),
                })}
              </span>
            </div>
          </div>

          {/* 별점 및 참여 버튼 */}
          <div className="mt-8 w-full shrink-0 lg:mt-0 lg:w-60">
            <div className="mb-4 rounded-2xl border border-white/20 bg-black/25 p-5 backdrop-blur">
              <ChallengeRating
                averageRating={challenge.averageRating}
                reviewCount={challenge.reviewCount}
                variant="hero"
              />

              <Link
                href={`/challenges/${challenge.id}/reviews`}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-black text-sky-700 shadow-sm transition hover:bg-sky-50"
              >
                {reviewButtonLabel}

                <span aria-hidden="true">→</span>
              </Link>
            </div>

            {!currentUser ? (
              <Link
                href="/login"
                className="flex w-full items-center justify-center rounded-2xl bg-sky-500 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-black/20 transition hover:bg-sky-400 lg:w-auto"
              >
                {t('loginJoin')}
              </Link>
            ) : currentUser.role !== 'USER' ? (
              <div className="rounded-2xl border border-white/20 bg-black/30 px-5 py-3.5 text-center text-sm font-bold text-white backdrop-blur">
                {t('travelerChallenge')}
              </div>
            ) : progressLoading && !progress ? (
              <div className="rounded-2xl border border-white/20 bg-black/30 px-5 py-3.5 text-center text-sm font-bold text-white/80 backdrop-blur">
                {t('checkingParticipation')}
              </div>
            ) : progress?.joined ? (
              <div className="rounded-2xl border border-emerald-300/40 bg-emerald-500/85 px-5 py-3.5 text-center shadow-lg shadow-black/20 backdrop-blur">
                <p className="text-xs font-bold text-white/80">
                  {progress.completed ? t('challengeCompleted') : t('joined')}
                </p>

                <p className="mt-1 text-lg font-black text-white">
                  {t('missionProgress', {
                    completed: progress.completedMissionCount,

                    total: progress.totalMissionCount,
                  })}

                  {progress.completed ? ' ✓' : ''}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleJoin}
                disabled={joining}
                className="w-full rounded-2xl bg-sky-500 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-black/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-400 lg:w-auto"
              >
                {joining ? t('joining') : t('join')}
              </button>
            )}

            {joinError && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-red-200/30 bg-red-950/70 px-4 py-3 text-xs font-semibold leading-5 text-red-100 backdrop-blur"
              >
                {getLocalizedErrorMessage(joinError)}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-360 px-5 py-5 sm:px-8 lg:px-12">
        <div className="grid items-start gap-5 lg:has-[>aside:not(:empty)]:grid-cols-[minmax(0,1fr)_320px] xl:has-[>aside:not(:empty)]:grid-cols-[minmax(0,1fr)_340px]">
          <aside className="relative min-w-0 space-y-3 empty:hidden lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:p-1">
            {currentUser?.role === 'USER' && progress?.joined && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-sm font-bold text-sky-700">
                  {t('myProgress')}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p
                    className={`text-3xl font-extrabold tracking-tight ${progress.completed ? 'text-emerald-600' : 'text-slate-900'}`}
                  >
                    {progressPercent}%
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${progress.completed ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}`}
                  >
                    {progress.completed ? t('challengeCompleted') : t('joined')}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={t('myProgress')}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progressPercent}
                  className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${progressBarColor}`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                {/* 실제 완료한 미션의 ID를 기준으로 표시 */}
                {missions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1" aria-hidden="true">
                    {missions.map((mission) => (
                      <span
                        key={mission.id}
                        title={mission.title}
                        className={`h-1.5 min-w-2 flex-1 rounded-full ${isMissionCompleted(mission.id) ? 'bg-emerald-500' : 'bg-slate-200'}`}
                      />
                    ))}
                  </div>
                )}
                <p className="mt-3 text-sm font-bold text-slate-800">
                  {t('missionProgress', {
                    completed: progress.completedMissionCount,
                    total: progress.totalMissionCount,
                  })}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {progress.completed ? t('allCompleted') : t('remaining')}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {t('joinedDate', { date: formatDateTime(progress.joinedAt) })}
                </p>
              </section>
            )}

            {/* 현재 지급 중인 배지: 실제 획득 배지는 장식장에서 확인 */}
            {String(challenge.id) === challengeId && (
              <RewardBadgePreview
                challenge={challenge}
                missionCount={missions.length}
                locale={locale}
                completed={
                  currentUser?.role === 'USER' && progress?.completed === true
                }
              />
            )}
          </aside>

          {/* 본문 */}
          <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
            {/* 챌린지 요약 지도와 미션 바로가기 */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <p className="text-xs font-bold tracking-wide text-sky-600">
                ROUTE OVERVIEW
              </p>
              <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                {t('routeTitle')}
              </h2>
              <p className="mt-1 text-sm leading-5 text-slate-500">
                {t('routeDescription')}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="min-w-0 rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-semibold text-slate-500">
                    {t('totalMissions')}
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-slate-900">
                    {missions.length}
                  </p>
                </div>
                <div className="min-w-0 rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-semibold text-slate-500">
                    {t('transport')}
                  </p>
                  <p className="mt-1 wrap-break-word text-sm font-bold text-slate-900">
                    {routeModeLabel}
                  </p>
                </div>
              </div>
              <div className="relative isolate mt-4 min-w-0 overflow-hidden rounded-xl">
                <ChallengeSummaryMap
                  missions={missions}
                  completedMissionIds={progress?.completedMissionIds ?? []}
                  routeMode={challenge.routeMode}
                />
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900">{t('routeOrder')}</h3>
                <span className="text-xs text-slate-500">
                  {t('institutionOrder')}
                </span>
              </div>
              {missions.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  {t('noPublicMissions')}
                </p>
              ) : (
                <ol className="mt-3 space-y-2">
                  {missions.map((mission, index) => {
                    const completed = isMissionCompleted(mission.id)
                    return (
                      <li key={mission.id}>
                        <a
                          href={`#mission-${mission.id}`}
                          className={`group flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2 transition ${completed ? 'border-emerald-100 bg-emerald-50' : 'border-slate-200 bg-slate-50 hover:border-sky-300 hover:bg-sky-50'}`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${completed ? 'bg-emerald-500' : 'bg-sky-600'}`}
                          >
                            {completed ? '✓' : index + 1}
                          </span>
                          <span className="min-w-0 flex-1 wrap-break-word text-sm font-semibold text-slate-800">
                            {mission.title}
                          </span>
                          {completed && (
                            <span className="shrink-0 text-xs font-semibold text-emerald-700">
                              {t('completed')}
                            </span>
                          )}
                          <span
                            aria-hidden="true"
                            className="shrink-0 text-slate-400 group-hover:text-sky-600"
                          >
                            →
                          </span>
                        </a>
                      </li>
                    )
                  })}
                </ol>
              )}
              <p className="mt-3 text-xs leading-5 text-slate-500">
                {t('routeNotice')}
              </p>
            </section>

            {/* Mission 목록 */}
            <section>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-sky-600">TRIP QUEST</p>

                  <h2 className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
                    {t('missionTitle')}
                  </h2>

                  <p className="mt-1 text-sm leading-5 text-slate-500">
                    {t('missionDescription')}
                  </p>
                </div>

                <p className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-500 ring-1 ring-slate-200">
                  {t('missionCount', {
                    count: missions.length,
                  })}
                </p>
              </div>

              {missions.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
                  <p className="text-slate-600">{t('noMissions')}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {missions.map((mission, index) => {
                    const completed = isMissionCompleted(mission.id)

                    const verifying = verifyingMissionId === mission.id

                    const verificationBusy = verifyingMissionId !== null

                    const locationAvailable =
                      canUseLocationVerification(mission)

                    const mapExpanded = expandedMaps[mission.id] ?? false

                    const photoState =
                      completionPhotos[mission.id] ??
                      createEmptyCompletionPhotoState()

                    const photoBusy = photoState.saving || photoState.deleting

                    const missionErrorMessage = getLocalizedErrorMessage(
                      missionErrors[mission.id],
                    )

                    const photoErrorMessage = getLocalizedErrorMessage(
                      photoState.error,
                    )

                    return (
                      <article
                        key={mission.id}
                        id={`mission-${mission.id}`}
                        className={`scroll-mt-24 overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
                          completed
                            ? 'border-emerald-200 shadow-emerald-100/40'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="grid items-start sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                          <MissionPhoto
                            mission={mission}
                            completed={completed}
                          />

                          <div className="flex min-w-0 flex-col p-3 sm:p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex min-w-0 items-start gap-2">
                                <div
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black ${
                                    completed
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-sky-100 text-sky-700'
                                  }`}
                                >
                                  {completed ? '✓' : index + 1}
                                </div>

                                <div className="min-w-0">
                                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                                    {t('missionNumber', {
                                      number: String(index + 1).padStart(
                                        2,
                                        '0',
                                      ),
                                    })}
                                  </p>

                                  {/* 기관이 작성한 Mission 제목 */}
                                  <h3 className="mt-0.5 wrap-break-word text-base font-extrabold text-slate-900 sm:text-lg">
                                    {mission.title}
                                  </h3>
                                </div>
                              </div>

                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-bold ${getVerificationModeStyle(
                                  mission.verificationMode,
                                )}`}
                              >
                                {getVerificationModeLabel(
                                  mission.verificationMode,
                                )}
                              </span>
                            </div>

                            {/* 기관이 등록한 주소 */}
                            {mission.address && (
                              <p className="mt-2 flex gap-1.5 text-xs leading-5 text-slate-500">
                                <span aria-hidden="true">📍</span>

                                <span>{mission.address}</span>
                              </p>
                            )}

                            {/* 기관이 작성한 Mission 설명 */}
                            <p className="mt-2 whitespace-pre-wrap wrap-break-word text-sm leading-6 text-slate-600">
                              {mission.description ?? t('noMissionDescription')}
                            </p>

                            <div className="mt-2 flex flex-wrap gap-2">
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                                {t('radius', {
                                  meters: mission.verificationRadius,
                                })}
                              </span>
                            </div>

                            {/* 기관이 작성한 QR 설치 위치 */}
                            {mission.qrLocationNote && (
                              <div className="mt-3 rounded-xl bg-violet-50 p-3">
                                <p className="text-xs font-bold text-violet-500">
                                  {t('qrLocation')}
                                </p>

                                <p className="mt-1 wrap-break-word text-sm font-semibold leading-5 text-violet-700">
                                  {mission.qrLocationNote}
                                </p>
                              </div>
                            )}

                            {/* Mission 지도 펼치기 */}
                            <div className="mt-3">
                              <button
                                type="button"
                                onClick={() => toggleMissionMap(mission.id)}
                                aria-expanded={mapExpanded}
                                className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left text-sm font-bold text-slate-700 transition hover:border-sky-200 hover:bg-sky-50"
                              >
                                <span className="flex items-center gap-2">
                                  <span aria-hidden="true">🗺️</span>

                                  <span>
                                    {mapExpanded
                                      ? t('collapseMap')
                                      : t('showMap')}
                                  </span>
                                </span>

                                <span className="text-slate-400">
                                  {mapExpanded ? '▲' : '▼'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Mission 위치 지도 */}
                        {mapExpanded && (
                          <div className="border-t border-slate-100 bg-slate-50 p-3 sm:p-4">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-bold text-slate-900">
                                  {t('verifyLocation')}
                                </p>

                                <p className="mt-1 text-sm text-slate-500">
                                  {t('mapNotice')}
                                </p>
                              </div>

                              <span className="rounded-full bg-sky-100 px-3 py-1.5 text-xs font-bold text-sky-700">
                                {t('allowedRadius', {
                                  meters: mission.verificationRadius,
                                })}
                              </span>
                            </div>

                            <div className="relative isolate min-w-0">
                              <MissionLocationMap
                                latitude={mission.latitude}
                                longitude={mission.longitude}
                                radius={mission.verificationRadius}
                                readOnly
                              />
                            </div>
                          </div>
                        )}

                        {/* 인증 오류 */}
                        {missionErrorMessage && (
                          <div
                            role="alert"
                            className="border-t border-red-100 bg-red-50 px-3 py-3 sm:px-4"
                          >
                            <p className="text-sm font-semibold leading-6 text-red-700">
                              {missionErrorMessage}
                            </p>
                          </div>
                        )}

                        {/* 인증 성공 */}
                        {missionMessages[mission.id] && (
                          <div
                            role="status"
                            className="border-t border-emerald-100 bg-emerald-50 px-3 py-3 sm:px-4"
                          >
                            <p className="text-sm font-semibold leading-6 text-emerald-700">
                              {t(missionMessages[mission.id], {
                                meters: missionDistances[mission.id] ?? 0,
                              })}
                            </p>
                          </div>
                        )}

                        {/* 완료된 Mission */}
                        {completed ? (
                          <div className="border-t border-emerald-100 bg-emerald-50/50 p-3 sm:p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-black text-emerald-700">
                                  ✓ {t('missionCompleted')}
                                </p>

                                <p className="mt-1 text-sm leading-6 text-slate-600">
                                  {t('photoNotice')}
                                </p>
                              </div>

                              {photoState.hasPhotoImage && (
                                <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700">
                                  {t('photoRegistered')}
                                </span>
                              )}
                            </div>

                            {photoState.loading ? (
                              <div className="mt-3 rounded-xl bg-white p-3 text-center">
                                <p className="text-sm font-semibold text-slate-500">
                                  {t('photoLoading')}
                                </p>
                              </div>
                            ) : photoState.hasPhotoImage ? (
                              <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCompletionPhotoModalMissionId(mission.id)
                                  }
                                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-700"
                                >
                                  {t('viewPhoto')}
                                </button>
                              </div>
                            ) : (
                              <>
                                {photoState.previewUrl && (
                                  <div className="mt-3">
                                    <CompletionPhotoPreview
                                      missionTitle={mission.title}
                                      photoImageUrl={photoState.previewUrl}
                                    />

                                    <p className="mt-2 text-xs font-semibold text-sky-600">
                                      {t('preview')}
                                    </p>
                                  </div>
                                )}

                                {!photoState.previewUrl && (
                                  <div className="mt-3 flex min-h-24 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-3 py-3 text-center">
                                    <span
                                      className="text-2xl"
                                      aria-hidden="true"
                                    >
                                      📷
                                    </span>

                                    <p className="mt-1 text-sm font-bold text-slate-700">
                                      {t('leavePhoto')}
                                    </p>

                                    <p className="mt-1 text-xs leading-5 text-slate-500">
                                      {t('photoLimit')}
                                    </p>
                                  </div>
                                )}

                                <div className="mt-3 flex flex-wrap gap-2">
                                  {!photoState.selectedFile ? (
                                    <label className="cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-700">
                                      {t('selectPhoto')}

                                      <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        className="hidden"
                                        disabled={photoBusy}
                                        onChange={(event) =>
                                          handleCompletionPhotoSelect(
                                            mission.id,
                                            event,
                                          )
                                        }
                                      />
                                    </label>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCompletionPhotoUpload(
                                            mission.id,
                                          )
                                        }
                                        disabled={photoBusy}
                                        className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                                      >
                                        {photoState.saving
                                          ? t('savingPhoto')
                                          : t('uploadPhoto')}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          cancelCompletionPhotoSelection(
                                            mission.id,
                                          )
                                        }
                                        disabled={photoBusy}
                                        className="rounded-xl bg-slate-200 px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-300 disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        {t('cancelSelection')}
                                      </button>
                                    </>
                                  )}
                                </div>
                              </>
                            )}

                            {/* 완료사진 오류 */}
                            {photoErrorMessage && (
                              <div
                                role="alert"
                                className="mt-3 rounded-xl border border-red-200 bg-red-50 p-4"
                              >
                                <p className="text-sm font-semibold text-red-700">
                                  {photoErrorMessage}
                                </p>
                              </div>
                            )}

                            {photoState.message && (
                              <div
                                role="status"
                                className="mt-3 rounded-xl border border-emerald-200 bg-white p-4"
                              >
                                <p className="text-sm font-semibold text-emerald-700">
                                  {t(photoState.message)}
                                </p>
                              </div>
                            )}
                          </div>
                        ) : currentUser?.role === 'USER' && progress?.joined ? (
                          /* 미완료 Mission 인증 */
                          <div className="border-t border-slate-100 bg-slate-50 p-3 sm:p-4">
                            {/* 위치 인증 */}
                            {locationAvailable && (
                              <div>
                                <p className="font-bold text-slate-800">
                                  {t('verifyOnSite')}
                                </p>

                                <p className="mt-1 text-sm leading-6 text-slate-500">
                                  {t('withinRadius')}
                                </p>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleLocationVerification(mission)
                                  }
                                  disabled={verificationBusy}
                                  className="mt-3 w-full rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-auto"
                                >
                                  {verifying ? t('locating') : t('verifyNow')}
                                </button>
                              </div>
                            )}

                            {/* 위치 또는 QR */}
                            {mission.verificationMode === 'LOCATION_OR_QR' && (
                              <div
                                className={`${
                                  locationAvailable
                                    ? 'mt-3 border-t border-slate-200 pt-3'
                                    : ''
                                }`}
                              >
                                <p className="text-sm font-bold text-amber-700">
                                  {t('qrAlternative')}
                                </p>

                                <p className="mt-1 text-xs leading-5 text-slate-500">
                                  {t('qrInstructions')}
                                </p>

                                {mission.qrActive && mission.qrAvailable ? (
                                  <button
                                    type="button"
                                    onClick={() => openQrScanner(mission)}
                                    disabled={verificationBusy}
                                    className="mt-3 w-full rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                                  >
                                    {t('scanQr')}
                                  </button>
                                ) : (
                                  <p className="mt-3 text-xs font-semibold text-slate-400">
                                    {t('qrUnavailable')}
                                  </p>
                                )}
                              </div>
                            )}

                            {/* 위치 + QR */}
                            {mission.verificationMode === 'LOCATION_AND_QR' && (
                              <div className="rounded-xl border border-violet-200 bg-violet-50 p-3">
                                <p className="font-bold text-violet-700">
                                  {t('bothTitle')}
                                </p>

                                <p className="mt-2 text-sm leading-6 text-violet-700">
                                  {t('bothInstructions')}
                                </p>

                                {mission.qrActive && mission.qrAvailable ? (
                                  <button
                                    type="button"
                                    onClick={() => openQrScanner(mission)}
                                    disabled={verificationBusy}
                                    className="mt-3 w-full rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                                  >
                                    {t('scanQr')}
                                  </button>
                                ) : (
                                  <p className="mt-3 text-xs font-semibold text-violet-400">
                                    {t('qrUnavailable')}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        ) : currentUser?.role === 'USER' ? (
                          <div className="border-t border-slate-100 bg-slate-50 p-3 sm:p-4">
                            <p className="text-sm font-semibold text-slate-600">
                              {t('joinNotice')}
                            </p>
                          </div>
                        ) : null}
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Mission 완료사진 관리 모달 */}
      {completionPhotoModalMission &&
        completionPhotoModalState &&
        completionPhotoModalImage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-8 backdrop-blur-sm">
            <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-5 sm:px-6">
                <div>
                  <p className="text-xs font-black tracking-widest text-emerald-600">
                    MY TRIP PHOTO
                  </p>

                  <h2 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl">
                    {completionPhotoModalMission.title}
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    {t('photoModalDescription')}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={
                    completionPhotoModalState.saving ||
                    completionPhotoModalState.deleting
                  }
                  onClick={() => {
                    if (
                      completionPhotoModalState.previewUrl &&
                      completionPhotoModalMission
                    ) {
                      cancelCompletionPhotoSelection(
                        completionPhotoModalMission.id,
                      )
                    }

                    setCompletionPhotoModalMissionId(null)
                  }}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xl font-bold text-slate-600 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={t('closePhoto')}
                >
                  ×
                </button>
              </div>

              <div className="p-5 sm:p-6">
                <CompletionPhotoPreview
                  missionTitle={completionPhotoModalMission.title}
                  photoImageUrl={completionPhotoModalImage}
                />

                {completionPhotoModalState.previewUrl && (
                  <p className="mt-2 text-xs font-semibold text-sky-600">
                    {t('preview')}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap gap-3">
                  <label className="cursor-pointer rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:border-sky-300 hover:text-sky-700">
                    {t('changePhoto')}

                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={
                        completionPhotoModalState.saving ||
                        completionPhotoModalState.deleting
                      }
                      onChange={(event) =>
                        handleCompletionPhotoSelect(
                          completionPhotoModalMission.id,
                          event,
                        )
                      }
                    />
                  </label>

                  {completionPhotoModalState.selectedFile && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCompletionPhotoUpload(
                            completionPhotoModalMission.id,
                          )
                        }
                        disabled={
                          completionPhotoModalState.saving ||
                          completionPhotoModalState.deleting
                        }
                        className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                      >
                        {completionPhotoModalState.saving
                          ? t('savingPhoto')
                          : t('replacePhoto')}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          cancelCompletionPhotoSelection(
                            completionPhotoModalMission.id,
                          )
                        }
                        disabled={
                          completionPhotoModalState.saving ||
                          completionPhotoModalState.deleting
                        }
                        className="rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {t('cancelChange')}
                      </button>
                    </>
                  )}

                  {!completionPhotoModalState.selectedFile && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleCompletionPhotoDelete(
                          completionPhotoModalMission.id,
                        )
                      }
                      disabled={
                        completionPhotoModalState.saving ||
                        completionPhotoModalState.deleting
                      }
                      className="rounded-xl border border-red-200 bg-white px-5 py-3 text-sm font-bold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {completionPhotoModalState.deleting
                        ? t('deletingPhoto')
                        : t('deletePhoto')}
                    </button>
                  )}
                </div>

                {/* 완료사진 관리 모달 오류 */}
                {completionPhotoModalState.error && (
                  <div
                    role="alert"
                    className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4"
                  >
                    <p className="text-sm font-semibold text-red-700">
                      {getLocalizedErrorMessage(
                        completionPhotoModalState.error,
                      )}
                    </p>
                  </div>
                )}

                {completionPhotoModalState.message && (
                  <div
                    role="status"
                    className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4"
                  >
                    <p className="text-sm font-semibold text-emerald-700">
                      {t(completionPhotoModalState.message)}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

      {/* QR 스캐너 모달 */}
      {qrScannerMissionId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-8 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-5">
              <div>
                <p className="text-xs font-black tracking-widest text-violet-600">
                  MISSION QR SCANNER
                </p>

                <h2 className="mt-1 text-xl font-black text-slate-900">
                  {t('scanTitle')}
                </h2>

                <p className="mt-1 text-sm leading-6 text-slate-500">
                  {
                    missions.find(
                      (mission) => mission.id === qrScannerMissionId,
                    )?.title
                  }
                </p>
              </div>

              <button
                type="button"
                onClick={closeQrScanner}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xl font-bold text-slate-600 transition hover:bg-slate-200"
                aria-label={t('closeScanner')}
              >
                ×
              </button>
            </div>

            <div className="p-5">
              <div className="overflow-hidden rounded-2xl bg-black p-2">
                <div
                  id="tripquest-qr-reader"
                  className="min-h-72 overflow-hidden rounded-xl bg-black"
                />
              </div>

              {qrScannerStarting && (
                <div className="mt-4 rounded-xl bg-slate-50 p-4 text-center">
                  <p className="text-sm font-semibold text-slate-600">
                    {t('cameraLoading')}
                  </p>
                </div>
              )}

              {qrScannerError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4"
                >
                  <p className="text-sm font-semibold leading-6 text-red-700">
                    {t(qrScannerError)}
                  </p>
                </div>
              )}

              <div className="mt-4 rounded-xl bg-violet-50 p-4">
                <p className="text-sm font-bold text-violet-700">
                  {t('scanFrame')}
                </p>

                <p className="mt-1 text-xs leading-5 text-violet-600">
                  {t('scanNotice')}
                </p>
              </div>

              <button
                type="button"
                onClick={closeQrScanner}
                className="mt-4 w-full rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-300"
              >
                {t('cancelScan')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 신규 배지 획득 축하 팝업 */}
      {badgeAchievement && (
        <BadgeAchievementModal
          userBadgeId={badgeAchievement.userBadgeId}
          badgeVersionId={badgeAchievement.badgeVersionId}
          accessToken={badgeAchievement.accessToken}
          onClose={() => setBadgeAchievement(null)}
        />
      )}
    </main>
  )
}
