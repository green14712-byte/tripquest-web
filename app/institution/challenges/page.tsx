'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useTranslations, useFormatter, useLocale } from 'next-intl'

import { API_BASE_URL } from '../../lib/api'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../../lib/api-error'

type ChallengeStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED' | 'ARCHIVED'

type Challenge = {
  id: number
  title: string
  description: string | null
  region: string | null
  status: ChallengeStatus
  startAt: string | null
  endAt: string | null

  hasCoverImage: boolean
  coverImageUrl: string | null

  institutionId: number
  createdAt: string
  updatedAt: string
}

type FilterType = 'ALL' | 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED'

/*
 * 기관 Challenge 목록 오류 번역 키
 */
type ChallengeListError =
  | 'authFailed'
  | 'institutionOnly'
  | 'loadFailed'
  | 'loadError'

/*
 * 기존 오류 번역 키와 Backend 오류 응답을
 * 함께 저장한다.
 */
type ChallengeListErrorState = {
  fallbackKey: ChallengeListError
  apiData?: unknown
}

/*
 * Backend API 오류 기록
 */
function logApiError(context: string, response: Response, data: unknown) {
  console.warn(context, {
    statusCode: response.status,
    code: getApiErrorCode(data),
    message: getApiErrorMessage(data),
  })
}

export default function InstitutionChallengesPage() {
  const t = useTranslations('InstitutionChallenges')

  const detailT = useTranslations('ChallengeDetail')

  const apiErrorT = useTranslations('ApiErrors')

  const format = useFormatter()

  /*
   * 현재 사이트에서 선택한 언어
   *
   * ko: 한국어
   * en: 영어
   * ja: 일본어
   * zh-CN: 중국어
   */
  const locale = useLocale()

  const router = useRouter()

  const [challenges, setChallenges] = useState<Challenge[]>([])

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState<ChallengeListErrorState | null>(null)

  const [searchKeyword, setSearchKeyword] = useState('')

  const [selectedFilter, setSelectedFilter] = useState<FilterType>('ALL')

  /*
   * 현재 조회가 완료된 언어
   *
   * 언어 변경 직후 이전 언어의 Challenge가
   * 표시되지 않도록 관리한다.
   */
  const [loadedLocale, setLoadedLocale] = useState<string | null>(null)

  /*
   * 현재 선택한 언어에 따른 오류 메시지
   *
   * Backend 오류 코드가 존재하고
   * ApiErrors에 등록된 코드라면 해당 번역을 사용한다.
   *
   * 오류 코드가 없거나 등록되지 않은 경우에는
   * 기존 InstitutionChallenges.errors 번역을 사용한다.
   */
  const errorMessage = error
    ? translateApiError(
        error.apiData,
        apiErrorT,
        t(`errors.${error.fallbackKey}`),
      )
    : ''

  /*
   * 기관 계정 확인 및 Challenge 목록 조회
   *
   * 현재 선택한 언어를 Backend에 전달하여
   * 해당 언어의 Challenge 콘텐츠를 조회한다.
   *
   * 언어 변경 시 이전 조회 요청은 취소한다.
   */
  useEffect(() => {
    const controller = new AbortController()

    async function loadChallenges() {
      setLoading(true)

      setError(null)

      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken) {
        router.replace('/login')

        return
      }

      try {
        /*
         * 현재 로그인한 기관 계정 확인
         */
        const meResponse = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',

          signal: controller.signal,
        })

        /*
         * 이미 취소된 요청이라면
         * 응답을 화면에 반영하지 않는다.
         */
        if (controller.signal.aborted) {
          return
        }

        /*
         * 기존 로그인 세션 만료 처리 유지
         */
        if (meResponse.status === 401) {
          sessionStorage.removeItem('accessToken')

          sessionStorage.removeItem('user')

          router.replace('/login')

          return
        }

        /*
         * 계정 확인 응답을 안전하게 읽는다.
         */
        const meData = await meResponse.json().catch(() => null)

        if (controller.signal.aborted) {
          return
        }

        /*
         * 기관 계정 확인 실패
         */
        if (!meResponse.ok) {
          logApiError('Institution authentication failed:', meResponse, meData)

          setError({
            fallbackKey: 'authFailed',
            apiData: meData,
          })

          return
        }

        const currentUser = meData?.user ?? meData

        /*
         * 사용자 정보 응답 검증
         */
        if (!currentUser || typeof currentUser.role !== 'string') {
          setError({
            fallbackKey: 'authFailed',
          })

          return
        }

        /*
         * 기관 계정 접근 권한 확인
         */
        if (currentUser.role !== 'INSTITUTION') {
          setError({
            fallbackKey: 'institutionOnly',
          })

          return
        }

        /*
         * 현재 로그인한 기관에서 만든
         * Challenge 전체 조회
         *
         * 현재 사이트 언어를 전달한다.
         *
         * GET /challenges/institution/me?locale=ko
         * GET /challenges/institution/me?locale=en
         * GET /challenges/institution/me?locale=ja
         * GET /challenges/institution/me?locale=zh-CN
         *
         * 번역 우선순위:
         *
         * 1. 기관 직접 번역(MANUAL)
         * 2. 최신 자동 번역(AUTO)
         * 3. 한국어 원본
         *
         * 실제 번역 선택은 Backend에서 처리한다.
         */
        const response = await fetch(
          `${API_BASE_URL}/challenges/institution/me?locale=${encodeURIComponent(locale)}`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },

            cache: 'no-store',

            signal: controller.signal,
          },
        )

        if (controller.signal.aborted) {
          return
        }

        /*
         * Challenge 조회 중 로그인 세션 만료
         */
        if (response.status === 401) {
          sessionStorage.removeItem('accessToken')

          sessionStorage.removeItem('user')

          router.replace('/login')

          return
        }

        const data = await response.json().catch(() => null)

        if (controller.signal.aborted) {
          return
        }

        /*
         * Challenge 목록 조회 실패
         *
         * Backend 오류 코드와 상세 응답을 보존한다.
         */
        if (!response.ok) {
          logApiError('Institution challenges load failed:', response, data)

          setError({
            fallbackKey: 'loadFailed',
            apiData: data,
          })

          return
        }

        /*
         * Challenge 목록 응답 구조 확인
         */
        if (!data || !Array.isArray(data.challenges)) {
          setError({
            fallbackKey: 'loadFailed',
          })

          return
        }

        /*
         * 현재 선택한 언어의 Challenge 목록 저장
         *
         * 제목, 설명, 지역에는
         * Backend에서 선택한 언어의 번역을 적용한다.
         *
         * 나머지 운영 상태, 사진, 날짜 등의
         * 데이터는 기존 응답을 유지한다.
         */
        setChallenges(data.challenges)
      } catch (err) {
        /*
         * 언어 변경 또는 페이지 이동에 의해
         * 취소된 요청은 오류로 처리하지 않는다.
         */
        if (controller.signal.aborted) {
          return
        }

        console.error('Institution challenges load error:', err)

        setError({
          fallbackKey: 'loadError',
        })
      } finally {
        /*
         * 이전 언어의 요청이 현재 언어의
         * 로딩 상태를 변경하지 않도록 한다.
         */
        if (!controller.signal.aborted) {
          setLoadedLocale(locale)

          setLoading(false)
        }
      }
    }

    void loadChallenges()

    return () => {
      controller.abort()
    }
  }, [router, locale])

  /*
   * 상태별 Challenge 개수
   *
   * ARCHIVED는 종료 탭에 포함한다.
   */
  const counts = useMemo(() => {
    return {
      ALL: challenges.length,

      DRAFT: challenges.filter((challenge) => challenge.status === 'DRAFT')
        .length,

      ACTIVE: challenges.filter((challenge) => challenge.status === 'ACTIVE')
        .length,

      PAUSED: challenges.filter((challenge) => challenge.status === 'PAUSED')
        .length,

      ENDED: challenges.filter(
        (challenge) =>
          challenge.status === 'ENDED' || challenge.status === 'ARCHIVED',
      ).length,
    }
  }, [challenges])

  /*
   * 상태 필터 + 검색어 필터
   *
   * 현재 선택한 언어로 표시되는
   * Challenge 제목, 지역, 설명을 기준으로 검색한다.
   *
   * 언어가 변경되어도 기존 검색어와
   * 선택된 상태 필터는 유지한다.
   */
  const filteredChallenges = useMemo(() => {
    const keyword = searchKeyword.trim().toLowerCase()

    return challenges.filter((challenge) => {
      let matchesStatus = false

      switch (selectedFilter) {
        case 'ALL':
          matchesStatus = true

          break

        case 'DRAFT':
          matchesStatus = challenge.status === 'DRAFT'

          break

        case 'ACTIVE':
          matchesStatus = challenge.status === 'ACTIVE'

          break

        case 'PAUSED':
          matchesStatus = challenge.status === 'PAUSED'

          break

        case 'ENDED':
          matchesStatus =
            challenge.status === 'ENDED' || challenge.status === 'ARCHIVED'

          break
      }

      if (!matchesStatus) {
        return false
      }

      if (!keyword) {
        return true
      }

      const title = challenge.title.toLowerCase()

      const region = challenge.region?.toLowerCase() ?? ''

      const description = challenge.description?.toLowerCase() ?? ''

      return (
        title.includes(keyword) ||
        region.includes(keyword) ||
        description.includes(keyword)
      )
    })
  }, [challenges, searchKeyword, selectedFilter])

  /*
   * Challenge 상태 다국어 표시
   *
   * 실제 DB의 상태 enum은 변경하지 않는다.
   */
  function getStatusLabel(status: ChallengeStatus) {
    switch (status) {
      case 'DRAFT':
        return t('statuses.DRAFT')

      case 'ACTIVE':
        return t('statuses.ACTIVE')

      case 'PAUSED':
        return t('statuses.PAUSED')

      case 'ENDED':
        return t('statuses.ENDED')

      case 'ARCHIVED':
        return t('statuses.ARCHIVED')

      default:
        return status
    }
  }

  /*
   * Challenge 상태별 기존 색상 유지
   */
  function getStatusStyle(status: ChallengeStatus) {
    switch (status) {
      case 'DRAFT':
        return 'bg-slate-100 text-slate-700'

      case 'ACTIVE':
        return 'bg-emerald-100 text-emerald-700'

      case 'PAUSED':
        return 'bg-amber-100 text-amber-700'

      case 'ENDED':
        return 'bg-red-100 text-red-700'

      case 'ARCHIVED':
        return 'bg-slate-200 text-slate-600'

      default:
        return 'bg-slate-100 text-slate-700'
    }
  }

  /*
   * 현재 선택한 언어에 따라 날짜 표시
   *
   * 실제 Challenge 운영 기간은 변경하지 않는다.
   */
  function formatDate(value: string | null) {
    if (!value) {
      return t('list.dateNotSet')
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
      return t('list.dateNotSet')
    }

    return format.dateTime(date, {
      year: 'numeric',

      month: 'numeric',

      day: 'numeric',
    })
  }

  /*
   * 상태별 필터 탭
   */
  const filters: {
    key: FilterType
    label: string
    count: number
  }[] = [
    {
      key: 'ALL',

      label: t('search.all'),

      count: counts.ALL,
    },
    {
      key: 'DRAFT',

      label: getStatusLabel('DRAFT'),

      count: counts.DRAFT,
    },
    {
      key: 'ACTIVE',

      label: getStatusLabel('ACTIVE'),

      count: counts.ACTIVE,
    },
    {
      key: 'PAUSED',

      label: getStatusLabel('PAUSED'),

      count: counts.PAUSED,
    },
    {
      key: 'ENDED',

      label: getStatusLabel('ENDED'),

      count: counts.ENDED,
    },
  ]

  /*
   * Challenge 목록 로딩
   *
   * 새로운 언어의 목록이 조회되기 전까지
   * 이전 언어의 목록은 표시하지 않는다.
   */
  if (loading || loadedLocale !== locale) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <p role="status" className="font-semibold text-slate-500">
          {t('loading')}
        </p>
      </main>
    )
  }

  return (
    <main className="flex flex-1 justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-5xl">
        {/* 상단 */}
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <Link
              href="/institution"
              className="text-sm font-bold text-slate-500 transition hover:text-slate-800"
            >
              <span aria-hidden="true">← </span>

              {t('backInstitution')}
            </Link>

            <p className="mt-6 text-sm font-bold tracking-widest text-sky-600">
              {t('eyebrow')}
            </p>

            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              {t('title')}
            </h1>

            <p className="mt-2 text-slate-600">{t('description')}</p>
          </div>

          {/* 새 Challenge 만들기 */}
          <Link
            href="/institution/challenges/new"
            className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-sky-700"
          >
            <span aria-hidden="true">+ </span>

            {t('create')}
          </Link>
        </div>

        {/* 오류 */}
        {errorMessage && (
          <div
            role="alert"
            className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {!error && (
          <>
            {/* 검색 */}
            <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="relative flex-1">
                  <span
                    aria-hidden="true"
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    🔍
                  </span>

                  <input
                    type="text"
                    value={searchKeyword}
                    onChange={(event) => setSearchKeyword(event.target.value)}
                    placeholder={t('search.placeholder')}
                    aria-label={t('search.placeholder')}
                    className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-4 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                  />
                </div>

                {/* 검색 초기화 */}
                {searchKeyword && (
                  <button
                    type="button"
                    onClick={() => setSearchKeyword('')}
                    className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
                  >
                    {t('search.reset')}
                  </button>
                )}
              </div>
            </section>

            {/* 상태 탭 */}
            <div className="mt-6 overflow-x-auto">
              <div className="flex min-w-max gap-2">
                {filters.map((filter) => {
                  const selected = selectedFilter === filter.key

                  return (
                    <button
                      key={filter.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedFilter(filter.key)}
                      className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
                        selected
                          ? 'border-sky-600 bg-sky-600 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700'
                      }`}
                    >
                      <span>{filter.label}</span>

                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          selected
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {format.number(filter.count)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 목록 헤더 */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {t('list.title')}
                </h2>

                {(searchKeyword || selectedFilter !== 'ALL') && (
                  <p className="mt-1 text-sm text-slate-500">
                    {t('search.filteredDescription')}
                  </p>
                )}
              </div>

              {/* 검색 결과 및 전체 Challenge 개수 */}
              <p className="text-sm font-semibold text-slate-500">
                {t('search.results', {
                  visible: filteredChallenges.length,

                  total: challenges.length,
                })}
              </p>
            </div>

            {/* Challenge가 없는 경우 */}
            {challenges.length === 0 ? (
              <section className="mt-5 rounded-3xl border border-dashed border-slate-300 bg-white px-8 py-16 text-center">
                <div className="text-5xl">🧭</div>

                <h2 className="mt-5 text-xl font-bold text-slate-900">
                  {t('empty.title')}
                </h2>

                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {t('empty.description')}
                </p>

                <Link
                  href="/institution/challenges/new"
                  className="mt-7 inline-block rounded-xl bg-sky-600 px-6 py-3 font-bold text-white transition hover:bg-sky-700"
                >
                  <span aria-hidden="true">+ </span>

                  {t('empty.createFirst')}
                </Link>
              </section>
            ) : filteredChallenges.length === 0 ? (
              /*
               * Challenge는 존재하지만
               * 검색 및 상태 조건에 맞는 결과가 없는 경우
               */
              <section className="mt-5 rounded-3xl border border-dashed border-slate-300 bg-white px-8 py-14 text-center">
                <div className="text-5xl">🔎</div>

                <h2 className="mt-5 text-xl font-bold text-slate-900">
                  {t('noResults.title')}
                </h2>

                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {t('noResults.description')}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setSearchKeyword('')

                    setSelectedFilter('ALL')
                  }}
                  className="mt-6 rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  {t('noResults.showAll')}
                </button>
              </section>
            ) : (
              /* Challenge 목록 */
              <div className="mt-5 space-y-5">
                {filteredChallenges.map((challenge) => (
                  <Link
                    key={challenge.id}
                    href={`/institution/challenges/${challenge.id}`}
                    className="group block overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:border-sky-300 hover:shadow-md"
                  >
                    <div className="grid md:grid-cols-[240px_1fr]">
                      {/* 대표사진 */}
                      <div className="relative min-h-48 overflow-hidden bg-slate-100 md:min-h-full">
                        {challenge.coverImageUrl ? (
                          <img
                            src={challenge.coverImageUrl}
                            alt={detailT('coverAlt', {
                              name: challenge.title,
                            })}
                            className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-linear-to-br from-sky-50 to-slate-100 px-5 text-center">
                            <span className="text-4xl">🏞️</span>

                            <p className="mt-3 text-xs font-bold text-slate-400">
                              {t('list.noCover')}
                            </p>
                          </div>
                        )}

                        {/* Challenge 상태 */}
                        <div className="absolute left-4 top-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold shadow-sm ${getStatusStyle(
                              challenge.status,
                            )}`}
                          >
                            {getStatusLabel(challenge.status)}
                          </span>
                        </div>
                      </div>

                      {/* Challenge 정보 */}
                      <div className="p-6">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            {/*
                             * 현재 선택한 언어의
                             * Challenge 제목
                             */}
                            <h3 className="wrap-break-word text-xl font-bold text-slate-900 transition group-hover:text-sky-700">
                              {challenge.title}
                            </h3>

                            {/*
                             * 현재 선택한 언어의
                             * Challenge 지역
                             */}
                            {challenge.region && (
                              <p className="mt-2 wrap-break-word text-sm font-semibold text-slate-500">
                                📍 {challenge.region}
                              </p>
                            )}

                            {/*
                             * 현재 선택한 언어의
                             * Challenge 설명
                             */}
                            {challenge.description ? (
                              <p className="mt-3 line-clamp-2 wrap-break-word text-sm leading-6 text-slate-600">
                                {challenge.description}
                              </p>
                            ) : (
                              <p className="mt-3 text-sm text-slate-400">
                                {t('list.noDescription')}
                              </p>
                            )}
                          </div>

                          {/* Challenge 관리 페이지 이동 */}
                          <span className="shrink-0 font-bold text-sky-600">
                            {t('list.manage')}

                            <span aria-hidden="true"> →</span>
                          </span>
                        </div>

                        {/* Challenge 운영 기간 */}
                        <div className="mt-5 grid gap-3 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2">
                          <div>
                            <p className="font-semibold text-slate-400">
                              {t('list.startDate')}
                            </p>

                            <p className="mt-1 font-semibold text-slate-700">
                              {formatDate(challenge.startAt)}
                            </p>
                          </div>

                          <div>
                            <p className="font-semibold text-slate-400">
                              {t('list.endDate')}
                            </p>

                            <p className="mt-1 font-semibold text-slate-700">
                              {formatDate(challenge.endAt)}
                            </p>
                          </div>
                        </div>

                        {/* 대표사진 등록 여부 */}
                        <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-slate-400">
                          <span>
                            <span aria-hidden="true">📷 </span>

                            {challenge.hasCoverImage
                              ? t('list.coverRegistered')
                              : t('list.coverNotRegistered')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  )
}
