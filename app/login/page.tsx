'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { API_BASE_URL } from '../lib/api'
import { supabase } from '../lib/supabase'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../lib/api-error'

type LoginResponse = {
  accessToken?: string

  user?: {
    id: number
    email: string
    nickname: string | null
    role: string
    status: string
    institutionId: number | null
  }

  statusCode?: number

  code?: string

  message?: string | string[]

  error?: string
}

/*
 * 로그인 페이지 자체에서 사용하는 오류 번역 키
 */
type LoginErrorKey =
  | 'errors.loginFailed'
  | 'errors.invalidResponse'
  | 'errors.serverConnection'
  | 'errors.googleLoginFailed'
  | 'errors.googleLoginError'

/*
 * 오류 메시지 대신 오류 정보를 저장한다.
 *
 * 언어를 변경하더라도 현재 표시 중인 오류 메시지를
 * 새로운 언어로 다시 번역할 수 있다.
 */
type LoginErrorState = {
  fallbackKey: LoginErrorKey

  apiData?: unknown
}

export default function LoginPage() {
  const router = useRouter()

  const t = useTranslations('Login')

  const apiErrorT = useTranslations('ApiErrors')

  const [email, setEmail] = useState('')

  const [password, setPassword] = useState('')

  const [loading, setLoading] = useState(false)

  const [googleLoading, setGoogleLoading] = useState(false)

  const [error, setError] = useState<LoginErrorState | null>(null)

  /*
   * 현재 오류 상태를 선택된 언어에 맞게 번역한다.
   *
   * Backend 오류 코드가 있는 경우:
   * ApiErrors의 해당 오류 메시지 사용
   *
   * 오류 코드가 없거나 등록되지 않은 경우:
   * Login의 기본 오류 메시지 사용
   */
  const errorMessage = error
    ? translateApiError(error.apiData, apiErrorT, t(error.fallbackKey))
    : ''

  /*
   * 이메일 및 비밀번호 로그인
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    /*
     * 일반 로그인 또는 Google 로그인 처리 중에는
     * 중복 요청을 방지한다.
     */
    if (loading || googleLoading) {
      return
    }

    setError(null)

    setLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          email,
          password,
        }),
      })

      /*
       * Backend가 JSON이 아닌 응답을 반환하는 경우에도
       * 오류 처리 과정이 중단되지 않도록 한다.
       */
      const data = (await response
        .json()
        .catch(() => null)) as LoginResponse | null

      /*
       * Backend 로그인 실패 응답 처리
       */
      if (!response.ok) {
        /*
         * 오류 원인은 개발자 콘솔에서 확인할 수 있도록 한다.
         *
         * 사용자 화면에서는 서버의 한국어 원문 대신
         * 현재 언어에 맞는 오류 메시지를 표시한다.
         */
        console.error('Login API error:', {
          statusCode: response.status,

          code: getApiErrorCode(data),

          message: getApiErrorMessage(data),
        })

        setError({
          fallbackKey: 'errors.loginFailed',

          apiData: data,
        })

        return
      }

      /*
       * Backend 로그인 응답 확인
       *
       * accessToken과 사용자 정보가 모두 존재해야
       * 로그인을 완료한다.
       */
      if (!data?.accessToken || !data.user) {
        setError({
          fallbackKey: 'errors.invalidResponse',
        })

        return
      }

      /*
       * 현재는 프론트 연동 확인을 위한 임시 단계입니다.
       * 최종 보안 버전에서는 accessToken을
       * HttpOnly Cookie 방식으로 변경할 예정입니다.
       */
      sessionStorage.setItem('accessToken', data.accessToken)

      sessionStorage.setItem('user', JSON.stringify(data.user))

      router.push('/')
    } catch (err) {
      console.error('Login request failed:', err)

      setError({
        fallbackKey: 'errors.serverConnection',
      })
    } finally {
      setLoading(false)
    }
  }

  /*
   * Google 간편 로그인
   */
  async function handleGoogleLogin() {
    if (loading || googleLoading) {
      return
    }

    setError(null)

    setGoogleLoading(true)

    try {
      const redirectTo = `${window.location.origin}/auth/callback`

      const { error: googleError } = await supabase.auth.signInWithOAuth({
        provider: 'google',

        options: {
          redirectTo,
        },
      })

      if (googleError) {
        /*
         * Supabase에서 반환하는 오류 메시지는
         * 서비스의 공통 오류 코드와 별개이므로
         * 기존 Login 번역 항목을 사용한다.
         */
        console.error('Google login start failed:', googleError.message)

        setError({
          fallbackKey: 'errors.googleLoginFailed',
        })
      }
    } catch (err) {
      console.error('Google login processing error:', err)

      setError({
        fallbackKey: 'errors.googleLoginError',
      })
    } finally {
      setGoogleLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-6 inline-block text-sm font-semibold text-sky-600 hover:text-sky-700"
        >
          ← {t('backHome')}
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

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-bold text-slate-800"
              >
                {t('email')}
              </label>

              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoComplete="email"
                placeholder="example@email.com"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 caret-sky-600 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-bold text-slate-800"
              >
                {t('password')}
              </label>

              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                autoComplete="current-password"
                placeholder={t('passwordPlaceholder')}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 caret-sky-600 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
              />

              <div className="mt-2 text-right">
                <Link
                  href="/forgot-password"
                  className="text-sm font-semibold text-sky-600 hover:text-sky-700"
                >
                  {t('forgotPassword')}
                </Link>
              </div>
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
              disabled={loading || googleLoading}
              className="w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {loading ? t('loggingIn') : t('login')}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />

            <span className="text-xs font-semibold text-slate-400">
              {t('or')}
            </span>

            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading || googleLoading}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 bg-white text-sm font-black text-slate-700">
              G
            </span>

            {googleLoading ? t('googleLoggingIn') : t('continueWithGoogle')}
          </button>
        </div>
      </div>
    </main>
  )
}
