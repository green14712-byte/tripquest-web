import { getLocale, getTranslations } from 'next-intl/server'

import HomeChallengeList, {
  type Challenge,
} from './components/home-challenge-list'

import { API_BASE_URL } from './lib/api'

type ChallengesResponse = {
  challenges: Challenge[]
}

/*
 * 현재 선택 언어에 맞는 챌린지 조회
 *
 * 기존 Backend 번역 정책 유지:
 *
 * 1. 기관 직접 번역(MANUAL)
 * 2. 최신 자동 번역(AUTO)
 * 3. 한국어 원본
 */
async function getChallenges(locale: string): Promise<Challenge[]> {
  try {
    const response = await fetch(
      `${API_BASE_URL}/challenges?locale=${encodeURIComponent(locale)}`,
      {
        cache: 'no-store',
      },
    )

    if (!response.ok) {
      return []
    }

    const data = (await response.json()) as ChallengesResponse

    return Array.isArray(data.challenges)
      ? data.challenges.map((challenge) => ({
          ...challenge,

          hasCoverImage: Boolean(challenge.hasCoverImage),

          coverImageUrl: challenge.coverImageUrl ?? null,

          coverPositionX:
            typeof challenge.coverPositionX === 'number'
              ? challenge.coverPositionX
              : 50,

          coverPositionY:
            typeof challenge.coverPositionY === 'number'
              ? challenge.coverPositionY
              : 50,

          averageRating:
            typeof challenge.averageRating === 'number'
              ? challenge.averageRating
              : 0,

          reviewCount:
            typeof challenge.reviewCount === 'number'
              ? challenge.reviewCount
              : 0,
        }))
      : []
  } catch {
    return []
  }
}

export default async function Home() {
  const locale = await getLocale()

  const [challenges, t] = await Promise.all([
    getChallenges(locale),
    getTranslations('Home'),
  ])

  return (
    <main className="min-h-screen bg-slate-50">
      {/* 상단 소개 배너 */}
      <section className="relative isolate overflow-hidden border-b border-sky-100 bg-linear-to-r from-sky-50 via-sky-100 to-sky-200">
        {/* 배경 장식 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-40 h-96 w-96 rounded-full bg-white/30"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 right-36 h-80 w-80 rounded-full bg-sky-300/20"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 h-64 w-64 rounded-full bg-white/30"
        />

        <div className="relative mx-auto flex min-h-44 max-w-360 items-center px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
          <div className="max-w-3xl">
            <p className="mb-2 text-xs font-bold tracking-[0.18em] text-sky-700">
              TRIP QUEST KOREA
            </p>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              {t('hero.title')}
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
              {t('hero.description')}
            </p>
          </div>
        </div>
      </section>

      {/* 추천 및 전체 챌린지 */}
      <HomeChallengeList challenges={challenges} locale={locale} />
    </main>
  )
}
