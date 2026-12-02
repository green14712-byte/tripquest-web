'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTranslations, useFormatter } from 'next-intl'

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

type UserRole = 'USER' | 'INSTITUTION' | 'ADMIN'

type AuthUser = {
  id: number
  role: UserRole
  nickname?: string
  email?: string
}

type AuthMeResponse = {
  user: AuthUser
}

type VerificationMethod = 'LOCATION' | 'QR' | 'BOTH'

type VerificationResult = {
  message?: string

  completion?: {
    id?: number
    userId?: number
    missionId?: number
    verificationMethod?: VerificationMethod
    completedAt?: string
  }

  /*
   * Challenge 완료 및 신규 배지 지급 결과
   */
  challengeCompletion?: ChallengeCompletionResult

  verification?: {
    missionId?: number
    challengeId?: number
    verificationMode?: 'LOCATION_ONLY' | 'LOCATION_AND_QR' | 'LOCATION_OR_QR'

    method?: VerificationMethod
    locationVerified?: boolean
    qrVerified?: boolean
    distanceMeters?: number | null
    allowedRadiusMeters?: number
  }
}

type BadgeAchievementState = {
  userBadgeId: number
  badgeVersionId: number
  accessToken: string
}

/*
 * 로그인 확인 상태
 *
 * auth_failed:
 * 로그인 정보 조회 API가 실패한 상태
 *
 * 로그인 확인에 실패한 사용자를
 * authenticated 상태로 처리하지 않는다.
 */
type AuthState = 'checking' | 'logged_out' | 'authenticated' | 'auth_failed'

/*
 * 화면에 표시할 기본 오류 번역 키
 */
type CheckinError =
  | 'authFailed'
  | 'authError'
  | 'invalidToken'
  | 'travelerOnly'
  | 'verifyFailed'
  | 'verifyError'
  | 'invalidResponse'

/*
 * 기존 번역 키와 Backend 오류 응답을 저장한다.
 *
 * Backend 오류 코드가 등록되어 있다면
 * ApiErrors 번역을 우선 사용한다.
 */
type CheckinErrorState = {
  fallbackKey: CheckinError
  apiData?: unknown
}

/*
 * 기존 ChallengeDetail의
 * 위치 권한 관련 번역 키를 재사용한다.
 */
type LocationError =
  | 'geoUnsupported'
  | 'geoDenied'
  | 'geoUnavailable'
  | 'geoTimeout'
  | 'geoFailed'

/*
 * 위치 확인 결과
 *
 * 번역된 문자열이 아닌 실제 측정값과
 * 오류 번역 키를 저장한다.
 */
type LocationNotice =
  | {
      type: 'confirmed'
      accuracy: number
    }
  | {
      type: 'fallback'
      reason: LocationError
    }
  | null

/*
 * Backend API 오류 기록
 *
 * QR 원본 토큰, JWT, GPS 원본 좌표는
 * 개발자 콘솔에 출력하지 않는다.
 */
function logApiError(context: string, response: Response, data: unknown) {
  console.warn(context, {
    statusCode: response.status,
    code: getApiErrorCode(data),
    message: getApiErrorMessage(data),
  })
}

export default function MissionQrCheckinPage() {
  const t = useTranslations('Checkin')

  const detailT = useTranslations('ChallengeDetail')

  const apiErrorT = useTranslations('ApiErrors')

  const format = useFormatter()

  const params = useParams()

  const tokenParam = Array.isArray(params.token)
    ? params.token[0]
    : params.token

  const [authState, setAuthState] = useState<AuthState>('checking')

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)

  const [verifying, setVerifying] = useState(false)

  const [error, setError] = useState<CheckinErrorState | null>(null)

  const [locationNotice, setLocationNotice] = useState<LocationNotice>(null)

  const [result, setResult] = useState<VerificationResult | null>(null)

  /*
   * 신규 배지 획득 팝업 상태
   *
   * 이번 Mission 인증 요청에서 실제 신규 배지가
   * 지급된 경우에만 상태를 설정한다.
   */
  const [badgeAchievement, setBadgeAchievement] =
    useState<BadgeAchievementState | null>(null)

  /*
   * 현재 언어에 따른 오류 메시지
   *
   * Backend 오류 코드가 존재하면
   * ApiErrors 번역을 사용한다.
   *
   * 오류 코드가 없거나 등록되지 않았다면
   * 기존 Checkin 오류 메시지를 사용한다.
   *
   * 거리와 허용 반경 등의 details 값은
   * translateApiError에서 함께 전달한다.
   */
  const errorMessage = error
    ? translateApiError(
        error.apiData,
        apiErrorT,
        t(`errors.${error.fallbackKey}`),
      )
    : ''

  /*
   * 현재 로그인 사용자 확인
   */
  useEffect(() => {
    async function checkAuth() {
      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken) {
        setAuthState('logged_out')

        return
      }

      try {
        const response = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',
        })

        /*
         * 기존 로그인 세션 만료 처리 유지
         */
        if (response.status === 401) {
          sessionStorage.removeItem('accessToken')
          sessionStorage.removeItem('user')

          setCurrentUser(null)

          setAuthState('logged_out')

          return
        }

        /*
         * 로그인 정보 확인 실패
         *
         * Backend 오류 응답도 함께 저장한다.
         */
        if (!response.ok) {
          const data = await response.json().catch(() => null)

          logApiError('Check-in authentication failed:', response, data)

          setCurrentUser(null)

          setError({
            fallbackKey: 'authFailed',
            apiData: data,
          })

          setAuthState('auth_failed')

          return
        }

        const data = (await response
          .json()
          .catch(() => null)) as AuthMeResponse | null

        /*
         * 사용자 정보가 정상적으로
         * 반환되었는지 확인한다.
         */
        if (!data?.user) {
          setCurrentUser(null)

          setError({
            fallbackKey: 'authFailed',
          })

          setAuthState('auth_failed')

          return
        }

        setCurrentUser(data.user)

        setError(null)

        setAuthState('authenticated')
      } catch (err) {
        console.error('Check-in authentication error:', err)

        setCurrentUser(null)

        setError({
          fallbackKey: 'authError',
        })

        setAuthState('auth_failed')
      }
    }

    void checkAuth()
  }, [])

  /*
   * GPS 현재 위치 확인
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
   * 위치 확인 실패 원인을
   * 기존 번역 키로 변환한다.
   *
   * 브라우저 위치 권한 오류와
   * Backend Mission 인증 오류는
   * 서로 구분해서 처리한다.
   */
  function getLocationErrorMessage(error: unknown): LocationError {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof (error as { code?: unknown }).code === 'number'
    ) {
      const code = (error as { code: number }).code

      switch (code) {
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
   * 인증 방식 다국어 표시
   */
  function getVerificationMethodLabel(method: VerificationMethod | undefined) {
    switch (method) {
      case 'LOCATION':
        return t('methods.LOCATION')

      case 'QR':
        return t('methods.QR')

      case 'BOTH':
        return t('methods.BOTH')

      default:
        return t('methods.unknown')
    }
  }

  /*
   * 거리 및 GPS 정확도 표시
   *
   * 실제 인증에 사용하는 값은 변경하지 않고
   * 화면 표시 형식만 현재 언어에 맞춘다.
   */
  function formatDistance(value: number) {
    return format.number(value, {
      style: 'unit',

      unit: 'meter',

      unitDisplay: 'short',

      maximumFractionDigits: 2,
    })
  }

  /*
   * 현재 위치 확인 안내
   *
   * 위치 확인 결과가 저장된 뒤
   * 언어가 변경되더라도 다시 번역할 수 있다.
   */
  function getLocationNoticeText() {
    if (!locationNotice) {
      return ''
    }

    if (locationNotice.type === 'confirmed') {
      return t('location.confirmed', {
        accuracy: formatDistance(locationNotice.accuracy),
      })
    }

    return t('location.fallback', {
      reason: detailT(locationNotice.reason),
    })
  }

  /*
   * Mission QR 인증
   *
   * QR 단독 인증 및 위치 + QR 인증을 처리한다.
   *
   * 이번 인증에서 Challenge를 최초 완료하고
   * 신규 배지를 지급받은 경우 획득 팝업을 표시한다.
   */
  async function handleVerify() {
    /*
     * 인증 처리 중이거나
     * 이미 인증 결과가 존재하는 경우
     * 중복 요청하지 않는다.
     */
    if (verifying || result) {
      return
    }

    /*
     * 로그인 정보 조회에 실패한 경우
     * Mission 인증 요청을 보내지 않는다.
     */
    if (authState !== 'authenticated' || !currentUser) {
      return
    }

    if (!tokenParam) {
      setError({
        fallbackKey: 'invalidToken',
      })

      return
    }

    if (currentUser.role !== 'USER') {
      setError({
        fallbackKey: 'travelerOnly',
      })

      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      setCurrentUser(null)

      setAuthState('logged_out')

      return
    }

    setVerifying(true)

    setError(null)

    setLocationNotice(null)

    setResult(null)

    let position: GeolocationPosition | null = null

    /*
     * QR Mission 중에는
     * LOCATION_AND_QR 방식도 있으므로
     * 현재 위치를 먼저 확인해본다.
     *
     * 위치 확인에 실패해도 바로 중단하지 않는다.
     *
     * LOCATION_OR_QR이라면
     * QR만으로도 성공할 수 있기 때문이다.
     */
    try {
      position = await getCurrentPosition()

      setLocationNotice({
        type: 'confirmed',

        accuracy: Math.round(position.coords.accuracy),
      })
    } catch (locationError) {
      const locationFailureReason = getLocationErrorMessage(locationError)

      setLocationNotice({
        type: 'fallback',

        reason: locationFailureReason,
      })
    }

    try {
      /*
       * 기존 Mission QR 인증 요청 구조 유지
       *
       * GPS 위치 확인에 성공한 경우에만
       * 위도, 경도, 정확도를 함께 전달한다.
       */
      const body: {
        qrToken: string
        latitude?: number
        longitude?: number
        accuracy?: number
      } = {
        qrToken: tokenParam,
      }

      if (position) {
        body.latitude = position.coords.latitude

        body.longitude = position.coords.longitude

        body.accuracy = position.coords.accuracy
      }

      /*
       * 기존 Mission 인증 API
       */
      const response = await fetch(
        `${API_BASE_URL}/mission-completions/verify`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',

            Authorization: `Bearer ${accessToken}`,
          },

          body: JSON.stringify(body),
        },
      )

      /*
       * 인증 토큰이 만료되었거나
       * 로그인이 유효하지 않은 경우
       */
      if (response.status === 401) {
        sessionStorage.removeItem('accessToken')
        sessionStorage.removeItem('user')

        setCurrentUser(null)

        setAuthState('logged_out')

        return
      }

      const data = (await response
        .json()
        .catch(() => null)) as VerificationResult | null

      /*
       * Backend Mission QR 인증 실패
       *
       * 유효하지 않은 QR,
       * 비활성화된 QR,
       * GPS 정확도 부족,
       * 인증 반경 초과,
       * Challenge 미참여,
       * 이미 완료한 Mission 등의
       * 상세 오류를 현재 언어로 표시한다.
       */
      if (!response.ok) {
        logApiError('Mission QR verification failed:', response, data)

        setError({
          fallbackKey: 'verifyFailed',

          apiData: data,
        })

        return
      }

      /*
       * 성공 응답의 JSON 정보를 확인하지 못한 경우
       *
       * 이미 서버에서 Mission 인증이 완료됐을 수 있으므로
       * 성공 여부를 임의로 판단하지 않는다.
       */
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        setError({
          fallbackKey: 'invalidResponse',
        })

        return
      }

      /*
       * 기존 QR 인증 성공 결과 저장
       */
      setResult(data)

      setError(null)

      /*
       * 신규 배지 획득 여부 확인
       *
       * 이번 인증으로 Challenge를 최초 완료했고,
       * 실제 신규 UserBadge가 발급된 경우에만
       * 배지 획득 팝업을 표시한다.
       *
       * 기존 완료자, 일반 Mission 완료,
       * 과거 배지 복원 등의 경우에는 표시하지 않는다.
       */
      const challengeCompletion = data.challengeCompletion

      if (hasNewBadgeAward(challengeCompletion)) {
        setBadgeAchievement({
          userBadgeId: challengeCompletion.userBadgeId,

          badgeVersionId: challengeCompletion.badgeVersionId,

          accessToken,
        })
      }
    } catch (err) {
      console.error('Mission QR verification error:', err)

      setError({
        fallbackKey: 'verifyError',
      })
    } finally {
      setVerifying(false)
    }
  }

  /*
   * 로그인 상태 확인 중
   */
  if (authState === 'checking') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div role="status" className="text-center">
          <div className="text-5xl">📱</div>

          <p className="mt-5 font-semibold text-slate-500">{t('loading')}</p>
        </div>
      </main>
    )
  }

  /*
   * 로그인하지 않은 사용자
   */
  if (authState === 'logged_out') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="text-5xl">🔐</div>

          <p className="mt-6 text-sm font-bold tracking-widest text-sky-600">
            {t('eyebrow')}
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {t('loginRequired.title')}
          </h1>

          <p className="mt-4 leading-7 text-slate-600">
            {t('loginRequired.description')}
          </p>

          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="text-sm font-bold text-amber-800">
              {t('loginRequired.rescanTitle')}
            </p>

            <p className="mt-2 text-sm leading-6 text-amber-700">
              {t('loginRequired.rescanDescription')}
            </p>
          </div>

          <Link
            href="/login"
            className="mt-7 inline-flex rounded-xl bg-sky-600 px-7 py-3 font-bold text-white transition hover:bg-sky-700"
          >
            {t('loginRequired.login')}
          </Link>
        </div>
      </main>
    )
  }

  /*
   * 로그인 정보 조회 실패
   *
   * 로그인 여부를 확인하지 못한 상태에서
   * Mission 인증 버튼을 표시하지 않는다.
   *
   * 기존 Checkin 번역 항목을 재사용한다.
   */
  if (authState === 'auth_failed') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="text-5xl">⚠️</div>

          <p className="mt-6 text-sm font-bold tracking-widest text-violet-600">
            {t('eyebrow')}
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {t('errors.title')}
          </h1>

          <div
            role="alert"
            className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5"
          >
            <p className="whitespace-pre-wrap text-sm font-semibold leading-6 text-red-700">
              {errorMessage || t('errors.authFailed')}
            </p>
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex rounded-xl bg-sky-600 px-7 py-3 font-bold text-white transition hover:bg-sky-700"
            >
              {t('loginRequired.login')}
            </Link>

            <Link
              href="/"
              className="inline-flex rounded-xl border border-slate-300 px-6 py-3 font-bold text-slate-700 transition hover:bg-slate-50"
            >
              {t('actions.backList')}
            </Link>
          </div>
        </div>
      </main>
    )
  }

  /*
   * 기관 및 관리자 계정 접근 제한
   */
  if (currentUser && currentUser.role !== 'USER') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="text-5xl">🚫</div>

          <p className="mt-6 text-sm font-bold tracking-widest text-violet-600">
            {t('eyebrow')}
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {t('travelerOnly.title')}
          </h1>

          <p className="mt-4 leading-7 text-slate-600">
            {t('travelerOnly.description')}
          </p>

          <Link
            href="/"
            className="mt-7 inline-flex rounded-xl border border-slate-300 px-6 py-3 font-bold text-slate-700 transition hover:bg-slate-50"
          >
            {t('travelerOnly.backHome')}
          </Link>
        </div>
      </main>
    )
  }

  /*
   * Mission QR 인증 메인 화면
   */
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-12">
      <div className="mx-auto w-full max-w-2xl">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-100 text-3xl">
            📱
          </div>

          <p className="mt-6 text-sm font-bold tracking-widest text-violet-600">
            {t('eyebrow')}
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {t('title')}
          </h1>

          <p className="mt-4 leading-7 text-slate-600">{t('description')}</p>

          {/* 인증 방식 안내 */}
          <div className="mt-7 rounded-2xl border border-sky-200 bg-sky-50 p-5">
            <p className="font-bold text-sky-800">{t('methodNotice.title')}</p>

            <p className="mt-2 text-sm leading-6 text-sky-700">
              {t('methodNotice.description')}
            </p>
          </div>

          {/* 위치 확인 결과 */}
          {locationNotice && (
            <div
              role="status"
              className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5"
            >
              <p className="text-sm font-semibold leading-6 text-slate-600">
                📍 {getLocationNoticeText()}
              </p>
            </div>
          )}

          {/* 인증 실패 */}
          {errorMessage && (
            <div
              role="alert"
              className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-5"
            >
              <p className="font-bold text-red-700">{t('errors.title')}</p>

              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-red-700">
                {errorMessage}
              </p>
            </div>
          )}

          {/* 인증 성공 */}
          {result ? (
            <div className="mt-7">
              <div
                role="status"
                className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6"
              >
                <div className="text-4xl">✅</div>

                <h2 className="mt-4 text-2xl font-bold text-emerald-800">
                  {t('success.title')}
                </h2>

                <p className="mt-3 leading-7 text-emerald-700">
                  {t('success.description')}
                </p>

                {/* 인증 결과 상세 정보 */}
                <div className="mt-5 grid gap-3 rounded-xl bg-white/70 p-4 text-sm text-emerald-800 sm:grid-cols-2">
                  {/* 인증 방법 */}
                  <p>
                    {t('success.method')}:{' '}
                    <strong>
                      {getVerificationMethodLabel(
                        result.verification?.method ??
                          result.completion?.verificationMethod,
                      )}
                    </strong>
                  </p>

                  {/* Mission 장소와 현재 위치의 거리 */}
                  {typeof result.verification?.distanceMeters === 'number' && (
                    <p>
                      {t('success.distance')}:{' '}
                      <strong>
                        {t('success.approximateDistance', {
                          distance: formatDistance(
                            result.verification.distanceMeters,
                          ),
                        })}
                      </strong>
                    </p>
                  )}

                  {/* Mission GPS 인증 반경 */}
                  {typeof result.verification?.allowedRadiusMeters ===
                    'number' && (
                    <p>
                      {t('success.radius')}:{' '}
                      <strong>
                        {formatDistance(
                          result.verification.allowedRadiusMeters,
                        )}
                      </strong>
                    </p>
                  )}

                  {/* QR 인증 결과 */}
                  <p>
                    {t('success.qr')}:{' '}
                    <strong>
                      {result.verification?.qrVerified
                        ? t('success.verified')
                        : t('success.notUsed')}
                    </strong>
                  </p>

                  {/* 위치 인증 결과 */}
                  <p>
                    {t('success.location')}:{' '}
                    <strong>
                      {result.verification?.locationVerified
                        ? t('success.verified')
                        : t('success.notUsed')}
                    </strong>
                  </p>
                </div>
              </div>

              {/* Challenge 상세 페이지 이동 */}
              {result.verification?.challengeId ? (
                <Link
                  href={`/challenges/${result.verification.challengeId}`}
                  className="mt-6 inline-flex w-full justify-center rounded-xl bg-emerald-600 px-6 py-4 font-bold text-white transition hover:bg-emerald-700"
                >
                  {t('success.viewProgress')}
                </Link>
              ) : (
                <Link
                  href="/"
                  className="mt-6 inline-flex w-full justify-center rounded-xl bg-emerald-600 px-6 py-4 font-bold text-white transition hover:bg-emerald-700"
                >
                  {t('success.backList')}
                </Link>
              )}
            </div>
          ) : (
            <>
              {/* Mission 인증 시작 */}
              <button
                type="button"
                onClick={handleVerify}
                disabled={
                  verifying || authState !== 'authenticated' || !currentUser
                }
                className={`mt-7 w-full rounded-xl px-6 py-4 text-lg font-bold transition ${
                  verifying || authState !== 'authenticated' || !currentUser
                    ? 'cursor-not-allowed bg-slate-300 text-white'
                    : 'bg-violet-600 text-white hover:bg-violet-700'
                }`}
              >
                {verifying ? t('actions.verifying') : t('actions.start')}
              </button>

              {/* 위치 권한 및 QR 원본 안내 */}
              <p className="mt-4 text-center text-xs leading-5 text-slate-400">
                {t('privacyNotice')}
              </p>
            </>
          )}
        </div>

        {/* 인증 전 Challenge 목록 이동 */}
        {!result && (
          <div className="mt-6 text-center">
            <Link
              href="/"
              className="text-sm font-bold text-slate-500 transition hover:text-slate-700"
            >
              ← {t('actions.backList')}
            </Link>
          </div>
        )}
      </div>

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
