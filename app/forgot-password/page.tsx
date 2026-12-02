'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { API_BASE_URL } from '../lib/api'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../lib/api-error'

type ApiResponse = {
  statusCode?: number
  code?: string
  message?: string | string[]
  error?: string
  resetToken?: string
}

type Step = 'EMAIL' | 'CODE' | 'PASSWORD'

type ErrorMessage =
  | 'emailRequired'
  | 'sendCodeFailed'
  | 'resendCodeFailed'
  | 'invalidCode'
  | 'verifyCodeFailed'
  | 'missingResetToken'
  | 'passwordTooShort'
  | 'passwordTooLong'
  | 'passwordMismatch'
  | 'verificationRequired'
  | 'resetFailed'
  | 'serverConnection'

type SuccessMessage = 'codeSent' | 'codeResent' | 'emailVerified' | ''

/*
 * 오류 메시지 대신 번역 키와
 * Backend 오류 응답을 저장한다.
 *
 * 언어 변경 시 현재 오류 메시지도
 * 선택한 언어에 맞게 다시 번역한다.
 */
type PasswordResetErrorState = {
  fallbackKey: ErrorMessage

  apiData?: unknown
}

export default function ForgotPasswordPage() {
  const router = useRouter()

  const t = useTranslations('ForgotPassword')

  const apiErrorT = useTranslations('ApiErrors')

  const [step, setStep] = useState<Step>('EMAIL')

  const [email, setEmail] = useState('')

  const [code, setCode] = useState('')

  const [resetToken, setResetToken] = useState('')

  const [newPassword, setNewPassword] = useState('')

  const [newPasswordConfirm, setNewPasswordConfirm] = useState('')

  const [loading, setLoading] = useState(false)

  const [error, setError] = useState<PasswordResetErrorState | null>(null)

  const [message, setMessage] = useState<SuccessMessage>('')

  /*
   * Backend 오류 코드가 존재하면
   * ApiErrors의 번역 메시지를 사용한다.
   *
   * 오류 코드가 없거나 등록되지 않은 경우
   * ForgotPassword의 기존 번역 메시지를 사용한다.
   */
  const errorMessage = error
    ? translateApiError(
        error.apiData,
        apiErrorT,
        t(`errors.${error.fallbackKey}`),
      )
    : ''

  /*
   * 성공 및 오류 메시지 초기화
   */
  function resetMessages() {
    setError(null)

    setMessage('')
  }

  /*
   * 프론트엔드 자체 검증 오류 설정
   */
  function setLocalError(fallbackKey: ErrorMessage) {
    setError({
      fallbackKey,
    })
  }

  /*
   * Backend 오류 응답 처리
   *
   * 예상된 API 실패에는 console.warn을 사용한다.
   *
   * 사용자 화면에서는 서버 원문 대신
   * 선택한 언어에 맞는 번역 메시지를 표시한다.
   */
  function setApiError(
    context: string,
    response: Response,
    data: unknown,
    fallbackKey: ErrorMessage,
  ) {
    console.warn(context, {
      statusCode: response.status,

      code: getApiErrorCode(data),

      message: getApiErrorMessage(data),
    })

    setError({
      fallbackKey,

      apiData: data,
    })
  }

  /*
   * 비밀번호 재설정 관련 입력값 초기화
   *
   * 이메일 변경 또는 인증번호 재발송 시
   * 이전 인증 정보가 남지 않도록 한다.
   */
  function resetVerificationState() {
    setCode('')

    setResetToken('')

    setNewPassword('')

    setNewPasswordConfirm('')
  }

  /*
   * 1단계:
   * 비밀번호 재설정 인증번호 발송
   */
  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) {
      return
    }

    resetMessages()

    const normalizedEmail = email.trim().toLowerCase()

    if (!normalizedEmail) {
      setLocalError('emailRequired')

      return
    }

    setLoading(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/password-reset/send-code`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',
          },

          body: JSON.stringify({
            email: normalizedEmail,
          }),
        },
      )

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      if (!response.ok) {
        /*
         * 인증번호 발송 단계에서는
         * 가입 여부를 노출하지 않도록
         * 기존 일반 오류 메시지를 유지한다.
         */
        console.warn('Password reset code request failed:', {
          statusCode: response.status,

          code: getApiErrorCode(data),
        })

        setLocalError('sendCodeFailed')

        return
      }

      setEmail(normalizedEmail)

      resetVerificationState()

      /*
       * 가입된 계정의 존재 여부를 노출하지 않도록
       * 모든 성공 응답에 동일한 안내 문구를 사용한다.
       */
      setMessage('codeSent')

      setStep('CODE')
    } catch (err) {
      console.error('Password reset code request error:', err)

      setLocalError('serverConnection')
    } finally {
      setLoading(false)
    }
  }

  /*
   * 인증번호 재발송
   */
  async function resendCode() {
    if (loading) {
      return
    }

    resetMessages()

    setLoading(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/password-reset/send-code`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',
          },

          body: JSON.stringify({
            email,
          }),
        },
      )

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      if (!response.ok) {
        /*
         * 최초 인증번호 요청과 동일하게
         * 계정 관련 상세 오류는 노출하지 않는다.
         */
        console.warn('Password reset code resend failed:', {
          statusCode: response.status,

          code: getApiErrorCode(data),
        })

        setLocalError('resendCodeFailed')

        return
      }

      /*
       * 새 인증번호 발송 후
       * 이전 인증번호 및 토큰 초기화
       */
      resetVerificationState()

      setMessage('codeResent')
    } catch (err) {
      console.error('Password reset code resend error:', err)

      setLocalError('serverConnection')
    } finally {
      setLoading(false)
    }
  }

  /*
   * 2단계:
   * 인증번호 확인
   */
  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) {
      return
    }

    resetMessages()

    /*
     * 기존 6자리 숫자 인증번호 검증 유지
     */
    if (!/^\d{6}$/.test(code)) {
      setLocalError('invalidCode')

      return
    }

    setLoading(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/password-reset/verify-code`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',
          },

          body: JSON.stringify({
            email,

            code,
          }),
        },
      )

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      if (!response.ok) {
        /*
         * 인증번호 불일치, 만료,
         * 입력 횟수 초과 등 Backend 오류 코드 연결
         */
        setApiError(
          'Password reset verification failed:',
          response,
          data,
          'verifyCodeFailed',
        )

        return
      }

      /*
       * 비밀번호 재설정 토큰이 정상적으로
       * 반환되었는지 확인한다.
       */
      if (typeof data?.resetToken !== 'string' || !data.resetToken) {
        setLocalError('missingResetToken')

        return
      }

      setResetToken(data.resetToken)

      setCode('')

      setMessage('emailVerified')

      setStep('PASSWORD')
    } catch (err) {
      console.error('Password reset verification request error:', err)

      setLocalError('serverConnection')
    } finally {
      setLoading(false)
    }
  }

  /*
   * 3단계:
   * 새 비밀번호 설정
   */
  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) {
      return
    }

    resetMessages()

    /*
     * 기존 비밀번호 최소 길이 검증
     */
    if (newPassword.length < 8) {
      setLocalError('passwordTooShort')

      return
    }

    /*
     * 기존 비밀번호 최대 길이 검증
     */
    if (newPassword.length > 64) {
      setLocalError('passwordTooLong')

      return
    }

    /*
     * 새 비밀번호 확인 검증
     */
    if (newPassword !== newPasswordConfirm) {
      setLocalError('passwordMismatch')

      return
    }

    /*
     * 비밀번호 재설정 인증 토큰 확인
     */
    if (!resetToken) {
      setLocalError('verificationRequired')

      return
    }

    setLoading(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/password-reset/reset`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',
          },

          body: JSON.stringify({
            email,

            resetToken,

            newPassword,
          }),
        },
      )

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      if (!response.ok) {
        /*
         * 기존 비밀번호와 동일한 경우,
         * 재설정 인증 정보 만료,
         * 유효하지 않은 인증 토큰 등의 오류를 번역한다.
         */
        setApiError('Password reset failed:', response, data, 'resetFailed')

        return
      }

      /*
       * 비밀번호 재설정 완료 후
       * 더 이상 필요하지 않은 민감한 정보를 초기화한다.
       */
      resetVerificationState()

      window.alert(t('messages.resetComplete'))

      router.replace('/login')
    } catch (err) {
      console.error('Password reset request error:', err)

      setLocalError('serverConnection')
    } finally {
      setLoading(false)
    }
  }

  /*
   * 인증 정보가 만료되었거나 유효하지 않은 경우
   * 이메일 인증부터 다시 시작할 수 있도록 한다.
   */
  const currentErrorCode = getApiErrorCode(error?.apiData)

  const requiresReverification =
    currentErrorCode === 'AUTH_PASSWORD_RESET_REQUIRED' ||
    currentErrorCode === 'AUTH_PASSWORD_RESET_INCOMPLETE' ||
    currentErrorCode === 'AUTH_PASSWORD_RESET_EXPIRED' ||
    currentErrorCode === 'AUTH_PASSWORD_RESET_INVALID' ||
    error?.fallbackKey === 'verificationRequired'

  function restartVerification() {
    if (loading) {
      return
    }

    resetVerificationState()

    resetMessages()

    setStep('EMAIL')
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-md">
        <Link
          href="/login"
          className="mb-6 inline-block text-sm font-semibold text-sky-600 hover:text-sky-700"
        >
          ← {t('backLogin')}
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-bold tracking-widest text-sky-600">
            TRIP QUEST KOREA
          </p>

          <h1 className="mt-3 text-3xl font-bold text-slate-900">
            {t('title')}
          </h1>

          <p className="mt-2 text-sm leading-6 text-slate-600">
            {t('description')}
          </p>

          {/* 비밀번호 재설정 진행 단계 */}
          <div className="mt-6 flex items-center gap-2">
            <div
              className={`h-2 flex-1 rounded-full ${
                step === 'EMAIL' || step === 'CODE' || step === 'PASSWORD'
                  ? 'bg-sky-500'
                  : 'bg-slate-200'
              }`}
            />

            <div
              className={`h-2 flex-1 rounded-full ${
                step === 'CODE' || step === 'PASSWORD'
                  ? 'bg-sky-500'
                  : 'bg-slate-200'
              }`}
            />

            <div
              className={`h-2 flex-1 rounded-full ${
                step === 'PASSWORD' ? 'bg-sky-500' : 'bg-slate-200'
              }`}
            />
          </div>

          {/* 1단계: 이메일 입력 */}
          {step === 'EMAIL' && (
            <form onSubmit={sendCode} className="mt-8 space-y-5">
              <div>
                <label
                  htmlFor="resetEmail"
                  className="mb-2 block text-sm font-bold text-slate-800"
                >
                  {t('fields.email')}
                </label>

                <input
                  id="resetEmail"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  disabled={loading}
                  autoComplete="email"
                  placeholder="example@email.com"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 caret-sky-600 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-100"
                />
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {loading ? t('actions.sendingCode') : t('actions.sendCode')}
              </button>
            </form>
          )}

          {/* 2단계: 인증번호 입력 */}
          {step === 'CODE' && (
            <form onSubmit={verifyCode} className="mt-8 space-y-5">
              <div className="rounded-xl bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-800">
                <span className="font-bold">{email}</span>

                <br />

                {t('messages.codeSent')}
              </div>

              <div>
                <label
                  htmlFor="resetCode"
                  className="mb-2 block text-sm font-bold text-slate-800"
                >
                  {t('fields.code')}
                </label>

                <input
                  id="resetCode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(event) =>
                    setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  required
                  disabled={loading}
                  autoComplete="one-time-code"
                  placeholder={t('fields.codePlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-xl font-bold tracking-[0.35em] text-slate-900 caret-sky-600 outline-none transition placeholder:text-sm placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-100"
                />
              </div>

              {message && (
                <div
                  role="status"
                  className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
                >
                  {t(`messages.${message}`)}
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {loading ? t('actions.verifyingCode') : t('actions.verifyCode')}
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={resendCode}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t('actions.resendCode')}
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={restartVerification}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t('actions.changeEmail')}
                </button>
              </div>
            </form>
          )}

          {/* 3단계: 새 비밀번호 설정 */}
          {step === 'PASSWORD' && (
            <form onSubmit={resetPassword} className="mt-8 space-y-5">
              <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-700">
                {t('messages.emailVerified')}

                <br />

                {t('messages.setNewPassword')}
              </div>

              <div>
                <label
                  htmlFor="newPassword"
                  className="mb-2 block text-sm font-bold text-slate-800"
                >
                  {t('fields.newPassword')}
                </label>

                <input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  disabled={loading || requiresReverification}
                  minLength={8}
                  maxLength={64}
                  autoComplete="new-password"
                  placeholder={t('fields.newPassword')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 caret-sky-600 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-100"
                />

                <p className="mt-2 text-xs text-slate-500">
                  {t('fields.passwordHint')}
                </p>
              </div>

              <div>
                <label
                  htmlFor="newPasswordConfirm"
                  className="mb-2 block text-sm font-bold text-slate-800"
                >
                  {t('fields.newPasswordConfirm')}
                </label>

                <input
                  id="newPasswordConfirm"
                  type="password"
                  value={newPasswordConfirm}
                  onChange={(event) =>
                    setNewPasswordConfirm(event.target.value)
                  }
                  required
                  disabled={loading || requiresReverification}
                  minLength={8}
                  maxLength={64}
                  autoComplete="new-password"
                  placeholder={t('fields.newPasswordConfirmPlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 caret-sky-600 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-100"
                />
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                >
                  {errorMessage}
                </div>
              )}

              {requiresReverification ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={restartVerification}
                  className="w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {t('actions.sendCode')}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {loading
                    ? t('actions.resettingPassword')
                    : t('actions.resetPassword')}
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </main>
  )
}
