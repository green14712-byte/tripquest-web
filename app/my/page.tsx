'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'

import { API_BASE_URL } from '../lib/api'
import { supabase } from '../lib/supabase'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../lib/api-error'

type User = {
  id: number
  email: string
  nickname: string | null
  role: 'USER' | 'INSTITUTION' | 'ADMIN'
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED'
  institutionId: number | null
  googleConnected: boolean
}

type InstitutionApplication = {
  id: number
  institutionName: string
  representativeName: string
  contactEmail: string
  contactPhone?: string | null
  address?: string | null
  website?: string | null
  description?: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  rejectionReason?: string | null
  createdAt?: string
  reviewedAt?: string | null
}

type ApiResponse = {
  statusCode?: number
  code?: string
  message?: string | string[]
  error?: string
}

type PageError = 'accountLoadFailed' | 'applicationLoadFailed' | 'loadError'

type GoogleLinkError = 'googleStartFailed' | 'googleLinkError' | ''

type PasswordError =
  | 'currentPasswordInvalid'
  | 'passwordTooShort'
  | 'passwordTooLong'
  | 'passwordMismatch'
  | 'passwordChangeFailed'
  | 'serverConnection'

type WithdrawError =
  | 'withdrawPasswordRequired'
  | 'withdrawFailed'
  | 'serverConnection'

/*
 * 오류 메시지 대신 기본 번역 키와
 * Backend 오류 응답을 저장한다.
 *
 * 선택된 언어가 변경되면
 * 오류 메시지도 현재 언어에 맞게 번역한다.
 */
type LocalizedErrorState<T extends string> = {
  fallbackKey: T

  apiData?: unknown
}

const SECTION_CLASS =
  'mt-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm'

const PASSWORD_INPUT_CLASS =
  'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-100'

const ERROR_CLASS =
  'mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700'

const SUCCESS_CLASS =
  'mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700'

const CANCEL_BUTTON_CLASS =
  'rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50'

/*
 * 예상된 Backend API 오류 기록
 *
 * 사용자 화면에는 번역된 오류 메시지를 표시하고
 * 개발자 콘솔에서는 실제 오류 코드를 확인한다.
 */
function logApiError(context: string, response: Response, data: unknown) {
  console.warn(context, {
    statusCode: response.status,

    code: getApiErrorCode(data),

    message: getApiErrorMessage(data),
  })
}

export default function MyPage() {
  const router = useRouter()

  const t = useTranslations('My')

  const commonT = useTranslations('Common')

  const resetT = useTranslations('ForgotPassword')

  const apiErrorT = useTranslations('ApiErrors')

  const [user, setUser] = useState<User | null>(null)

  const [application, setApplication] = useState<InstitutionApplication | null>(
    null,
  )

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState<LocalizedErrorState<PageError> | null>(
    null,
  )

  /*
   * Google 계정 연결 UI 상태
   */
  const [googleLinkLoading, setGoogleLinkLoading] = useState(false)

  const [googleLinkError, setGoogleLinkError] = useState<GoogleLinkError>('')

  const [googleLinkSuccess, setGoogleLinkSuccess] = useState(false)

  /*
   * 비밀번호 변경 UI 상태
   */
  const [passwordOpen, setPasswordOpen] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')

  const [newPassword, setNewPassword] = useState('')

  const [newPasswordConfirm, setNewPasswordConfirm] = useState('')

  const [passwordError, setPasswordError] =
    useState<LocalizedErrorState<PasswordError> | null>(null)

  const [passwordSuccess, setPasswordSuccess] = useState(false)

  const [passwordLoading, setPasswordLoading] = useState(false)

  /*
   * 회원탈퇴 UI 상태
   */
  const [withdrawOpen, setWithdrawOpen] = useState(false)

  const [withdrawPassword, setWithdrawPassword] = useState('')

  const [withdrawError, setWithdrawError] =
    useState<LocalizedErrorState<WithdrawError> | null>(null)

  const [withdrawLoading, setWithdrawLoading] = useState(false)

  /*
   * 계정 정보 조회 오류 번역
   */
  const pageErrorMessage = error
    ? translateApiError(
        error.apiData,
        apiErrorT,
        t(`errors.${error.fallbackKey}`),
      )
    : ''

  /*
   * 기존 비밀번호 검증 메시지를 재사용한다.
   *
   * 비밀번호 길이 및 일치 여부 검사는
   * ForgotPassword 번역 항목을 사용한다.
   *
   * 나머지는 My 번역 항목을 사용한다.
   *
   * Backend 오류 코드가 존재하면
   * ApiErrors 번역을 우선한다.
   */
  function getPasswordErrorMessage(
    errorState: LocalizedErrorState<PasswordError> | null,
  ) {
    if (!errorState) {
      return ''
    }

    const errorKey = errorState.fallbackKey

    let fallback: string

    if (
      errorKey === 'passwordTooShort' ||
      errorKey === 'passwordTooLong' ||
      errorKey === 'passwordMismatch'
    ) {
      fallback = resetT(`errors.${errorKey}`)
    } else {
      fallback = t(`errors.${errorKey}`)
    }

    return translateApiError(errorState.apiData, apiErrorT, fallback)
  }

  const passwordErrorMessage = getPasswordErrorMessage(passwordError)

  /*
   * 회원탈퇴 오류 번역
   */
  const withdrawErrorMessage = withdrawError
    ? translateApiError(
        withdrawError.apiData,
        apiErrorT,
        t(`errors.${withdrawError.fallbackKey}`),
      )
    : ''

  /*
   * 현재 사용자 및 기관 신청 정보 조회
   */
  useEffect(() => {
    const googleLinkMessage = sessionStorage.getItem('googleLinkMessage')

    if (googleLinkMessage) {
      setGoogleLinkSuccess(true)

      sessionStorage.removeItem('googleLinkMessage')
    }

    const googleLinkErrorMessage = sessionStorage.getItem('googleLinkError')

    if (googleLinkErrorMessage) {
      console.warn(
        'Google account link callback error:',
        googleLinkErrorMessage,
      )

      setGoogleLinkError('googleLinkError')

      sessionStorage.removeItem('googleLinkError')
    }

    async function loadMyPage() {
      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken) {
        router.replace('/login')

        return
      }

      try {
        /*
         * 현재 로그인 사용자 먼저 조회
         *
         * ADMIN은 기관 신청 조회 API를
         * 호출하지 않는다.
         */
        const meResponse = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',
        })

        /*
         * 기존 인증 만료 및 계정 접근 제한 정책 유지
         *
         * 401 또는 403 응답이면
         * 기존 로그인 정보를 제거하고
         * 로그인 페이지로 이동한다.
         */
        if (meResponse.status === 401 || meResponse.status === 403) {
          sessionStorage.removeItem('accessToken')

          sessionStorage.removeItem('user')

          router.replace('/login')

          return
        }

        /*
         * 사용자 정보 조회 실패
         */
        if (!meResponse.ok) {
          const meErrorData = await meResponse.json().catch(() => null)

          logApiError('Current user load failed:', meResponse, meErrorData)

          setError({
            fallbackKey: 'accountLoadFailed',

            apiData: meErrorData,
          })

          return
        }

        const meData = await meResponse.json()

        const currentUser: User = meData.user ?? meData

        setUser(currentUser)

        sessionStorage.setItem('user', JSON.stringify(currentUser))

        /*
         * ADMIN은 기관 신청 대상 제외
         */
        if (currentUser.role === 'ADMIN') {
          setApplication(null)

          return
        }

        /*
         * USER / INSTITUTION 기관 신청 조회
         */
        const applicationResponse = await fetch(
          `${API_BASE_URL}/institution-applications/me`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },

            cache: 'no-store',
          },
        )

        if (applicationResponse.ok) {
          const applicationData = await applicationResponse.json()

          const received =
            applicationData.application ?? applicationData ?? null

          /*
           * 배열이면 가장 최근 신청 표시
           */
          if (Array.isArray(received)) {
            const sorted = [...received].sort(
              (a: InstitutionApplication, b: InstitutionApplication) =>
                b.id - a.id,
            )

            setApplication(sorted[0] ?? null)
          } else {
            setApplication(received)
          }
        } else if (applicationResponse.status === 404) {
          setApplication(null)
        } else {
          const applicationData = await applicationResponse
            .json()
            .catch(() => null)

          const message = applicationData?.message

          /*
           * 기존 Backend 응답 처리 방식 유지
           *
           * 아직 기관 신청 서비스의 오류 코드는
           * 적용되지 않았으므로 기존 처리 방식도 유지한다.
           */
          if (
            !getApiErrorCode(applicationData) &&
            typeof message === 'string' &&
            message.includes('신청')
          ) {
            setApplication(null)
          } else {
            logApiError(
              'Institution application load failed:',
              applicationResponse,
              applicationData,
            )

            setError({
              fallbackKey: 'applicationLoadFailed',

              apiData: applicationData,
            })
          }
        }
      } catch (err) {
        console.error('My page load error:', err)

        setError({
          fallbackKey: 'loadError',
        })
      } finally {
        setLoading(false)
      }
    }

    void loadMyPage()
  }, [router])

  /*
   * Google 계정 연결 시작
   *
   * 실제 연결 처리는
   * /auth/callback?mode=link 에서 진행한다.
   *
   * Backend 오류 코드 번역은
   * AuthCallback 페이지에서 처리한다.
   */
  async function startGoogleLink() {
    if (googleLinkLoading) {
      return
    }

    setGoogleLinkError('')

    setGoogleLinkSuccess(false)

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    setGoogleLinkLoading(true)

    try {
      const redirectTo = `${window.location.origin}/auth/callback?mode=link`

      const { error: googleError } = await supabase.auth.signInWithOAuth({
        provider: 'google',

        options: {
          redirectTo,

          queryParams: {
            prompt: 'select_account',
          },
        },
      })

      if (googleError) {
        console.warn('Google account link start failed:', googleError.message)

        setGoogleLinkError('googleStartFailed')
      }
    } catch (err) {
      console.error('Google account link error:', err)

      setGoogleLinkError('googleLinkError')
    } finally {
      setGoogleLinkLoading(false)
    }
  }

  /*
   * 비밀번호 변경
   */
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (passwordLoading) {
      return
    }

    setPasswordError(null)

    setPasswordSuccess(false)

    /*
     * 현재 비밀번호 입력 검증
     */
    if (currentPassword.length < 8) {
      setPasswordError({
        fallbackKey: 'currentPasswordInvalid',
      })

      return
    }

    /*
     * 새 비밀번호 최소 길이 검증
     */
    if (newPassword.length < 8) {
      setPasswordError({
        fallbackKey: 'passwordTooShort',
      })

      return
    }

    /*
     * 새 비밀번호 최대 길이 검증
     */
    if (newPassword.length > 64) {
      setPasswordError({
        fallbackKey: 'passwordTooLong',
      })

      return
    }

    /*
     * 새 비밀번호 일치 여부 검증
     */
    if (newPassword !== newPasswordConfirm) {
      setPasswordError({
        fallbackKey: 'passwordMismatch',
      })

      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    setPasswordLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',

          Authorization: `Bearer ${accessToken}`,
        },

        body: JSON.stringify({
          currentPassword,

          newPassword,
        }),
      })

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      /*
       * 비밀번호 변경 실패
       *
       * 현재 비밀번호 불일치,
       * 기존 비밀번호와 동일,
       * 비밀번호 변경 불가능 계정 등의
       * Backend 오류 코드를 번역한다.
       */
      if (!response.ok) {
        logApiError('Password change failed:', response, data)

        setPasswordError({
          fallbackKey: 'passwordChangeFailed',

          apiData: data,
        })

        return
      }

      /*
       * 비밀번호 변경 완료 후
       * 기존 입력값 초기화
       */
      setCurrentPassword('')

      setNewPassword('')

      setNewPasswordConfirm('')

      setPasswordSuccess(true)
    } catch (err) {
      console.error('Password change request error:', err)

      setPasswordError({
        fallbackKey: 'serverConnection',
      })
    } finally {
      setPasswordLoading(false)
    }
  }

  /*
   * 회원탈퇴
   */
  async function withdrawAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!user || withdrawLoading) {
      return
    }

    setWithdrawError(null)

    /*
     * 기존 비밀번호 입력 검증
     */
    if (withdrawPassword.length < 8) {
      setWithdrawError({
        fallbackKey: 'withdrawPasswordRequired',
      })

      return
    }

    /*
     * 첫 번째 탈퇴 확인
     */
    const confirmed = window.confirm(t('withdraw.firstConfirm'))

    if (!confirmed) {
      return
    }

    /*
     * 두 번째 최종 탈퇴 확인
     */
    const finalConfirmed = window.confirm(t('withdraw.finalConfirm'))

    if (!finalConfirmed) {
      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    setWithdrawLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/withdraw`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',

          Authorization: `Bearer ${accessToken}`,
        },

        body: JSON.stringify({
          password: withdrawPassword,
        }),
      })

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      /*
       * 회원탈퇴 실패
       *
       * 비밀번호 불일치,
       * 이미 탈퇴된 계정,
       * 관리자 탈퇴 제한 등의
       * Backend 오류 코드를 번역한다.
       */
      if (!response.ok) {
        logApiError('Account withdrawal failed:', response, data)

        setWithdrawError({
          fallbackKey: 'withdrawFailed',

          apiData: data,
        })

        return
      }

      /*
       * 회원탈퇴 완료 후 기존 로그인 정보 제거
       */
      sessionStorage.removeItem('accessToken')

      sessionStorage.removeItem('user')

      setWithdrawPassword('')

      window.alert(t('withdraw.success'))

      router.replace('/')

      router.refresh()
    } catch (err) {
      console.error('Account withdrawal request error:', err)

      setWithdrawError({
        fallbackKey: 'serverConnection',
      })
    } finally {
      setWithdrawLoading(false)
    }
  }

  /*
   * 계정 정보 로딩
   */
  if (loading) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <p className="font-semibold text-slate-500">{t('loading')}</p>
      </main>
    )
  }

  /*
   * 계정 정보 조회 오류
   */
  if (error) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <div className="w-full max-w-xl rounded-2xl border border-red-200 bg-white p-8">
          <h1 className="text-xl font-bold text-slate-900">
            {t('loadFailed')}
          </h1>

          <p role="alert" className="mt-3 text-sm text-red-600">
            {pageErrorMessage}
          </p>

          <Link href="/" className="mt-6 inline-block font-bold text-sky-600">
            {t('backHome')}
          </Link>
        </div>
      </main>
    )
  }

  if (!user) {
    return null
  }

  return (
    <main className="flex flex-1 justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-3xl">
        <div>
          <p className="text-sm font-bold tracking-widest text-sky-600">
            TRIP QUEST KOREA
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {t('title')}
          </h1>

          <p className="mt-2 text-slate-600">{t('description')}</p>
        </div>

        {/* 계정 정보 */}
        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-500">
                {t('account')}
              </p>

              <h2 className="mt-1 text-2xl font-bold text-slate-900">
                {user.nickname ?? t('defaultUser')}
              </h2>
            </div>

            <span
              className={`rounded-full px-4 py-2 text-sm font-bold ${
                user.role === 'ADMIN'
                  ? 'bg-red-100 text-red-700'
                  : user.role === 'INSTITUTION'
                    ? 'bg-violet-100 text-violet-700'
                    : 'bg-sky-100 text-sky-700'
              }`}
            >
              {t(`roles.${user.role}`)}
            </span>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-bold text-slate-500">{t('email')}</p>

              <p className="mt-1 break-all font-medium text-slate-900">
                {user.email}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-bold text-slate-500">
                {t('currentRole')}
              </p>

              <p className="mt-1 font-medium text-slate-900">{user.role}</p>
            </div>
          </div>
        </section>

        {/* USER 배지 장식장 */}
        {user.role === 'USER' && (
          <section className="mt-6 overflow-hidden rounded-3xl border border-violet-200 bg-white shadow-sm">
            <div className="relative overflow-hidden bg-linear-to-br from-violet-50 via-white to-sky-50 p-8">
              <div className="absolute -right-12 -top-16 h-44 w-44 rounded-full bg-violet-200/30" />

              <div className="absolute -bottom-20 -left-12 h-44 w-44 rounded-full bg-sky-200/30" />

              <div className="relative">
                <div className="flex items-start gap-5">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-4xl shadow-sm">
                    🏆
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold tracking-widest text-violet-600">
                      {t('badge.eyebrow')}
                    </p>

                    <h2 className="mt-1 text-2xl font-black text-slate-900">
                      {t('badge.title')}
                    </h2>

                    <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">
                      {t('badge.description')}
                    </p>
                  </div>
                </div>

                <div className="mt-6 rounded-2xl border border-white/80 bg-white/70 p-4 backdrop-blur">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl" aria-hidden="true">
                      ✨
                    </span>

                    <p className="text-sm leading-6 text-slate-600">
                      {t('badge.preservation')}
                    </p>
                  </div>
                </div>

                <Link
                  href="/my/badges"
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 font-bold text-white shadow-sm transition hover:bg-violet-700"
                >
                  <span>{t('badge.view')}</span>

                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Google 계정 연결 */}
        <section className={SECTION_CLASS}>
          <p className="text-sm font-semibold text-sky-600">{t('security')}</p>

          <h2 className="mt-1 text-xl font-bold text-slate-900">
            {t('google.title')}
          </h2>

          {user.googleConnected ? (
            <>
              <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                <p className="font-bold text-emerald-800">
                  {t('google.connected')}
                </p>

                <p className="mt-2 text-sm leading-6 text-emerald-700">
                  {t('google.connectedDescription')}
                </p>

                <p className="mt-2 break-all text-sm text-emerald-700">
                  {t('google.connectedEmail')}{' '}
                  <span className="font-bold">{user.email}</span>
                </p>
              </div>

              {googleLinkSuccess && (
                <div role="status" className={SUCCESS_CLASS}>
                  {t('google.success')}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {t('google.description')}
              </p>

              <div className="mt-5 rounded-2xl bg-slate-50 p-5">
                <p className="font-bold text-slate-800">
                  {t('google.availableAccount')}
                </p>

                <p className="mt-2 break-all text-sm leading-6 text-slate-600">
                  {t('google.availableDescription')}{' '}
                  <span className="font-bold text-slate-800">{user.email}</span>
                </p>
              </div>

              {googleLinkError && (
                <div role="alert" className={ERROR_CLASS}>
                  {t(`errors.${googleLinkError}`)}
                </div>
              )}

              {googleLinkSuccess && (
                <div role="status" className={SUCCESS_CLASS}>
                  {t('google.success')}
                </div>
              )}

              <button
                type="button"
                onClick={() => void startGoogleLink()}
                disabled={googleLinkLoading}
                className="mt-5 flex items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm font-black text-slate-700">
                  G
                </span>

                {googleLinkLoading
                  ? t('google.connecting')
                  : t('google.connect')}
              </button>
            </>
          )}
        </section>

        {/* 비밀번호 변경 */}
        <section className={SECTION_CLASS}>
          <p className="text-sm font-semibold text-sky-600">{t('security')}</p>

          <h2 className="mt-1 text-xl font-bold text-slate-900">
            {t('password.title')}
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-600">
            {t('password.description')}
          </p>

          {!passwordOpen && (
            <button
              type="button"
              onClick={() => {
                setPasswordOpen(true)

                setPasswordError(null)

                setPasswordSuccess(false)
              }}
              className="mt-5 rounded-xl bg-sky-600 px-5 py-3 font-bold text-white transition hover:bg-sky-700"
            >
              {t('password.title')}
            </button>
          )}

          {passwordOpen && (
            <form
              onSubmit={changePassword}
              className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5"
            >
              <div>
                <label
                  htmlFor="currentPassword"
                  className="block text-sm font-bold text-slate-700"
                >
                  {t('password.current')}
                </label>

                <input
                  id="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  disabled={passwordLoading}
                  placeholder={t('password.current')}
                  className={PASSWORD_INPUT_CLASS}
                />
              </div>

              <div className="mt-4">
                <label
                  htmlFor="newPassword"
                  className="block text-sm font-bold text-slate-700"
                >
                  {resetT('fields.newPassword')}
                </label>

                <input
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  disabled={passwordLoading}
                  placeholder={resetT('fields.newPassword')}
                  className={PASSWORD_INPUT_CLASS}
                />

                <p className="mt-2 text-xs text-slate-500">
                  {resetT('fields.passwordHint')}
                </p>
              </div>

              <div className="mt-4">
                <label
                  htmlFor="newPasswordConfirm"
                  className="block text-sm font-bold text-slate-700"
                >
                  {resetT('fields.newPasswordConfirm')}
                </label>

                <input
                  id="newPasswordConfirm"
                  type="password"
                  autoComplete="new-password"
                  value={newPasswordConfirm}
                  onChange={(event) =>
                    setNewPasswordConfirm(event.target.value)
                  }
                  disabled={passwordLoading}
                  placeholder={resetT('fields.newPasswordConfirmPlaceholder')}
                  className={PASSWORD_INPUT_CLASS}
                />
              </div>

              {passwordErrorMessage && (
                <div role="alert" className={ERROR_CLASS}>
                  {passwordErrorMessage}
                </div>
              )}

              {passwordSuccess && (
                <div role="status" className={SUCCESS_CLASS}>
                  {t('password.success')}
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="rounded-xl bg-sky-600 px-5 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {passwordLoading
                    ? t('password.changing')
                    : t('password.title')}
                </button>

                <button
                  type="button"
                  disabled={passwordLoading}
                  onClick={() => {
                    setPasswordOpen(false)

                    setCurrentPassword('')

                    setNewPassword('')

                    setNewPasswordConfirm('')

                    setPasswordError(null)

                    setPasswordSuccess(false)
                  }}
                  className={CANCEL_BUTTON_CLASS}
                >
                  {commonT('cancel')}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* ADMIN 전용 안내 */}
        {user.role === 'ADMIN' && (
          <section className="mt-6 rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
            <p className="text-sm font-semibold text-red-500">
              {t('admin.account')}
            </p>

            <h2 className="mt-1 text-xl font-bold text-slate-900">
              {t('admin.title')}
            </h2>

            <div className="mt-5 rounded-2xl bg-red-50 p-5">
              <p className="font-bold text-red-800">{t('admin.loggedIn')}</p>

              <p className="mt-2 text-sm leading-6 text-red-700">
                {t('admin.description')}
              </p>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Link
                href="/admin/institution-applications"
                className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 font-bold text-amber-800 transition hover:bg-amber-100"
              >
                {commonT('institutionApplications')}
              </Link>

              <Link
                href="/admin/users"
                className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 font-bold text-red-700 transition hover:bg-red-100"
              >
                {commonT('userManagement')}
              </Link>
            </div>
          </section>
        )}

        {/* USER / INSTITUTION 기관 신청 상태 */}
        {user.role !== 'ADMIN' && (
          <section className={SECTION_CLASS}>
            <p className="text-sm font-semibold text-slate-500">
              {t('institution.account')}
            </p>

            <h2 className="mt-1 text-xl font-bold text-slate-900">
              {t('institution.title')}
            </h2>

            {!application && (
              <div className="mt-6 rounded-2xl bg-slate-50 p-5">
                <p className="font-bold text-slate-800">
                  {t('institution.noApplication')}
                </p>

                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {t('institution.noApplicationDescription')}
                </p>

                {user.role === 'USER' && (
                  <Link
                    href="/signup/institution"
                    className="mt-5 inline-block rounded-xl bg-violet-600 px-5 py-3 font-bold text-white hover:bg-violet-700"
                  >
                    {t('institution.apply')}
                  </Link>
                )}
              </div>
            )}

            {application && (
              <div className="mt-6">
                <div
                  className={`rounded-2xl p-5 ${
                    application.status === 'APPROVED'
                      ? 'bg-emerald-50'
                      : application.status === 'REJECTED'
                        ? 'bg-red-50'
                        : 'bg-amber-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-600">
                        {t('institution.applicationName')}
                      </p>

                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {application.institutionName}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-4 py-2 text-sm font-bold ${
                        application.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : application.status === 'REJECTED'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {t(`institution.statuses.${application.status}`)}
                    </span>
                  </div>

                  {/* 관리자 검토 중 */}
                  {application.status === 'PENDING' && (
                    <p className="mt-4 text-sm leading-6 text-amber-800">
                      {t('institution.pending')}
                    </p>
                  )}

                  {/* 기관 신청 승인 */}
                  {application.status === 'APPROVED' && (
                    <p className="mt-4 text-sm leading-6 text-emerald-700">
                      {t('institution.approved')}
                    </p>
                  )}

                  {/* 기관 신청 거절 */}
                  {application.status === 'REJECTED' && (
                    <div className="mt-4">
                      <p className="text-sm leading-6 text-red-700">
                        {t('institution.rejected')}
                      </p>

                      {application.rejectionReason && (
                        <div className="mt-3 rounded-xl bg-white/70 p-4">
                          <p className="text-xs font-bold text-red-700">
                            {t('institution.rejectionReason')}
                          </p>

                          <p className="mt-1 text-sm text-slate-700">
                            {application.rejectionReason}
                          </p>
                        </div>
                      )}

                      {user.role === 'USER' && (
                        <div className="mt-4 rounded-xl border border-red-200 bg-white/80 p-4">
                          <p className="text-sm font-bold text-slate-800">
                            {t('institution.reapplyTitle')}
                          </p>

                          <p className="mt-1 text-sm leading-6 text-slate-600">
                            {t('institution.reapplyDescription')}
                          </p>

                          <Link
                            href="/signup/institution"
                            className="mt-4 inline-block rounded-xl bg-violet-600 px-5 py-3 font-bold text-white transition hover:bg-violet-700"
                          >
                            {t('institution.reapply')}
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-bold text-slate-500">
                      {t('institution.representative')}
                    </p>

                    <p className="mt-1 font-medium text-slate-900">
                      {application.representativeName}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-bold text-slate-500">
                      {t('institution.contactEmail')}
                    </p>

                    <p className="mt-1 break-all font-medium text-slate-900">
                      {application.contactEmail}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 계정 관리 및 회원탈퇴 */}
        <section className="mt-6 rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold text-red-500">
            {t('withdraw.management')}
          </p>

          <h2 className="mt-1 text-xl font-bold text-slate-900">
            {t('withdraw.title')}
          </h2>

          {user.role === 'ADMIN' ? (
            <div className="mt-5 rounded-2xl bg-slate-50 p-5">
              <p className="font-bold text-slate-800">
                {t('withdraw.adminBlocked')}
              </p>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                {t('withdraw.adminBlockedDescription')}
              </p>
            </div>
          ) : (
            <>
              <div className="mt-5 rounded-2xl bg-red-50 p-5">
                <p className="font-bold text-red-800">
                  {t('withdraw.warning')}
                </p>

                <p className="mt-2 text-sm leading-6 text-red-700">
                  {t('withdraw.warningDescription')}
                </p>

                <p className="mt-2 text-sm leading-6 text-red-700">
                  {t('withdraw.emailNotice')}
                </p>
              </div>

              {!withdrawOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setWithdrawOpen(true)

                    setWithdrawError(null)
                  }}
                  className="mt-5 rounded-xl border border-red-300 bg-white px-5 py-3 font-bold text-red-600 transition hover:bg-red-50"
                >
                  {t('withdraw.title')}
                </button>
              )}

              {withdrawOpen && (
                <form
                  onSubmit={withdrawAccount}
                  className="mt-5 rounded-2xl border border-red-200 p-5"
                >
                  <label
                    htmlFor="withdrawPassword"
                    className="block text-sm font-bold text-slate-700"
                  >
                    {t('password.current')}
                  </label>

                  <p className="mt-1 text-sm text-slate-500">
                    {t('withdraw.passwordNotice')}
                  </p>

                  <input
                    id="withdrawPassword"
                    type="password"
                    autoComplete="current-password"
                    value={withdrawPassword}
                    onChange={(event) =>
                      setWithdrawPassword(event.target.value)
                    }
                    disabled={withdrawLoading}
                    placeholder={t('password.current')}
                    className="mt-4 w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-red-500 focus:ring-2 focus:ring-red-100 disabled:bg-slate-100"
                  />

                  {withdrawErrorMessage && (
                    <div role="alert" className={ERROR_CLASS}>
                      {withdrawErrorMessage}
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={withdrawLoading}
                      className="rounded-xl bg-red-600 px-5 py-3 font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {withdrawLoading
                        ? t('withdraw.processing')
                        : t('withdraw.confirm')}
                    </button>

                    <button
                      type="button"
                      disabled={withdrawLoading}
                      onClick={() => {
                        setWithdrawOpen(false)

                        setWithdrawPassword('')

                        setWithdrawError(null)
                      }}
                      className={CANCEL_BUTTON_CLASS}
                    >
                      {commonT('cancel')}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  )
}
