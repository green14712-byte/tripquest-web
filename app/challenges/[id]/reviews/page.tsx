'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'

import ChallengeReviews from '../../../components/challenge-reviews'

import { API_BASE_URL } from '../../../lib/api'

type UserRole = 'USER' | 'INSTITUTION' | 'ADMIN'

type ChallengeDetail = {
  id: number
  title: string
  description: string | null
  region: string | null

  coverImageUrl: string | null
  coverPositionX: number
  coverPositionY: number
}

type ChallengeDetailResponse = {
  challenge: ChallengeDetail
}

type AuthMeResponse = {
  user: {
    id: number
    role: UserRole
  }
}

export default function ChallengeReviewsPage() {
  /*
   * 후기 페이지 전용 번역
   */
  const t = useTranslations('ChallengeReviewsPage')

  /*
   * 기존 Challenge 상세 페이지 번역 재사용
   */
  const detailT = useTranslations('ChallengeDetail')

  /*
   * 기존 여행자 후기 컴포넌트 번역 재사용
   */
  const reviewsT = useTranslations('ChallengeReviews')

  /*
   * 현재 사이트에서 선택한 언어
   *
   * ko: 한국어
   * en: 영어
   * ja: 일본어
   * zh-CN: 중국어
   */
  const locale = useLocale()

  const params = useParams()

  const challengeIdParam = Array.isArray(params.id) ? params.id[0] : params.id

  const challengeId = Number(challengeIdParam)

  const validChallengeId = Number.isSafeInteger(challengeId) && challengeId > 0

  const [challenge, setChallenge] = useState<ChallengeDetail | null>(null)

  const [userRole, setUserRole] = useState<UserRole | null>(null)

  const [loading, setLoading] = useState(true)

  /*
   * 현재 조회된 Challenge 콘텐츠의 언어
   */
  const [loadedLocale, setLoadedLocale] = useState<string | null>(null)

  /*
   * Challenge 기본 정보 조회 완료 여부
   */
  const [challengeLoading, setChallengeLoading] = useState(true)

  /*
   * 로그인 사용자 역할 조회
   *
   * 언어가 변경되더라도 로그인 정보를
   * 불필요하게 다시 조회하지 않는다.
   *
   * 후기 컴포넌트의 작성 중인 입력값과
   * 정렬 상태를 유지하기 위해
   * Challenge 콘텐츠 조회와 분리한다.
   */
  useEffect(() => {
    const controller = new AbortController()

    const { signal } = controller

    if (!validChallengeId) {
      setLoading(false)

      return
    }

    setLoading(true)

    setUserRole(null)

    async function loadCurrentUser() {
      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken) {
        return
      }

      try {
        const response = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',

          signal,
        })

        if (signal.aborted) {
          return
        }

        if (response.status === 401) {
          sessionStorage.removeItem('accessToken')

          sessionStorage.removeItem('user')

          return
        }

        if (!response.ok) {
          return
        }

        const data = (await response.json()) as AuthMeResponse

        if (signal.aborted) {
          return
        }

        if (
          data.user?.role === 'USER' ||
          data.user?.role === 'INSTITUTION' ||
          data.user?.role === 'ADMIN'
        ) {
          setUserRole(data.user.role)
        }
      } catch {
        /*
         * 사용자 정보 조회에 실패하더라도
         * 공개 후기 열람은 유지한다.
         */
      }
    }

    async function loadAuth() {
      try {
        await loadCurrentUser()
      } finally {
        if (!signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadAuth()

    return () => {
      controller.abort()
    }
  }, [challengeId, validChallengeId])

  /*
   * 현재 선택한 언어의 Challenge 기본 정보 조회
   *
   * 번역 대상:
   * - Challenge 제목
   * - Challenge 설명
   * - 지역
   *
   * 번역 우선순위:
   * 1. 기관 직접 번역
   * 2. 최신 자동 번역
   * 3. 한국어 원본
   *
   * 실제 번역 적용은 Backend에서 처리한다.
   */
  useEffect(() => {
    const controller = new AbortController()

    const { signal } = controller

    if (!validChallengeId) {
      setChallenge(null)

      setChallengeLoading(false)

      return
    }

    setChallengeLoading(true)

    async function loadChallenge() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/challenges/${challengeId}?locale=${encodeURIComponent(locale)}`,
          {
            cache: 'no-store',

            signal,
          },
        )

        if (signal.aborted) {
          return
        }

        if (!response.ok) {
          setChallenge(null)

          return
        }

        const data = (await response.json()) as ChallengeDetailResponse

        if (signal.aborted) {
          return
        }

        if (!data?.challenge || data.challenge.id !== challengeId) {
          setChallenge(null)

          return
        }

        setChallenge({
          ...data.challenge,

          coverImageUrl: data.challenge.coverImageUrl ?? null,

          coverPositionX:
            typeof data.challenge.coverPositionX === 'number'
              ? data.challenge.coverPositionX
              : 50,

          coverPositionY:
            typeof data.challenge.coverPositionY === 'number'
              ? data.challenge.coverPositionY
              : 50,
        })
      } catch {
        /*
         * 언어 변경으로 취소된 요청은
         * 오류로 처리하지 않는다.
         */
        if (signal.aborted) {
          return
        }

        /*
         * Challenge 소개 조회에 실패해도
         * 후기 API 조회는 가능하도록 유지한다.
         */
        setChallenge(null)
      } finally {
        if (!signal.aborted) {
          setLoadedLocale(locale)

          setChallengeLoading(false)
        }
      }
    }

    void loadChallenge()

    /*
     * 언어 변경 또는 페이지 이동 시
     * 이전 조회 요청을 취소한다.
     */
    return () => {
      controller.abort()
    }
  }, [challengeId, validChallengeId, locale])

  /*
   * 현재 언어 및 Challenge ID에 맞는 정보만 표시한다.
   *
   * 언어 전환 중 이전 언어의 제목이
   * 화면에 남아 있지 않도록 한다.
   */
  const displayedChallenge =
    !challengeLoading &&
    loadedLocale === locale &&
    challenge?.id === challengeId
      ? challenge
      : null

  /*
   * 잘못된 Challenge ID 처리
   */
  if (!validChallengeId) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-4xl">🧭</p>

          <h1 className="mt-4 text-xl font-black text-slate-900">
            {detailT('unavailableTitle')}
          </h1>

          <Link
            href="/"
            className="mt-6 inline-flex rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-sky-700"
          >
            {t('backList')}
          </Link>
        </div>
      </main>
    )
  }

  /*
   * 로그인 정보 초기 로딩
   *
   * 언어만 변경하는 경우에는
   * 전체 후기 페이지를 다시 로딩하지 않는다.
   */
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div role="status" className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-sky-100 border-t-sky-600" />

          <p className="mt-4 text-sm font-semibold text-slate-500">
            {t('loading')}
          </p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      {/* 상단 네비게이션 */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link
            href={
              challenge?.id === challengeId ? `/challenges/${challengeId}` : '/'
            }
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 transition hover:text-sky-600"
          >
            <span aria-hidden="true">←</span>

            <span>
              {challenge?.id === challengeId
                ? t('challengeDetail')
                : detailT('list')}
            </span>
          </Link>

          <Link
            href="/"
            className="text-sm font-semibold text-slate-400 transition hover:text-sky-600"
          >
            {t('backHome')}
          </Link>
        </div>
      </section>

      {/* 후기 페이지 대표사진 영역 */}
      <section className="relative overflow-hidden bg-sky-700 text-white">
        {challenge?.id === challengeId && challenge.coverImageUrl ? (
          <>
            <img
              src={challenge.coverImageUrl}
              alt={detailT('coverAlt', {
                name: displayedChallenge?.title ?? t('defaultChallenge'),
              })}
              className="absolute inset-0 h-full w-full object-cover"
              style={{
                objectPosition: `${challenge.coverPositionX}% ${challenge.coverPositionY}%`,
              }}
            />

            <div className="absolute inset-0 bg-black/65" />

            <div className="absolute inset-0 bg-linear-to-t from-black/65 to-transparent" />
          </>
        ) : (
          <>
            <div className="absolute inset-0 bg-linear-to-br from-sky-600 via-sky-700 to-indigo-800" />

            <div className="absolute -right-24 -top-32 h-80 w-80 rounded-full bg-white/10" />

            <div className="absolute -bottom-40 -left-20 h-80 w-80 rounded-full bg-white/10" />
          </>
        )}

        <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
          {/* 서비스 공식 명칭 */}
          <p className="text-xs font-black tracking-[0.2em] text-sky-100">
            TRIP QUEST KOREA
          </p>

          {/* 현재 선택한 언어의 지역 정보 */}
          {displayedChallenge?.region && (
            <div className="mt-4">
              <span className="inline-flex wrap-break-word rounded-full border border-white/20 bg-black/20 px-3 py-1.5 text-xs font-bold backdrop-blur">
                📍 {displayedChallenge.region}
              </span>
            </div>
          )}

          {/* 현재 선택한 언어의 Challenge 제목 */}
          {challengeLoading || loadedLocale !== locale ? (
            <div role="status" className="mt-4">
              <div
                aria-hidden="true"
                className="h-10 w-full max-w-sm animate-pulse rounded-lg bg-white/20"
              />

              <span className="sr-only">{t('loading')}</span>
            </div>
          ) : (
            <h1 className="mt-4 wrap-break-word text-3xl font-black tracking-tight sm:text-4xl">
              {displayedChallenge?.title ?? t('defaultChallenge')}
            </h1>
          )}

          {/* 여행자 후기 제목 */}
          <h2 className="mt-3 text-lg font-bold text-white/90">
            {reviewsT('title')}
          </h2>

          {/* 후기 페이지 소개 */}
          <p className="mt-3 max-w-2xl text-sm leading-7 text-white/75 sm:text-base">
            {t('description')}
          </p>
        </div>
      </section>

      {/*
       * 기존 여행자 후기 컴포넌트
       *
       * 작성자의 닉네임과 후기 내용은
       * 작성자가 입력한 원본을 유지한다.
       *
       * locale을 key에 포함하지 않으므로
       * 언어 변경만으로 후기 컴포넌트를
       * 새롭게 생성하지 않는다.
       */}
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <ChallengeReviews
          key={`${challengeId}-${userRole ?? 'guest'}`}
          challengeId={challengeId}
          userRole={userRole}
        />

        {/* Challenge 상세 페이지 돌아가기 */}
        <div className="mt-8 text-center">
          <Link
            href={
              challenge?.id === challengeId ? `/challenges/${challengeId}` : '/'
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-bold text-slate-600 shadow-sm transition hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700"
          >
            <span aria-hidden="true">←</span>

            {challenge?.id === challengeId ? t('backDetail') : t('backList')}
          </Link>
        </div>
      </div>
    </main>
  )
}
