'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { API_BASE_URL } from '../../lib/api'
import { supabase } from '../../lib/supabase'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../../lib/api-error'

type GoogleLoginResponse = {
  statusCode?: number
  code?: string
  message?: string | string[]
  error?: string

  accessToken?: string

  user?: {
    id: number
    email: string
    nickname: string | null
    role: string
    status: string
    institutionId: number | null
  }
}

type GoogleLinkResponse = {
  statusCode?: number
  code?: string
  message?: string | string[]
  error?: string

  user?: {
    id: number
    email: string
    nickname: string | null
    role: string
    status: string
    institutionId: number | null
  }
}

/*
 * Google 인증 진행 상태에 사용하는 번역 키
 */
type MessageKey =
  | 'messages.checking'
  | 'messages.linking'
  | 'messages.linked'
  | 'messages.loggingIn'
  | 'messages.loginSuccess'

/*
 * Google 인증 오류에 사용하는 기본 번역 키
 */
type ErrorKey =
  | 'errors.sessionCheckFailed'
  | 'errors.sessionMissing'
  | 'errors.loginRequired'
  | 'errors.linkFailed'
  | 'errors.loginFailed'
  | 'errors.invalidResponse'
  | 'errors.callbackError'

/*
 * 오류 메시지 대신 번역 키와
 * Backend 오류 응답을 저장한다.
 *
 * 사용자가 언어를 변경하면
 * 현재 오류 메시지도 다시 번역할 수 있다.
 */
type GoogleAuthErrorState = {
  fallbackKey: ErrorKey

  apiData?: unknown
}

/*
 * 예상된 Backend API 실패 기록
 *
 * 사용자 화면에는 현재 언어에 맞는
 * 번역된 오류 메시지를 표시한다.
 *
 * 개발자 콘솔에서는 실제 HTTP 상태 코드와
 * Backend 오류 코드를 확인할 수 있다.
 */
function logApiError(context: string, response: Response, data: unknown) {
  console.warn(context, {
    statusCode: response.status,

    code: getApiErrorCode(data),

    message: getApiErrorMessage(data),
  })
}

/*
 * Supabase 인증 세션 정리
 *
 * 세션 정리 과정에서 오류가 발생하더라도
 * 기존 Backend 오류 메시지가 사라지지 않도록 한다.
 *
 * Trip Quest Korea의 sessionStorage JWT는
 * 이 함수에서 변경하지 않는다.
 */
async function clearSupabaseSession() {
  try {
    const { error } = await supabase.auth.signOut()

    if (error) {
      console.warn('Supabase sign-out failed:', error.message)
    }
  } catch (err) {
    console.error(
      'Supabase sign-out error:',
      err instanceof Error ? err.message : err,
    )
  }
}

export default function AuthCallbackPage() {
  const router = useRouter()

  const t = useTranslations('AuthCallback')

  const apiErrorT = useTranslations('ApiErrors')

  /*
   * 번역된 문자열 자체가 아니라
   * 번역 키를 상태에 저장한다.
   */
  const [message, setMessage] = useState<MessageKey>('messages.checking')

  const [error, setError] = useState<GoogleAuthErrorState | null>(null)

  const [callbackMode, setCallbackMode] = useState<'login' | 'link'>('login')

  /*
   * Backend 오류 코드가 있는 경우
   * ApiErrors의 공통 번역 메시지를 사용한다.
   *
   * 오류 코드가 없거나 등록되지 않은 경우
   * AuthCallback의 기존 번역 메시지를 사용한다.
   */
  const errorMessage = error
    ? translateApiError(error.apiData, apiErrorT, t(error.fallbackKey))
    : ''

  useEffect(() => {
    async function handleCallback() {
      try {
        /*
         * 현재 callback 주소의 mode 확인
         *
         * /auth/callback
         * → 일반 Google 로그인
         *
         * /auth/callback?mode=link
         * → 기존 계정에 Google 연결
         */
        const params = new URLSearchParams(window.location.search)

        const mode = params.get('mode') === 'link' ? 'link' : 'login'

        setCallbackMode(mode)

        /*
         * Supabase Auth 세션 확인
         */
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession()

        if (sessionError) {
          console.warn('Supabase session check failed:', sessionError.message)

          setError({
            fallbackKey: 'errors.sessionCheckFailed',
          })

          return
        }

        if (!session?.access_token) {
          setError({
            fallbackKey: 'errors.sessionMissing',
          })

          return
        }

        /*
         * 기존 이메일 계정에 Google 계정 연결
         */
        if (mode === 'link') {
          setMessage('messages.linking')

          /*
           * 현재 Trip Quest Korea 로그인 JWT를 확인한다.
           */
          const tripQuestKoreaAccessToken =
            sessionStorage.getItem('accessToken')

          if (!tripQuestKoreaAccessToken) {
            await clearSupabaseSession()

            setError({
              fallbackKey: 'errors.loginRequired',
            })

            return
          }

          /*
           * 기존 계정에 Google 계정 연결 요청
           *
           * Authorization:
           * 현재 Trip Quest Korea 로그인 JWT
           *
           * body.accessToken:
           * Supabase Google 인증 Access Token
           */
          const response = await fetch(`${API_BASE_URL}/auth/google/link`, {
            method: 'POST',

            headers: {
              'Content-Type': 'application/json',

              Authorization: `Bearer ${tripQuestKoreaAccessToken}`,
            },

            body: JSON.stringify({
              accessToken: session.access_token,
            }),
          })

          const data = (await response
            .json()
            .catch(() => null)) as GoogleLinkResponse | null

          /*
           * Google 인증 세션은
           * 계정 연결 요청 후 종료한다.
           *
           * Trip Quest Korea 로그인 JWT는
           * sessionStorage에 그대로 유지된다.
           */
          await clearSupabaseSession()

          /*
           * Google 계정 연결 실패
           *
           * Backend에서 반환한 구체적인 오류 코드를
           * 현재 언어로 표시한다.
           */
          if (!response.ok) {
            logApiError('Google account link failed:', response, data)

            setError({
              fallbackKey: 'errors.linkFailed',

              apiData: data,
            })

            return
          }

          /*
           * 계정 연결 후 갱신된 사용자 정보 저장
           */
          if (data?.user) {
            sessionStorage.setItem('user', JSON.stringify(data.user))
          }

          setMessage('messages.linked')

          /*
           * 기존과 동일하게 성공 메시지를 표시한 뒤
           * My 페이지로 이동한다.
           */
          window.setTimeout(() => {
            router.replace('/my')
          }, 700)

          return
        }

        /*
         * 일반 Google 간편가입 / 로그인
         */
        setMessage('messages.loggingIn')

        const response = await fetch(`${API_BASE_URL}/auth/google`, {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',
          },

          body: JSON.stringify({
            accessToken: session.access_token,
          }),
        })

        const data = (await response
          .json()
          .catch(() => null)) as GoogleLoginResponse | null

        /*
         * Google 로그인 실패
         *
         * 기존 이메일 가입 계정과의 충돌,
         * 정지된 계정, Google 인증 실패 등
         * Backend 오류 코드를 현재 언어로 표시한다.
         */
        if (!response.ok) {
          await clearSupabaseSession()

          logApiError('Google login failed:', response, data)

          setError({
            fallbackKey: 'errors.loginFailed',

            apiData: data,
          })

          return
        }

        /*
         * Backend 로그인 응답 확인
         *
         * 서비스 JWT와 사용자 정보가
         * 모두 존재해야 로그인을 완료한다.
         */
        if (!data?.accessToken || !data.user) {
          await clearSupabaseSession()

          setError({
            fallbackKey: 'errors.invalidResponse',
          })

          return
        }

        /*
         * Trip Quest Korea JWT 저장
         */
        sessionStorage.setItem('accessToken', data.accessToken)

        /*
         * 사용자 정보 저장
         */
        sessionStorage.setItem('user', JSON.stringify(data.user))

        setMessage('messages.loginSuccess')

        /*
         * 로그인 성공 후 홈 화면으로 이동
         */
        router.replace('/')
      } catch (err) {
        console.error(
          'Google callback processing error:',
          err instanceof Error ? err.message : err,
        )

        /*
         * 인증 처리 중 오류가 발생하면
         * Supabase 인증 세션을 정리한다.
         *
         * 세션 정리 과정에서 추가 오류가 발생하더라도
         * 사용자에게 오류 메시지를 표시한다.
         */
        await clearSupabaseSession()

        setError({
          fallbackKey: 'errors.callbackError',
        })
      }
    }

    void handleCallback()
  }, [router])

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-bold tracking-widest text-sky-600">
          TRIP QUEST KOREA
        </p>

        <h1 className="mt-3 text-2xl font-bold text-slate-900">{t('title')}</h1>

        {!error && (
          <p
            role="status"
            aria-live="polite"
            className="mt-4 text-sm leading-6 text-slate-600"
          >
            {t(message)}
          </p>
        )}

        {error && (
          <>
            <div
              role="alert"
              className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium leading-6 text-red-700"
            >
              {errorMessage}
            </div>

            <button
              type="button"
              onClick={() => {
                /*
                 * Google 계정 연결 실패
                 * → My 페이지로 복귀
                 */
                if (callbackMode === 'link') {
                  router.replace('/my')

                  return
                }

                /*
                 * 일반 Google 로그인 실패
                 * → 로그인 페이지로 복귀
                 */
                router.replace('/login')
              }}
              className="mt-5 w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white transition hover:bg-sky-700"
            >
              {t('back')}
            </button>
          </>
        )}
      </div>
    </main>
  )
}
