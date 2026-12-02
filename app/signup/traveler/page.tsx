'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { API_BASE_URL } from '../../lib/api'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../../lib/api-error'

type ApiResponse = {
  statusCode?: number

  code?: string

  message?: string | string[]

  error?: string

  verificationToken?: string
}

type SuccessMessage = 'codeSent' | 'emailVerified' | ''

type ErrorMessage =
  | 'sendCodeFailed'
  | 'verifyCodeFailed'
  | 'missingVerificationToken'
  | 'nicknameTooShort'
  | 'passwordTooShort'
  | 'passwordMismatch'
  | 'verificationRequired'
  | 'signupFailed'
  | 'serverConnection'

/*
 * 오류 메시지 대신 번역 키와
 * Backend 오류 응답을 저장한다.
 *
 * 사용자가 언어를 변경하면 현재 오류 메시지도
 * 선택한 언어에 맞게 다시 번역할 수 있다.
 */
type SignupErrorState = {
  fallbackKey: ErrorMessage

  apiData?: unknown
}

export default function SignupPage() {
  const router = useRouter()

  const t = useTranslations('TravelerSignup')

  const apiErrorT = useTranslations('ApiErrors')

  const [step, setStep] = useState<1 | 2 | 3>(1)

  const [email, setEmail] = useState('')

  const [code, setCode] = useState('')

  const [verificationToken, setVerificationToken] = useState('')

  const [nickname, setNickname] = useState('')

  const [password, setPassword] = useState('')

  const [passwordConfirm, setPasswordConfirm] = useState('')

  const [loading, setLoading] = useState(false)

  const [message, setMessage] = useState<SuccessMessage>('')

  const [error, setError] = useState<SignupErrorState | null>(null)

  /*
   * Backend 오류 코드가 존재하면
   * ApiErrors의 번역 메시지를 사용한다.
   *
   * 오류 코드가 없거나 아직 등록되지 않았다면
   * TravelerSignup의 기존 오류 메시지를 사용한다.
   */
  const errorMessage = error
    ? translateApiError(
        error.apiData,
        apiErrorT,
        t(`errors.${error.fallbackKey}`),
      )
    : ''

  /*
   * 성공 및 오류 안내 메시지 초기화
   */
  function resetMessages() {
    setMessage('')

    setError(null)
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
   * 사용자 화면에는 현재 언어에 맞는
   * 번역된 오류 메시지를 표시한다.
   *
   * 예상된 API 실패는 console.warn을 사용하여
   * Next.js 개발 환경에서 불필요한 오류 표시를 줄인다.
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
   * 1단계: 이메일 인증번호 발송
   */
  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    /*
     * 인증번호 발송 요청 중에는
     * 중복 요청을 방지한다.
     */
    if (loading) {
      return
    }

    resetMessages()

    setLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/email/send-code`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          email,
        }),
      })

      /*
       * JSON이 아닌 응답 또는 비어 있는 응답에서도
       * 오류 처리 과정이 중단되지 않도록 한다.
       */
      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      if (!response.ok) {
        setApiError(
          'Email verification code request failed:',
          response,
          data,
          'sendCodeFailed',
        )

        return
      }

      /*
       * 기존 인증 정보가 남아 있지 않도록
       * 새로운 인증번호 발송 성공 시 초기화한다.
       */
      setCode('')

      setVerificationToken('')

      setMessage('codeSent')

      setStep(2)
    } catch (err) {
      console.error('Email verification code request error:', err)

      setLocalError('serverConnection')
    } finally {
      setLoading(false)
    }
  }

  /*
   * 2단계: 이메일 인증번호 확인
   */
  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) {
      return
    }

    resetMessages()

    setLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/email/verify-code`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          email,
          code,
        }),
      })

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      /*
       * 인증번호 불일치, 만료, 입력 횟수 초과 등
       * Backend 오류 코드를 현재 언어로 표시한다.
       */
      if (!response.ok) {
        setApiError(
          'Email verification failed:',
          response,
          data,
          'verifyCodeFailed',
        )

        return
      }

      /*
       * 이메일 인증이 성공했더라도
       * 회원가입용 인증 토큰이 없으면
       * 다음 단계로 이동하지 않는다.
       */
      if (
        typeof data?.verificationToken !== 'string' ||
        !data.verificationToken
      ) {
        setLocalError('missingVerificationToken')

        return
      }

      setVerificationToken(data.verificationToken)

      setMessage('emailVerified')

      setStep(3)
    } catch (err) {
      console.error('Email verification request error:', err)

      setLocalError('serverConnection')
    } finally {
      setLoading(false)
    }
  }

  /*
   * 3단계: 여행자 계정 생성
   */
  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) {
      return
    }

    resetMessages()

    /*
     * 기존 닉네임 검증
     */
    if (nickname.trim().length < 2) {
      setLocalError('nicknameTooShort')

      return
    }

    /*
     * 기존 비밀번호 최소 길이 검증
     */
    if (password.length < 8) {
      setLocalError('passwordTooShort')

      return
    }

    /*
     * 비밀번호 확인 검증
     */
    if (password !== passwordConfirm) {
      setLocalError('passwordMismatch')

      return
    }

    /*
     * 이메일 인증 토큰 확인
     */
    if (!verificationToken) {
      setLocalError('verificationRequired')

      return
    }

    setLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          email,

          verificationToken,

          password,

          nickname: nickname.trim(),
        }),
      })

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      /*
       * 중복 이메일, 이메일 인증 만료,
       * 유효하지 않은 인증 토큰 등
       * Backend에서 반환한 구체적인 오류를 번역한다.
       */
      if (!response.ok) {
        setApiError(
          'Traveler registration failed:',
          response,
          data,
          'signupFailed',
        )

        return
      }

      /*
       * 기존과 동일하게 회원가입 완료 메시지를 표시하고
       * 로그인 페이지로 이동한다.
       */
      alert(t('messages.signupComplete'))

      router.push('/login')
    } catch (err) {
      console.error('Traveler registration request error:', err)

      setLocalError('serverConnection')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-lg">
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

          {/* 회원가입 단계 표시 */}
          <div className="mt-7 flex gap-2">
            {[1, 2, 3].map((number) => (
              <div
                key={number}
                className={`h-2 flex-1 rounded-full ${
                  step >= number ? 'bg-sky-600' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>

          <p className="mt-3 text-sm font-semibold text-slate-500">
            {step === 1 && t('steps.email')}

            {step === 2 && t('steps.verification')}

            {step === 3 && t('steps.account')}
          </p>

          {/* 1단계: 이메일 입력 */}
          {step === 1 && (
            <form onSubmit={sendCode} className="mt-7 space-y-5">
              <div>
                <label
                  htmlFor="signup-email"
                  className="mb-2 block text-sm font-bold text-slate-800"
                >
                  {t('fields.email')}
                </label>

                <input
                  id="signup-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  disabled={loading}
                  autoComplete="email"
                  placeholder="example@email.com"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {loading ? t('actions.sendingCode') : t('actions.sendCode')}
              </button>
            </form>
          )}

          {/* 2단계: 이메일 인증번호 확인 */}
          {step === 2 && (
            <form onSubmit={verifyCode} className="mt-7 space-y-5">
              <div className="rounded-xl bg-sky-50 px-4 py-3">
                <p className="text-xs font-semibold text-slate-500">
                  {t('fields.verificationEmail')}
                </p>

                <p className="mt-1 break-all font-semibold text-slate-800">
                  {email}
                </p>
              </div>

              <div>
                <label
                  htmlFor="verification-code"
                  className="mb-2 block text-sm font-bold text-slate-800"
                >
                  {t('fields.code')}
                </label>

                <input
                  id="verification-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(event) =>
                    setCode(event.target.value.replace(/\D/g, ''))
                  }
                  required
                  disabled={loading}
                  placeholder={t('fields.codePlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-xl font-bold tracking-[0.3em] text-slate-900 outline-none transition placeholder:text-base placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {loading ? t('actions.verifyingCode') : t('actions.verifyCode')}
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  resetMessages()

                  setCode('')

                  setVerificationToken('')

                  setStep(1)
                }}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t('actions.changeEmail')}
              </button>
            </form>
          )}

          {/* 3단계: 계정 정보 입력 */}
          {step === 3 && (
            <form onSubmit={register} className="mt-7 space-y-5">
              <div className="rounded-xl bg-emerald-50 px-4 py-3">
                <p className="text-sm font-semibold text-emerald-700">
                  ✓ {t('messages.emailVerifiedBadge')}
                </p>

                <p className="mt-1 break-all text-sm text-slate-600">{email}</p>
              </div>

              <div>
                <label
                  htmlFor="nickname"
                  className="mb-2 block text-sm font-bold text-slate-800"
                >
                  {t('fields.nickname')}
                </label>

                <input
                  id="nickname"
                  type="text"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  required
                  disabled={loading}
                  minLength={2}
                  maxLength={30}
                  placeholder={t('fields.nicknamePlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-2 block text-sm font-bold text-slate-800"
                >
                  {t('fields.password')}
                </label>

                <input
                  id="signup-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  disabled={loading}
                  minLength={8}
                  maxLength={64}
                  autoComplete="new-password"
                  placeholder={t('fields.passwordPlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <div>
                <label
                  htmlFor="password-confirm"
                  className="mb-2 block text-sm font-bold text-slate-800"
                >
                  {t('fields.passwordConfirm')}
                </label>

                <input
                  id="password-confirm"
                  type="password"
                  value={passwordConfirm}
                  onChange={(event) => setPasswordConfirm(event.target.value)}
                  required
                  disabled={loading}
                  minLength={8}
                  maxLength={64}
                  autoComplete="new-password"
                  placeholder={t('fields.passwordConfirmPlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {loading ? t('actions.registering') : t('actions.register')}
              </button>
            </form>
          )}

          {/* 성공 안내 메시지 */}
          {message && (
            <div
              role="status"
              className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700"
            >
              {t(`messages.${message}`)}
            </div>
          )}

          {/* 오류 안내 메시지 */}
          {errorMessage && (
            <div
              role="alert"
              className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
            >
              {errorMessage}
            </div>
          )}

          {/* 기존 회원 로그인 */}
          <div className="mt-8 border-t border-slate-200 pt-6 text-center">
            <p className="text-sm text-slate-600">
              {t('alreadyHaveAccount')}{' '}
              <Link
                href="/login"
                className="font-bold text-sky-600 hover:text-sky-700"
              >
                {t('login')}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
