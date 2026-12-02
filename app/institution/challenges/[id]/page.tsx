'use client'

import Link from 'next/link'
import QRCode from 'qrcode'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { useTranslations, useLocale, useFormatter } from 'next-intl'

import { API_BASE_URL } from '../../../lib/api'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../../../lib/api-error'

type VerificationMode = 'LOCATION_ONLY' | 'LOCATION_AND_QR' | 'LOCATION_OR_QR'

type MissionStatus = 'ACTIVE' | 'INACTIVE'

type ChallengeStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED' | 'ARCHIVED'

type ChallengeDisplayStatus =
  | 'DRAFT'
  | 'UPCOMING'
  | 'OPEN'
  | 'EXPIRED'
  | 'PAUSED'
  | 'ENDED'
  | 'ARCHIVED'

type Challenge = {
  id: number
  title: string
  description: string | null
  region: string | null
  status: ChallengeStatus
  startAt: string | null
  endAt: string | null
  institutionId: number
  createdAt: string
  updatedAt: string
}

type Mission = {
  id: number
  title: string
  description: string | null
  address: string | null
  hasPhotoImage: boolean
  photoImageUrl: string | null
  status: MissionStatus
  latitude: number
  longitude: number
  verificationRadius: number
  verificationMode: VerificationMode
  qrLocationNote: string | null
  qrActive: boolean
  qrAvailable: boolean
  sortOrder: number
  challengeId: number
  completionCount: number
  hasCompletion: boolean
  createdAt: string
  updatedAt: string
}

type QrModalState = {
  missionId: number
  missionTitle: string
  qrDataUrl: string
  qrUrl: string
  qrActive: boolean
  missionStatus: MissionStatus
}

/*
 * 번역 키, 동적 데이터 및 Backend 오류 응답 저장
 *
 * 성공 메시지:
 * key + values
 *
 * Backend 오류 메시지:
 * key + apiData
 */
type LocalizedNotice = {
  key: string
  values?: Record<string, string | number>
  apiData?: unknown
}

/*
 * 다국어 콘텐츠 관리 버튼 문구
 */
const TRANSLATION_MANAGEMENT_LABELS: Record<string, string> = {
  ko: '다국어 콘텐츠 관리',
  en: 'Multilingual Content',
  ja: '多言語コンテンツ管理',
  'zh-CN': '多语言内容管理',
}

/*
 * 공통 오류 객체
 *
 * 기존 번역 키뿐 아니라 Backend 오류 응답도
 * 함께 보존할 수 있도록 확장한다.
 */
class LocalizedError extends Error {
  readonly translationKey: string
  readonly apiData?: unknown

  constructor(key: string, apiData?: unknown) {
    super(key)

    this.name = 'LocalizedError'
    this.translationKey = key
    this.apiData = apiData
  }
}

/*
 * Backend API 오류를 공통 오류 객체로 변환한다.
 *
 * 예상된 API 실패는 console.warn으로 기록한다.
 */
function responseError(data: unknown, fallback: string, statusCode?: number) {
  console.warn('Institution API error:', {
    statusCode,
    code: getApiErrorCode(data),
    message: getApiErrorMessage(data),
  })

  return new LocalizedError(fallback, data)
}

/*
 * 발생한 오류를 화면에 표시할 상태로 변환한다.
 */
function getErrorNotice(error: unknown, fallback: string): LocalizedNotice {
  if (error instanceof LocalizedError) {
    return {
      key: error.translationKey,
      apiData: error.apiData,
    }
  }

  console.error('Institution operation error:', error)

  return {
    key: fallback,
  }
}

function getDisplayStatus(
  challenge: Challenge,
  nowValue: number,
): ChallengeDisplayStatus {
  if (challenge.status !== 'ACTIVE') {
    return challenge.status
  }

  const now = new Date(nowValue)

  if (challenge.startAt && now < new Date(challenge.startAt)) {
    return 'UPCOMING'
  }

  if (challenge.endAt && now >= new Date(challenge.endAt)) {
    return 'EXPIRED'
  }

  return 'OPEN'
}

function statusStyle(status: ChallengeDisplayStatus) {
  const styles: Record<ChallengeDisplayStatus, string> = {
    DRAFT: 'bg-slate-100 text-slate-700',
    UPCOMING: 'bg-sky-100 text-sky-700',
    OPEN: 'bg-emerald-100 text-emerald-700',
    EXPIRED: 'bg-orange-100 text-orange-700',
    PAUSED: 'bg-amber-100 text-amber-700',
    ENDED: 'bg-red-100 text-red-700',
    ARCHIVED: 'bg-slate-200 text-slate-600',
  }

  return styles[status]
}

function verificationStyle(mode: VerificationMode) {
  const styles: Record<VerificationMode, string> = {
    LOCATION_ONLY: 'bg-sky-100 text-sky-700',
    LOCATION_AND_QR: 'bg-violet-100 text-violet-700',
    LOCATION_OR_QR: 'bg-amber-100 text-amber-700',
  }

  return styles[mode]
}

/*
 * 다국어 콘텐츠 관리 지구본 아이콘
 *
 * 별도의 아이콘 라이브러리 설치 없이
 * SVG를 사용한다.
 */
function GlobeIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />

      <path d="M2 12h20" />

      <ellipse cx="12" cy="12" rx="4.5" ry="10" />
    </svg>
  )
}

/*
 * Mission 관광지 대표사진
 *
 * Private Storage의 Signed URL만 사용한다.
 * 내부 Storage Key는 화면에 노출하지 않는다.
 */
function MissionPhoto({ mission }: { mission: Mission }) {
  const t = useTranslations('InstitutionChallengeDetail')

  const [imageError, setImageError] = useState(false)

  useEffect(() => {
    setImageError(false)
  }, [mission.photoImageUrl])

  const hasUrl = Boolean(mission.photoImageUrl)
  const canDisplay = hasUrl && !imageError

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
      {canDisplay ? (
        <img
          src={mission.photoImageUrl!}
          alt={t('photo.alt', {
            name: mission.title,
          })}
          className="h-52 w-full bg-slate-100 object-cover sm:h-60"
          onError={() => setImageError(true)}
        />
      ) : (
        <div className="flex h-52 flex-col items-center justify-center px-5 text-center sm:h-60">
          <span className="text-5xl" aria-hidden="true">
            🏞️
          </span>

          <p className="mt-3 text-sm font-bold text-slate-600">
            {!mission.hasPhotoImage ? t('photo.missing') : t('photo.failed')}
          </p>

          <p className="mt-1 text-xs leading-5 text-slate-400">
            {!mission.hasPhotoImage
              ? t('photo.missingDescription')
              : t('photo.failedDescription')}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3">
        <span className="text-xs font-bold text-slate-500">
          {t('photo.title')}
        </span>

        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            !mission.hasPhotoImage
              ? 'bg-slate-100 text-slate-500'
              : canDisplay
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-100 text-amber-700'
          }`}
        >
          {!mission.hasPhotoImage
            ? t('photo.unregistered')
            : canDisplay
              ? t('photo.registered')
              : t('photo.unavailable')}
        </span>
      </div>
    </div>
  )
}

export default function InstitutionChallengeDetailPage() {
  const t = useTranslations('InstitutionChallengeDetail')

  const challengesT = useTranslations('InstitutionChallenges')

  const newChallengeT = useTranslations('NewChallenge')

  const apiErrorT = useTranslations('ApiErrors')

  const locale = useLocale()
  const format = useFormatter()
  const router = useRouter()
  const params = useParams()

  /*
   * 현재 선택된 UI 언어에 맞춰
   * 다국어 콘텐츠 관리 버튼 문구를 표시한다.
   */
  const translationManagementLabel =
    TRANSLATION_MANAGEMENT_LABELS[locale] ?? TRANSLATION_MANAGEMENT_LABELS.ko

  const challengeId = Array.isArray(params.id) ? params.id[0] : params.id

  const [challenge, setChallenge] = useState<Challenge | null>(null)

  const [missions, setMissions] = useState<Mission[]>([])

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState<LocalizedNotice | null>(null)

  const [currentTime, setCurrentTime] = useState(Date.now())

  const [operationLoading, setOperationLoading] = useState('')

  const [operationMessage, setOperationMessage] =
    useState<LocalizedNotice | null>(null)

  const [operationError, setOperationError] = useState<LocalizedNotice | null>(
    null,
  )

  const [missionStatusActionId, setMissionStatusActionId] = useState<
    number | null
  >(null)

  const [missionDeleteActionId, setMissionDeleteActionId] = useState<
    number | null
  >(null)

  const [missionMessage, setMissionMessage] = useState<LocalizedNotice | null>(
    null,
  )

  const [missionError, setMissionError] = useState<LocalizedNotice | null>(null)

  const [qrModal, setQrModal] = useState<QrModalState | null>(null)

  const [qrLoadingMissionId, setQrLoadingMissionId] = useState<number | null>(
    null,
  )

  const [qrActionMissionId, setQrActionMissionId] = useState<number | null>(
    null,
  )

  const [qrMessage, setQrMessage] = useState<LocalizedNotice | null>(null)

  const [qrError, setQrError] = useState<LocalizedNotice | null>(null)

  /*
   * Mission 수정 및 삭제는
   * DRAFT 또는 PAUSED에서만 가능하다.
   */
  const canManageMissions =
    challenge?.status === 'DRAFT' || challenge?.status === 'PAUSED'

  /*
   * Challenge 운영 변경, Mission 관리,
   * QR 관리 작업의 중복 실행 방지
   *
   * 하나의 관리 요청을 처리하는 동안
   * 다른 관리 요청을 시작하지 않는다.
   */
  const managementBusy =
    Boolean(operationLoading) ||
    missionStatusActionId !== null ||
    missionDeleteActionId !== null ||
    qrLoadingMissionId !== null ||
    qrActionMissionId !== null

  /*
   * 기존 성공 메시지와 Backend 상세 오류를
   * 현재 선택한 언어로 표시한다.
   *
   * 등록된 오류 코드가 존재하는 경우:
   * ApiErrors 번역 사용
   *
   * 오류 코드가 없거나 등록되지 않은 경우:
   * 기존 InstitutionChallengeDetail 번역 사용
   */
  function renderNotice(notice: LocalizedNotice) {
    const fallback = t(notice.key, notice.values ?? {})

    if (notice.apiData === undefined) {
      return fallback
    }

    return translateApiError(notice.apiData, apiErrorT, fallback)
  }

  function statusLabel(status: ChallengeDisplayStatus) {
    return t(`statuses.${status}`)
  }

  function verificationLabel(mode: VerificationMode) {
    return t(`verification.${mode}`)
  }

  /*
   * 기존 브라우저 기준 시간대를 유지하면서
   * 날짜 표시 형식만 현재 언어에 맞게 변경한다.
   */
  function formatDateTime(value: string | null) {
    if (!value) {
      return challengesT('list.dateNotSet')
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
      return challengesT('list.dateNotSet')
    }

    return date.toLocaleString(locale)
  }

  /*
   * 운영시간에 따른 표시 상태 갱신
   */
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(Date.now())
    }, 30_000)

    return () => window.clearInterval(timer)
  }, [])

  const handleUnauthorized = useCallback(() => {
    sessionStorage.removeItem('accessToken')
    sessionStorage.removeItem('user')

    router.replace('/login')
  }, [router])

  const getAccessToken = useCallback(() => {
    const token = sessionStorage.getItem('accessToken')

    if (!token) {
      router.replace('/login')

      return null
    }

    return token
  }, [router])

  /*
   * 기관 소유 Challenge와 Mission 조회
   */
  const loadChallenge = useCallback(
    async (signal: AbortSignal) => {
      const token = getAccessToken()

      if (!token) {
        return
      }

      setLoading(true)
      setError(null)

      if (!challengeId) {
        setError({
          key: 'errors.invalidChallenge',
        })

        setLoading(false)

        return
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/challenges/institution/${challengeId}?locale=${encodeURIComponent(locale)}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },

            cache: 'no-store',
            signal,
          },
        )

        if (signal.aborted) return

        if (response.status === 401) {
          handleUnauthorized()

          return
        }

        const data = await response.json().catch(() => null)

        if (signal.aborted) return

        /*
         * Challenge 미존재, 기관 소유권 검사 실패 등
         * Backend 상세 오류를 보존한다.
         */
        if (!response.ok) {
          throw responseError(data, 'errors.loadFailed', response.status)
        }

        if (!data?.challenge) {
          throw new LocalizedError('errors.loadFailed')
        }

        setChallenge(data.challenge)

        setMissions(
          Array.isArray(data.missions)
            ? data.missions.map((mission: Mission) => ({
                ...mission,

                hasPhotoImage: Boolean(mission.hasPhotoImage),

                photoImageUrl: mission.photoImageUrl ?? null,
              }))
            : [],
        )
      } catch (err) {
        if (!signal.aborted) {
          setError(getErrorNotice(err, 'errors.loadError'))
        }
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    },
    [challengeId, locale, getAccessToken, handleUnauthorized],
  )

  useEffect(() => {
    const controller = new AbortController()
    void loadChallenge(controller.signal)

    return () => controller.abort()
  }, [loadChallenge])

  /*
   * POST / DELETE 공통 처리
   *
   * QR 조회에는 사용하지 않는다.
   *
   * Backend 오류 코드를 공통 오류 객체에 저장한다.
   */
  async function request(
    path: string,
    method: 'POST' | 'DELETE',
    fallback: string,
  ) {
    const token = getAccessToken()

    if (!token) {
      return null
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,

      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (response.status === 401) {
      handleUnauthorized()

      return null
    }

    const data = await response.json().catch(() => null)

    if (!response.ok) {
      throw responseError(data, fallback, response.status)
    }

    /*
     * 정상적인 HTTP 응답이더라도
     * 예상한 JSON 데이터를 확인할 수 없다면
     * 성공 메시지를 임의로 표시하지 않는다.
     */
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new LocalizedError(fallback)
    }

    return data
  }

  /*
   * Challenge 최초 운영 활성화
   */
  async function handleActivateChallenge() {
    if (!challenge || managementBusy) {
      return
    }

    if (!missions.some((mission) => mission.status === 'ACTIVE')) {
      setOperationMessage(null)

      setOperationError({
        key: 'operation.activeMissionRequired',
      })

      return
    }

    const futureStart = Boolean(
      challenge.startAt && new Date(challenge.startAt) > new Date(),
    )

    const message = futureStart
      ? t('confirm.activateScheduled', {
          date: formatDateTime(challenge.startAt),
        })
      : t('confirm.activate')

    if (!window.confirm(message)) {
      return
    }

    await executeChallengeOperation(
      'activate',
      futureStart ? 'messages.scheduled' : 'messages.activated',
    )
  }

  /*
   * Challenge 운영 중단
   */
  async function handlePauseChallenge() {
    if (!challenge || managementBusy) {
      return
    }

    const confirmed = window.confirm(t('confirm.pause'))

    if (!confirmed) {
      return
    }

    await executeChallengeOperation('pause', 'messages.paused')
  }

  /*
   * Challenge 운영 재개
   */
  async function handleResumeChallenge() {
    if (!challenge || managementBusy) {
      return
    }

    if (!missions.some((mission) => mission.status === 'ACTIVE')) {
      setOperationMessage(null)

      setOperationError({
        key: 'operation.resumeMissionRequired',
      })

      return
    }

    if (!window.confirm(t('confirm.resume'))) {
      return
    }

    await executeChallengeOperation('resume', 'messages.resumed')
  }

  /*
   * Challenge 최종 종료
   *
   * 기존 이중 확인 절차 유지
   */
  async function handleEndChallenge() {
    if (!challenge || managementBusy) {
      return
    }

    if (!window.confirm(t('confirm.end'))) {
      return
    }

    if (!window.confirm(t('confirm.endFinal'))) {
      return
    }

    await executeChallengeOperation('end', 'messages.ended')
  }

  /*
   * Challenge 운영 상태 변경 공통 처리
   */
  async function executeChallengeOperation(
    action: 'activate' | 'pause' | 'resume' | 'end',
    successKey: string,
  ) {
    if (!challenge || managementBusy) {
      return
    }

    setOperationLoading(action)
    setOperationMessage(null)
    setOperationError(null)

    try {
      const data = await request(
        `/challenges/${challenge.id}/${action}`,
        'POST',
        'errors.operationFailed',
      )

      if (!data) {
        return
      }

      if (!data.challenge) {
        throw new LocalizedError('errors.operationFailed')
      }

      // 운영 상태 응답의 한국어 원본으로 현재 번역을 덮어쓰지 않는다.
      setChallenge((current) =>
        current && current.id === data.challenge.id
          ? {
              ...current,
              ...data.challenge,
              title: current.title,
              description: current.description,
              region: current.region,
            }
          : current,
      )

      setCurrentTime(Date.now())

      setOperationMessage({
        key: successKey,
      })
    } catch (err) {
      setOperationError(getErrorNotice(err, 'errors.operationError'))
    } finally {
      setOperationLoading('')
    }
  }

  /*
   * Challenge 삭제
   *
   * DRAFT 상태만 삭제 가능하다.
   */
  async function handleDeleteChallenge() {
    if (!challenge || managementBusy) {
      return
    }

    if (challenge.status !== 'DRAFT') {
      setOperationMessage(null)

      setOperationError({
        key: 'errors.draftOnly',
      })

      return
    }

    if (
      !window.confirm(
        t('confirm.deleteChallenge', {
          name: challenge.title,
        }),
      )
    ) {
      return
    }

    if (!window.confirm(t('confirm.deleteChallengeFinal'))) {
      return
    }

    setOperationLoading('delete')
    setOperationMessage(null)
    setOperationError(null)

    try {
      const data = await request(
        `/challenges/${challenge.id}`,
        'DELETE',
        'errors.deleteChallengeFailed',
      )

      if (data) {
        router.replace('/institution/challenges')
      }
    } catch (err) {
      setOperationError(getErrorNotice(err, 'errors.deleteChallengeError'))
    } finally {
      setOperationLoading('')
    }
  }

  /*
   * Mission 활성화 / 비활성화
   */
  async function handleToggleMissionStatus(mission: Mission) {
    if (managementBusy) {
      return
    }

    if (!canManageMissions) {
      setMissionMessage(null)

      setMissionError({
        key: 'errors.missionStatusLocked',
      })

      return
    }

    const nextActive = mission.status === 'INACTIVE'

    const confirmed = window.confirm(
      nextActive
        ? t('confirm.activateMission', {
            name: mission.title,
          })
        : t('confirm.deactivateMission', {
            name: mission.title,
          }),
    )

    if (!confirmed) {
      return
    }

    setMissionStatusActionId(mission.id)
    setMissionMessage(null)
    setMissionError(null)

    try {
      const action = nextActive ? 'activate' : 'deactivate'

      const data = await request(
        `/missions/${mission.id}/${action}`,
        'POST',
        'errors.missionStatusFailed',
      )

      if (!data) {
        return
      }

      const nextStatus: MissionStatus =
        data.mission?.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE'

      setMissions((current) =>
        current.map((item) =>
          item.id === mission.id
            ? {
                ...item,
                status: nextStatus,
              }
            : item,
        ),
      )

      setQrModal((current) =>
        current?.missionId === mission.id
          ? {
              ...current,
              missionStatus: nextStatus,
            }
          : current,
      )

      setMissionMessage({
        key: nextActive
          ? 'messages.missionActivated'
          : 'messages.missionDeactivated',
      })
    } catch (err) {
      setMissionError(getErrorNotice(err, 'errors.missionStatusError'))
    } finally {
      setMissionStatusActionId(null)
    }
  }

  /*
   * Mission 물리 삭제
   *
   * 완료 기록이 있으면 삭제 불가
   */
  async function handleDeleteMission(mission: Mission) {
    if (managementBusy) {
      return
    }

    if (!canManageMissions) {
      setMissionMessage(null)

      setMissionError({
        key: 'errors.missionDeleteLocked',
      })

      return
    }

    if (mission.hasCompletion) {
      setMissionMessage(null)

      setMissionError({
        key: 'errors.missionHasCompletion',

        values: {
          count: mission.completionCount,
        },
      })

      return
    }

    if (
      !window.confirm(
        t('confirm.deleteMission', {
          name: mission.title,
        }),
      )
    ) {
      return
    }

    if (!window.confirm(t('confirm.deleteMissionFinal'))) {
      return
    }

    setMissionDeleteActionId(mission.id)
    setMissionMessage(null)
    setMissionError(null)
    setQrMessage(null)
    setQrError(null)

    try {
      const data = await request(
        `/missions/${mission.id}`,
        'DELETE',
        'errors.missionDeleteFailed',
      )

      if (!data) {
        return
      }

      setMissions((current) => current.filter((item) => item.id !== mission.id))

      setQrModal((current) =>
        current?.missionId === mission.id ? null : current,
      )

      setMissionMessage({
        key: 'messages.missionDeleted',
      })
    } catch (err) {
      setMissionError(getErrorNotice(err, 'errors.missionDeleteError'))
    } finally {
      setMissionDeleteActionId(null)
    }
  }

  /*
   * QR 이미지 생성
   *
   * QR 토큰과 URL에는 다국어 처리를 적용하지 않는다.
   */
  async function createQrData(
    qrPath: string | null | undefined,
    qrToken: string | null | undefined,
  ) {
    if (!qrToken) {
      throw new LocalizedError('errors.qrTokenMissing')
    }

    const qrUrl = new URL(
      qrPath || `/checkin/${qrToken}`,
      window.location.origin,
    ).toString()

    const qrDataUrl = await QRCode.toDataURL(qrUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
    })

    return {
      qrUrl,
      qrDataUrl,
    }
  }

  /*
   * QR 상태 표시 갱신
   */
  function updateMissionQrState(
    missionId: number,
    qrActive: boolean,
    qrAvailable = true,
  ) {
    setMissions((current) =>
      current.map((mission) =>
        mission.id === missionId
          ? {
              ...mission,
              qrActive,
              qrAvailable,
            }
          : mission,
      ),
    )

    setQrModal((current) =>
      current?.missionId === missionId
        ? {
            ...current,
            qrActive,
          }
        : current,
    )
  }

  /*
   * 기존 QR 조회
   *
   * GET 요청만 실행한다.
   * QR 보기로 인해 기존 QR을 재발급하지 않는다.
   */
  async function handleViewQr(mission: Mission) {
    if (managementBusy) {
      return
    }

    const token = getAccessToken()

    if (!token) {
      return
    }

    setQrLoadingMissionId(mission.id)
    setQrMessage(null)
    setQrError(null)

    try {
      const response = await fetch(
        `${API_BASE_URL}/missions/${mission.id}/qr`,
        {
          method: 'GET',

          headers: {
            Authorization: `Bearer ${token}`,
          },

          cache: 'no-store',
        },
      )

      if (response.status === 401) {
        handleUnauthorized()

        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw responseError(data, 'errors.qrLoadFailed', response.status)
      }

      const qr = await createQrData(data?.qrPath, data?.qrToken)

      setQrModal({
        missionId: mission.id,
        missionTitle: mission.title,
        qrDataUrl: qr.qrDataUrl,
        qrUrl: qr.qrUrl,

        qrActive: Boolean(data?.mission?.qrActive),

        missionStatus:
          data?.mission?.status === 'INACTIVE' ? 'INACTIVE' : mission.status,
      })
    } catch (err) {
      setQrError(getErrorNotice(err, 'errors.qrLoadError'))
    } finally {
      setQrLoadingMissionId(null)
    }
  }

  /*
   * QR 활성화 / 비활성화
   */
  async function handleToggleQr(mission: Mission) {
    if (managementBusy) {
      return
    }

    if (!canManageMissions) {
      setQrMessage(null)

      setQrError({
        key: 'errors.qrStatusLocked',
      })

      return
    }

    if (!mission.qrAvailable) {
      setQrMessage(null)

      setQrError({
        key: 'errors.qrNotIssued',
      })

      return
    }

    const nextActive = !mission.qrActive

    if (
      !window.confirm(
        nextActive
          ? t('confirm.activateQr', {
              name: mission.title,
            })
          : t('confirm.deactivateQr', {
              name: mission.title,
            }),
      )
    ) {
      return
    }

    setQrActionMissionId(mission.id)
    setQrMessage(null)
    setQrError(null)

    try {
      const action = nextActive ? 'activate' : 'deactivate'

      const data = await request(
        `/missions/${mission.id}/qr/${action}`,
        'POST',
        'errors.qrStatusFailed',
      )

      if (!data) {
        return
      }

      const active = Boolean(data.mission?.qrActive)

      updateMissionQrState(
        mission.id,
        active,
        Boolean(data.mission?.qrAvailable ?? mission.qrAvailable),
      )

      setQrMessage({
        key: 'messages.qrChanged',
      })
    } catch (err) {
      setQrError(getErrorNotice(err, 'errors.qrStatusError'))
    } finally {
      setQrActionMissionId(null)
    }
  }

  /*
   * QR 재발급
   *
   * 기존 이중 확인 유지
   * 이 기능에서만 재발급 POST 요청 실행
   */
  async function handleReissueQr(mission: Mission) {
    if (managementBusy) {
      return
    }

    if (!canManageMissions) {
      setQrMessage(null)

      setQrError({
        key: 'errors.qrReissueLocked',
      })

      return
    }

    if (
      !window.confirm(
        t('confirm.reissueQr', {
          name: mission.title,
        }),
      )
    ) {
      return
    }

    if (!window.confirm(t('confirm.reissueQrFinal'))) {
      return
    }

    setQrActionMissionId(mission.id)
    setQrMessage(null)
    setQrError(null)

    try {
      const data = await request(
        `/missions/${mission.id}/qr`,
        'POST',
        'errors.qrReissueFailed',
      )

      if (!data) {
        return
      }

      /*
       * Backend에서 QR 재발급이 성공했다면
       * QR 이미지 생성 전에 상태부터 갱신한다.
       *
       * 브라우저에서 QR 이미지 생성에 실패하더라도
       * 서버에서 재발급된 QR 상태는 유지해야 한다.
       */
      updateMissionQrState(mission.id, true, true)

      /*
       * 재발급 이전의 QR 모달은 닫는다.
       * 이미 폐기된 QR이 남아있지 않도록 한다.
       */
      setQrModal((current) =>
        current?.missionId === mission.id ? null : current,
      )

      setQrMessage({
        key: 'messages.qrReissued',
      })

      try {
        const qr = await createQrData(data?.qrPath, data?.qrToken)

        setQrModal({
          missionId: mission.id,
          missionTitle: mission.title,
          qrDataUrl: qr.qrDataUrl,
          qrUrl: qr.qrUrl,
          qrActive: true,
          missionStatus: mission.status,
        })
      } catch (err) {
        /*
         * QR 재발급 자체는 이미 성공했으므로
         * 전체 재발급 실패로 처리하지 않는다.
         *
         * QR 보기에서 다시 조회할 수 있다.
         */
        setQrError(getErrorNotice(err, 'errors.qrLoadError'))
      }
    } catch (err) {
      setQrError(getErrorNotice(err, 'errors.qrReissueError'))
    } finally {
      setQrActionMissionId(null)
    }
  }

  /*
   * Challenge 정보 로딩
   */
  if (loading) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <p role="status" className="font-semibold text-slate-500">
          {t('loading')}
        </p>
      </main>
    )
  }

  /*
   * Challenge 정보 조회 오류
   */
  if (error) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <div
          role="alert"
          className="w-full max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-bold text-slate-900">
            {t('loadFailedTitle')}
          </h1>

          <p className="mt-3 text-red-600">{renderNotice(error)}</p>

          <Link
            href="/institution/challenges"
            className="mt-6 inline-block font-bold text-sky-600"
          >
            ← {t('backList')}
          </Link>
        </div>
      </main>
    )
  }

  if (!challenge) {
    return null
  }

  const displayStatus = getDisplayStatus(challenge, currentTime)

  const canEditChallenge =
    challenge.status === 'DRAFT' ||
    challenge.status === 'ACTIVE' ||
    challenge.status === 'PAUSED'

  const activeMissionCount = missions.filter(
    (mission) => mission.status === 'ACTIVE',
  ).length

  const inactiveMissionCount = missions.length - activeMissionCount

  const futureStart = Boolean(
    challenge.startAt && new Date(challenge.startAt) > new Date(currentTime),
  )

  return (
    <main className="flex flex-1 justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-5xl">
        <Link
          href="/institution/challenges"
          className="text-sm font-bold text-slate-500 hover:text-slate-800"
        >
          ← {challengesT('title')}
        </Link>

        {/* Challenge 제목 */}
        <div className="mt-6 flex flex-wrap items-start justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-bold tracking-widest text-sky-600">
                {challengesT('eyebrow')}
              </p>

              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyle(
                  displayStatus,
                )}`}
              >
                {statusLabel(displayStatus)}
              </span>
            </div>

            <h1 className="mt-3 text-3xl font-bold text-slate-900">
              {challenge.title}
            </h1>

            {challenge.region && (
              <p className="mt-2 font-semibold text-slate-500">
                📍 {challenge.region}
              </p>
            )}
          </div>

          {/* Challenge 관리 버튼 */}
          <div className="flex flex-wrap items-center gap-3">
            {/*
             * 다국어 콘텐츠 관리
             *
             * 전용 페이지에서 Challenge와 Mission의
             * 외국어 번역을 통합 관리한다.
             *
             * 종료 및 보관 상태에서도 조회는 허용하며
             * 실제 수정 가능 여부는 전용 페이지와
             * Backend에서 검사한다.
             */}
            {managementBusy ? (
              <button
                type="button"
                disabled
                className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-500"
              >
                <GlobeIcon />

                {translationManagementLabel}
              </button>
            ) : (
              <Link
                href={`/institution/challenges/${challenge.id}/translations`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-sky-700"
              >
                <GlobeIcon />

                {translationManagementLabel}
              </Link>
            )}

            {/* 기본 정보 수정 */}
            {canEditChallenge && !managementBusy ? (
              <Link
                href={`/institution/challenges/${challenge.id}/edit`}
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-sky-50"
              >
                {t('edit')}
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-500"
              >
                {t('edit')}
              </button>
            )}
          </div>
        </div>

        {/* Challenge 기본 정보 */}
        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">{t('basicInfo')}</h2>

          <div className="mt-6">
            <p className="text-sm font-bold text-slate-500">
              {newChallengeT('fields.description')}
            </p>

            <p className="mt-2 whitespace-pre-wrap leading-7 text-slate-700">
              {challenge.description || challengesT('list.noDescription')}
            </p>
          </div>

          <div className="mt-6 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-3">
            <div>
              <p className="text-sm font-bold text-slate-500">
                {newChallengeT('fields.region')}
              </p>

              <p className="mt-2 font-semibold text-slate-900">
                {challenge.region || challengesT('list.dateNotSet')}
              </p>
            </div>

            <div>
              <p className="text-sm font-bold text-slate-500">{t('startAt')}</p>

              <p className="mt-2 font-semibold text-slate-900">
                {formatDateTime(challenge.startAt)}
              </p>
            </div>

            <div>
              <p className="text-sm font-bold text-slate-500">{t('endAt')}</p>

              <p className="mt-2 font-semibold text-slate-900">
                {formatDateTime(challenge.endAt)}
              </p>
            </div>
          </div>
        </section>

        {/* Mission 관리 */}
        <section className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {t('mission.title')}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {t('mission.description')}
              </p>
            </div>

            {canManageMissions && !managementBusy ? (
              <Link
                href={`/institution/challenges/${challenge.id}/missions/new`}
                className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white hover:bg-sky-700"
              >
                {t('mission.add')}
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-500"
              >
                {t('mission.add')}
              </button>
            )}
          </div>

          {challenge.status === 'ACTIVE' && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-bold text-amber-700">
                {t('mission.locked')}
              </p>

              <p className="mt-1 text-sm leading-6 text-amber-700">
                {t('mission.lockedDescription')}
              </p>
            </div>
          )}

          {challenge.status === 'PAUSED' && (
            <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-4">
              <p className="text-sm font-bold text-sky-700">
                {t('mission.paused')}
              </p>

              <p className="mt-1 text-sm text-sky-700">
                {t('mission.pausedDescription')}
              </p>
            </div>
          )}

          {missionError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {renderNotice(missionError)}
            </div>
          )}

          {missionMessage && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
            >
              {renderNotice(missionMessage)}
            </div>
          )}

          {qrError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {renderNotice(qrError)}
            </div>
          )}

          {qrMessage && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
            >
              {renderNotice(qrMessage)}
            </div>
          )}

          {/* Mission 상태별 개수 */}
          <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold text-slate-500">
            <span>
              {t('mission.totalCount', {
                count: missions.length,
              })}
            </span>

            <span className="text-emerald-600">
              {t('mission.activeCount', {
                count: activeMissionCount,
              })}
            </span>

            <span>
              {t('mission.inactiveCount', {
                count: inactiveMissionCount,
              })}
            </span>
          </div>

          {missions.length === 0 ? (
            <div className="mt-5 rounded-3xl border border-dashed border-slate-300 bg-white px-8 py-14 text-center">
              <div className="text-5xl">📍</div>

              <h3 className="mt-5 text-xl font-bold text-slate-900">
                {t('mission.empty')}
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                {t('mission.emptyDescription')}
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {missions.map((mission, index) => (
                <div
                  key={mission.id}
                  className={`rounded-3xl border p-6 shadow-sm ${
                    mission.status === 'ACTIVE'
                      ? 'border-slate-200 bg-white'
                      : 'border-slate-300 bg-slate-50'
                  }`}
                >
                  {/* Mission 제목 및 관리 버튼 */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <p className="text-xs font-bold text-sky-600">
                          {t('mission.number', {
                            number: index + 1,
                          })}
                        </p>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            mission.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {mission.status === 'ACTIVE'
                            ? t('mission.active')
                            : t('mission.inactive')}
                        </span>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${verificationStyle(
                            mission.verificationMode,
                          )}`}
                        >
                          {verificationLabel(mission.verificationMode)}
                        </span>
                      </div>

                      <h3 className="mt-2 text-xl font-bold text-slate-900">
                        {mission.title}
                      </h3>

                      {mission.address && (
                        <p className="mt-2 text-sm text-slate-500">
                          📍 {mission.address}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {canManageMissions && !managementBusy ? (
                        <Link
                          href={`/institution/challenges/${challenge.id}/missions/${mission.id}/edit`}
                          className="rounded-lg px-3 py-2 text-sm font-bold text-sky-600 hover:bg-sky-50"
                        >
                          {t('mission.edit')}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="rounded-lg px-3 py-2 text-sm font-bold text-slate-400"
                        >
                          {t('mission.editDisabled')}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleToggleMissionStatus(mission)}
                        disabled={!canManageMissions || managementBusy}
                        className="rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-bold text-amber-700 hover:bg-amber-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        {missionStatusActionId === mission.id
                          ? t('actions.processing')
                          : mission.status === 'ACTIVE'
                            ? t('mission.deactivate')
                            : t('mission.activate')}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteMission(mission)}
                        disabled={
                          !canManageMissions ||
                          mission.hasCompletion ||
                          managementBusy
                        }
                        className="rounded-xl border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        {missionDeleteActionId === mission.id
                          ? t('actions.deleting')
                          : mission.hasCompletion
                            ? t('mission.deleteDisabled')
                            : t('mission.delete')}
                      </button>
                    </div>
                  </div>

                  {/* Mission 대표사진 */}
                  <div className="mt-5">
                    <MissionPhoto mission={mission} />
                  </div>

                  {mission.description && (
                    <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                      {mission.description}
                    </p>
                  )}

                  {/* Mission 완료 기록 */}
                  <div
                    className={`mt-4 rounded-xl border p-4 ${
                      mission.hasCompletion
                        ? 'border-amber-200 bg-amber-50'
                        : 'border-emerald-200 bg-emerald-50'
                    }`}
                  >
                    <p
                      className={`text-sm font-bold ${
                        mission.hasCompletion
                          ? 'text-amber-800'
                          : 'text-emerald-700'
                      }`}
                    >
                      {mission.hasCompletion
                        ? t('mission.completionRecords', {
                            count: mission.completionCount,
                          })
                        : t('mission.noCompletionRecords')}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-slate-600">
                      {mission.hasCompletion
                        ? t('mission.preserveRecords')
                        : t('mission.deleteAvailable')}
                    </p>
                  </div>

                  {mission.status === 'INACTIVE' && (
                    <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-sm font-bold text-slate-700">
                        {t('mission.inactiveTitle')}
                      </p>

                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        {t('mission.inactiveDescription')}
                      </p>
                    </div>
                  )}

                  {/* Mission 상세 정보 */}
                  <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-5">
                    <div>
                      <p className="text-xs font-bold text-slate-400">
                        {t('mission.verificationMode')}
                      </p>

                      <p className="mt-1 font-semibold text-slate-800">
                        {verificationLabel(mission.verificationMode)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-400">
                        {t('mission.radius')}
                      </p>

                      <p className="mt-1 font-semibold text-slate-800">
                        {format.number(mission.verificationRadius, {
                          style: 'unit',
                          unit: 'meter',
                          unitDisplay: 'short',
                          maximumFractionDigits: 2,
                        })}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-400">
                        {t('mission.latitude')}
                      </p>

                      <p className="mt-1 break-all font-semibold text-slate-800">
                        {mission.latitude}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-400">
                        {t('mission.longitude')}
                      </p>

                      <p className="mt-1 break-all font-semibold text-slate-800">
                        {mission.longitude}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-400">QR</p>

                      <p
                        className={`mt-1 font-bold ${
                          mission.qrAvailable && mission.qrActive
                            ? 'text-emerald-600'
                            : 'text-slate-500'
                        }`}
                      >
                        {mission.qrAvailable
                          ? mission.qrActive
                            ? t('qr.active')
                            : t('qr.inactive')
                          : t('qr.unused')}
                      </p>
                    </div>
                  </div>

                  {mission.qrLocationNote && (
                    <div className="mt-5 rounded-xl bg-violet-50 p-4">
                      <p className="text-xs font-bold text-violet-500">
                        {t('qr.location')}
                      </p>

                      <p className="mt-1 text-sm font-semibold text-violet-800">
                        {mission.qrLocationNote}
                      </p>
                    </div>
                  )}

                  {/* QR 관리 */}
                  {mission.verificationMode !== 'LOCATION_ONLY' && (
                    <div className="mt-5 rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-violet-800">
                            {t('qr.title')}
                          </p>

                          <p className="mt-1 text-xs leading-5 text-violet-600">
                            {t('qr.description')}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            mission.qrAvailable && mission.qrActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : mission.qrAvailable
                                ? 'bg-slate-200 text-slate-600'
                                : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {mission.qrAvailable
                            ? mission.qrActive
                              ? t('qr.activeBadge')
                              : t('qr.inactiveBadge')
                            : t('qr.notIssued')}
                        </span>
                      </div>

                      {mission.status === 'INACTIVE' && (
                        <p className="mt-3 rounded-xl bg-white p-3 text-xs text-slate-600">
                          {t('qr.inactiveMissionNotice')}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleViewQr(mission)}
                          disabled={!mission.qrAvailable || managementBusy}
                          className="rounded-xl border border-violet-300 bg-white px-4 py-2 text-sm font-bold text-violet-700 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {qrLoadingMissionId === mission.id
                            ? t('qr.loading')
                            : t('qr.view')}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleQr(mission)}
                          disabled={
                            !canManageMissions ||
                            !mission.qrAvailable ||
                            managementBusy
                          }
                          className="rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-bold text-amber-700 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {qrActionMissionId === mission.id
                            ? t('actions.processing')
                            : mission.qrActive
                              ? t('qr.deactivate')
                              : t('qr.activate')}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleReissueQr(mission)}
                          disabled={!canManageMissions || managementBusy}
                          className="rounded-xl border border-sky-300 bg-white px-4 py-2 text-sm font-bold text-sky-700 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {qrActionMissionId === mission.id
                            ? t('actions.processing')
                            : t('qr.reissue')}
                        </button>
                      </div>

                      {!canManageMissions && (
                        <p className="mt-3 text-xs font-semibold text-slate-500">
                          {t('qr.pauseRequired')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Challenge 운영 관리 */}
        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            {t('operation.title')}
          </h2>

          {operationError && (
            <div
              role="alert"
              className="mt-5 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700"
            >
              {renderNotice(operationError)}
            </div>
          )}

          {operationMessage && (
            <div
              role="status"
              className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-700"
            >
              {renderNotice(operationMessage)}
            </div>
          )}

          {/* DRAFT 상태 */}
          {challenge.status === 'DRAFT' && (
            <div className="mt-5">
              <div className="rounded-xl bg-slate-50 p-5">
                <p className="font-bold text-slate-800">
                  {t('operation.draftTitle')}
                </p>

                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {futureStart
                    ? t('operation.draftScheduledDescription')
                    : t('operation.draftDescription')}
                </p>
              </div>

              {activeMissionCount === 0 && (
                <p className="mt-4 text-sm font-semibold text-amber-700">
                  {t('operation.activeMissionRequired')}
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleActivateChallenge()}
                disabled={managementBusy || activeMissionCount === 0}
                className="mt-5 rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
              >
                {operationLoading === 'activate'
                  ? t('operation.activating')
                  : futureStart
                    ? t('operation.activateScheduled')
                    : t('operation.activate')}
              </button>

              <div className="mt-8 border-t border-red-100 pt-6">
                <p className="font-bold text-red-700">
                  {t('operation.delete')}
                </p>

                <p className="mt-2 text-sm text-slate-500">
                  {t('operation.deleteDescription')}
                </p>

                <button
                  type="button"
                  onClick={() => void handleDeleteChallenge()}
                  disabled={managementBusy}
                  className="mt-4 rounded-xl border border-red-300 bg-white px-5 py-3 font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  {operationLoading === 'delete'
                    ? t('actions.deleting')
                    : t('operation.delete')}
                </button>
              </div>
            </div>
          )}

          {/* ACTIVE 상태 */}
          {challenge.status === 'ACTIVE' && (
            <div className="mt-5">
              <div
                className={`rounded-xl border p-5 ${
                  displayStatus === 'UPCOMING'
                    ? 'border-sky-200 bg-sky-50'
                    : displayStatus === 'EXPIRED'
                      ? 'border-orange-200 bg-orange-50'
                      : 'border-emerald-200 bg-emerald-50'
                }`}
              >
                <p className="font-bold text-slate-800">
                  {displayStatus === 'UPCOMING'
                    ? t('operation.upcomingTitle')
                    : displayStatus === 'EXPIRED'
                      ? t('operation.expiredTitle')
                      : t('operation.openTitle')}
                </p>

                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {displayStatus === 'UPCOMING'
                    ? t('operation.upcomingDescription', {
                        date: formatDateTime(challenge.startAt),
                      })
                    : displayStatus === 'EXPIRED'
                      ? t('operation.expiredDescription')
                      : t('operation.openDescription')}
                </p>
              </div>

              <div className="mt-6 grid gap-5 md:grid-cols-2">
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                  <h3 className="font-bold text-amber-800">
                    {t('operation.pauseTitle')}
                  </h3>

                  <p className="mt-2 text-sm text-amber-700">
                    {t('operation.pauseDescription')}
                  </p>

                  <button
                    type="button"
                    onClick={() => void handlePauseChallenge()}
                    disabled={managementBusy}
                    className="mt-4 rounded-xl border border-amber-300 bg-white px-5 py-3 font-bold text-amber-700 hover:bg-amber-100 disabled:opacity-50"
                  >
                    {operationLoading === 'pause'
                      ? t('operation.pausing')
                      : t('operation.pause')}
                  </button>
                </div>

                <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
                  <h3 className="font-bold text-red-700">
                    {t('operation.endTitle')}
                  </h3>

                  <p className="mt-2 text-sm text-red-700">
                    {t('operation.endDescription')}
                  </p>

                  <button
                    type="button"
                    onClick={() => void handleEndChallenge()}
                    disabled={managementBusy}
                    className="mt-4 rounded-xl border border-red-300 bg-white px-5 py-3 font-bold text-red-600 hover:bg-red-100 disabled:opacity-50"
                  >
                    {operationLoading === 'end'
                      ? t('operation.ending')
                      : t('operation.end')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PAUSED 상태 */}
          {challenge.status === 'PAUSED' && (
            <div className="mt-5">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
                <p className="font-bold text-amber-800">
                  {t('operation.pausedTitle')}
                </p>

                <p className="mt-2 text-sm leading-6 text-amber-700">
                  {t('operation.pausedDescription')}
                </p>
              </div>

              {activeMissionCount === 0 && (
                <p className="mt-4 text-sm font-semibold text-amber-700">
                  {t('operation.resumeMissionRequired')}
                </p>
              )}

              <div className="mt-6 grid gap-5 md:grid-cols-2">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                  <h3 className="font-bold text-emerald-700">
                    {t('operation.resumeTitle')}
                  </h3>

                  <button
                    type="button"
                    onClick={() => void handleResumeChallenge()}
                    disabled={managementBusy || activeMissionCount === 0}
                    className="mt-4 rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    {operationLoading === 'resume'
                      ? t('operation.resuming')
                      : futureStart
                        ? t('operation.activateScheduled')
                        : t('operation.resume')}
                  </button>
                </div>

                <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
                  <h3 className="font-bold text-red-700">
                    {t('operation.endTitle')}
                  </h3>

                  <button
                    type="button"
                    onClick={() => void handleEndChallenge()}
                    disabled={managementBusy}
                    className="mt-4 rounded-xl border border-red-300 bg-white px-5 py-3 font-bold text-red-600 hover:bg-red-100 disabled:opacity-50"
                  >
                    {operationLoading === 'end'
                      ? t('operation.ending')
                      : t('operation.end')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ENDED 상태 */}
          {challenge.status === 'ENDED' && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-5">
              <p className="font-bold text-red-700">
                {t('operation.endedTitle')}
              </p>

              <p className="mt-2 text-sm text-red-700">
                {t('operation.endedDescription')}
              </p>
            </div>
          )}

          {/* ARCHIVED 상태 */}
          {challenge.status === 'ARCHIVED' && (
            <div className="mt-5 rounded-xl bg-slate-100 p-5">
              <p className="font-bold text-slate-700">
                {t('operation.archivedTitle')}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* QR 조회 모달 */}
      {qrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-8"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setQrModal(null)
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mission-qr-modal-title"
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold tracking-widest text-violet-600">
                  {t('qr.modalTitle')}
                </p>

                <h2
                  id="mission-qr-modal-title"
                  className="mt-2 text-2xl font-bold text-slate-900"
                >
                  {missions.find((mission) => mission.id === qrModal.missionId)
                    ?.title ?? qrModal.missionTitle}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-500 hover:bg-slate-100"
              >
                {t('actions.close')}
              </button>
            </div>

            <div className="mt-6 flex justify-center rounded-2xl border border-slate-200 bg-white p-5">
              <img
                src={qrModal.qrDataUrl}
                alt={t('qr.imageAlt', {
                  name:
                    missions.find((mission) => mission.id === qrModal.missionId)
                      ?.title ?? qrModal.missionTitle,
                })}
                className="h-72 w-72 max-w-full object-contain"
              />
            </div>

            <div
              className={`mt-5 rounded-xl p-4 ${
                qrModal.missionStatus === 'INACTIVE'
                  ? 'bg-slate-100 text-slate-700'
                  : qrModal.qrActive
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
              }`}
            >
              <p className="text-sm font-bold">
                {qrModal.missionStatus === 'INACTIVE'
                  ? t('qr.missionInactiveTitle')
                  : qrModal.qrActive
                    ? t('qr.activeTitle')
                    : t('qr.inactiveTitle')}
              </p>

              <p className="mt-1 text-xs leading-5">
                {qrModal.missionStatus === 'INACTIVE'
                  ? t('qr.missionInactiveDescription')
                  : qrModal.qrActive
                    ? t('qr.activeDescription')
                    : t('qr.inactiveDescription')}
              </p>
            </div>

            <div className="mt-4 rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-bold text-slate-500">{t('qr.url')}</p>

              <p className="mt-1 break-all text-xs leading-5 text-slate-600">
                {qrModal.qrUrl}
              </p>
            </div>

            <p className="mt-4 text-xs leading-5 text-slate-500">
              {t('qr.reissueNotice')}
            </p>
          </div>
        </div>
      )}
    </main>
  )
}
