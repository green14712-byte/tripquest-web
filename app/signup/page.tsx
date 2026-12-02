'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useTranslations } from 'next-intl'

import { supabase } from '../lib/supabase'

export default function SignupTypePage() {
  const t = useTranslations('Signup')

  const [googleLoading, setGoogleLoading] = useState(false)

  const [googleError, setGoogleError] = useState<
    'googleSignupFailed' | 'googleSignupError' | ''
  >('')

  /*
   * Google 간편가입 / 로그인
   *
   * 신규 Google 계정
   * → USER 계정 생성 후 로그인
   *
   * 기존 Google 계정
   * → 기존 계정으로 로그인
   *
   * 같은 이메일의 일반 계정이 이미 존재하면
   * → 자동 연결하지 않고 My 페이지에서 직접 연결하도록 안내
   */
  async function handleGoogleLogin() {
    setGoogleError('')
    setGoogleLoading(true)

    try {
      const redirectTo = `${window.location.origin}/auth/callback`

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',

        options: {
          redirectTo,

          queryParams: {
            prompt: 'select_account',
          },
        },
      })

      if (error) {
        console.error('Google signup error:', error.message)

        setGoogleError('googleSignupFailed')
      }
    } catch (error) {
      console.error('Google signup error:', error)

      setGoogleError('googleSignupError')
    } finally {
      setGoogleLoading(false)
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-3xl">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
          <p className="text-sm font-bold tracking-widest text-sky-600">
            TRIP QUEST KOREA
          </p>

          <h1 className="mt-3 text-3xl font-bold text-slate-900 sm:text-4xl">
            {t('title')}
          </h1>

          <p className="mt-3 text-slate-600">{t('description')}</p>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {/* 일반 여행자 회원가입 */}
            <Link
              href="/signup/traveler"
              className="group rounded-2xl border-2 border-slate-200 p-6 transition hover:border-sky-500 hover:bg-sky-50"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-100 text-2xl">
                🧳
              </div>

              <h2 className="mt-5 text-xl font-bold text-slate-900 group-hover:text-sky-700">
                {t('traveler.title')}
              </h2>

              <p className="mt-3 text-sm leading-6 text-slate-600">
                {t('traveler.description')}
              </p>

              <div className="mt-6 font-bold text-sky-600">
                {t('traveler.action')} →
              </div>
            </Link>

            {/* 기관 회원가입 */}
            <Link
              href="/signup/institution"
              className="group rounded-2xl border-2 border-slate-200 p-6 transition hover:border-violet-500 hover:bg-violet-50"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100 text-2xl">
                🏢
              </div>

              <h2 className="mt-5 text-xl font-bold text-slate-900 group-hover:text-violet-700">
                {t('institution.title')}
              </h2>

              <p className="mt-3 text-sm leading-6 text-slate-600">
                {t('institution.description')}
              </p>

              <div className="mt-6 font-bold text-violet-600">
                {t('institution.action')} →
              </div>
            </Link>
          </div>

          {/* 기관 가입 및 승인 안내 */}
          <div className="mt-8 rounded-2xl bg-amber-50 p-5">
            <p className="font-bold text-amber-900">{t('notice.title')}</p>

            <p className="mt-2 text-sm leading-6 text-amber-800">
              {t('notice.description')}
            </p>
          </div>

          {/* Google 간편가입 */}
          <div className="mt-8">
            <div className="relative mb-6 flex items-center">
              <div className="grow border-t border-slate-200" />

              <span className="mx-4 shrink-0 text-xs font-medium text-slate-400">
                {t('google.or')}
              </span>

              <div className="grow border-t border-slate-200" />
            </div>

            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              disabled={googleLoading}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 font-bold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full text-sm font-black text-slate-700">
                G
              </span>

              {googleLoading ? t('google.connecting') : t('google.continue')}
            </button>

            <p className="mt-3 text-center text-xs leading-5 text-slate-500">
              {t('google.accountNotice')}
            </p>

            <p className="mt-1 text-center text-xs leading-5 text-slate-500">
              {t('google.institutionNotice')}
            </p>

            {googleError && (
              <div
                role="alert"
                className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
              >
                {t(`errors.${googleError}`)}
              </div>
            )}
          </div>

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
