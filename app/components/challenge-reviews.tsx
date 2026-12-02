'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { useTranslations, useFormatter } from 'next-intl'

import { API_BASE_URL } from '../lib/api'

type ReviewSort = 'latest' | 'highest' | 'lowest'

type UserRole = 'USER' | 'INSTITUTION' | 'ADMIN'

type Review = {
  id: number
  challengeId: number
  rating: number
  comment: string | null
  createdAt: string
  updatedAt: string
}

type PublicReview = Review & {
  isEdited: boolean

  author: {
    nickname: string
  }

  isVerifiedTraveler: boolean
}

type ReviewDistribution = {
  1: number
  2: number
  3: number
  4: number
  5: number
}

type ReviewsResponse = {
  challengeId: number

  averageRating: number
  reviewCount: number

  ratingDistribution: ReviewDistribution

  sort: ReviewSort

  reviews: PublicReview[]
}

type MyReviewResponse = {
  challengeId: number

  hasCompletedChallenge: boolean
  completedAt: string | null

  hasReview: boolean

  canWriteReview: boolean
  canEditReview: boolean
  canDeleteReview: boolean

  review: Review | null
}

type ChallengeReviewsProps = {
  challengeId: number

  userRole?: UserRole | null

  refreshKey?: string | number | boolean
}

/*
 * 후기 관련 오류 번역 키
 */
type ReviewError =
  | 'loadFailed'
  | 'loadError'
  | 'sessionExpired'
  | 'eligibilityFailed'
  | 'myReviewError'
  | 'ratingRequired'
  | 'commentTooLong'
  | 'loginRequired'
  | 'cannotEdit'
  | 'completionRequired'
  | 'createFailed'
  | 'updateFailed'
  | 'saveError'
  | 'deleteFailed'
  | 'deleteError'
  | ''

/*
 * 후기 등록 / 수정 / 삭제 성공 메시지
 */
type ReviewMessage = 'created' | 'updated' | 'deleted' | ''

type RatingScore = 0 | 1 | 2 | 3 | 4 | 5

const EMPTY_DISTRIBUTION: ReviewDistribution = {
  1: 0,
  2: 0,
  3: 0,
  4: 0,
  5: 0,
}

/*
 * 후기 평가 문구에 사용할 점수 정규화
 */
function normalizeRatingScore(value: number): RatingScore {
  if (!Number.isFinite(value)) {
    return 0
  }

  return Math.max(0, Math.min(5, Math.floor(value))) as RatingScore
}

/*
 * 별점 표시 컴포넌트
 *
 * 평균 별점은 소수점 단위로 채워서 표시한다.
 */
function RatingStars({
  rating,
  className = '',
}: {
  rating: number
  className?: string
}) {
  const t = useTranslations('ChallengeReviews')

  const normalizedRating = Number.isFinite(rating)
    ? Math.max(0, Math.min(5, rating))
    : 0

  return (
    <div
      className={`inline-flex items-center gap-0.5 ${className}`}
      role="img"
      aria-label={t('stars.accessibleLabel', {
        rating: normalizedRating,
      })}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const fillPercent =
          Math.max(0, Math.min(1, normalizedRating - (star - 1))) * 100

        return (
          <span
            key={star}
            className="relative inline-block leading-none"
            aria-hidden="true"
          >
            <span className="text-slate-200">★</span>

            <span
              className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap text-amber-400"
              style={{
                width: `${fillPercent}%`,
              }}
            >
              ★
            </span>
          </span>
        )
      })}
    </div>
  )
}

/*
 * 별점 선택 컴포넌트
 */
function RatingPicker({
  value,
  onChange,
  disabled,
}: {
  value: number
  onChange: (value: number) => void
  disabled?: boolean
}) {
  const t = useTranslations('ChallengeReviews')

  const [hoverRating, setHoverRating] = useState(0)

  const displayRating = normalizeRatingScore(hoverRating || value)

  return (
    <div>
      <div
        className="flex items-center justify-center gap-1 sm:gap-3"
        role="group"
        aria-label={t('stars.select')}
        onMouseLeave={() => setHoverRating(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            disabled={disabled}
            aria-label={t('stars.selectScore', {
              score: star,
            })}
            aria-pressed={value === star}
            onMouseEnter={() => setHoverRating(star)}
            onFocus={() => setHoverRating(star)}
            onBlur={() => setHoverRating(0)}
            onClick={() => onChange(star)}
            className={[
              'rounded-xl px-1 text-4xl leading-none',
              'transition duration-200 sm:text-5xl',
              'hover:scale-110',
              'focus-visible:outline-2',
              'focus-visible:outline-sky-400',
              'disabled:cursor-not-allowed',
              'disabled:opacity-50',
              star <= displayRating ? 'text-amber-400' : 'text-slate-300',
            ].join(' ')}
          >
            ★
          </button>
        ))}
      </div>

      <p className="mt-4 text-center text-sm font-bold text-sky-700">
        {t(`ratingLabels.${displayRating}`)}
      </p>
    </div>
  )
}

export default function ChallengeReviews({
  challengeId,
  userRole = null,
  refreshKey = 0,
}: ChallengeReviewsProps) {
  const t = useTranslations('ChallengeReviews')

  const format = useFormatter()

  /*
   * 전체 후기 상태
   */
  const [reviewsData, setReviewsData] = useState<ReviewsResponse | null>(null)

  const [sort, setSort] = useState<ReviewSort>('latest')

  const [loading, setLoading] = useState(true)

  const [loadError, setLoadError] = useState<ReviewError>('')

  /*
   * 로그인 사용자의 후기 상태
   */
  const [myReviewData, setMyReviewData] = useState<MyReviewResponse | null>(
    null,
  )

  const [myLoading, setMyLoading] = useState(false)

  const [myError, setMyError] = useState<ReviewError>('')

  /*
   * 후기 작성 및 수정 상태
   */
  const [editing, setEditing] = useState(false)

  const [rating, setRating] = useState(0)

  const [comment, setComment] = useState('')

  const [saving, setSaving] = useState(false)

  const [deleting, setDeleting] = useState(false)

  const [actionError, setActionError] = useState<ReviewError>('')

  const [actionMessage, setActionMessage] = useState<ReviewMessage>('')

  /*
   * 후기 목록 초기 표시 개수
   */
  const [visibleCount, setVisibleCount] = useState(5)

  const reviewsUrl = `${API_BASE_URL}/challenges/${challengeId}/reviews`

  const myReviewUrl = `${reviewsUrl}/me`

  /*
   * 후기 작성일을 현재 언어에 맞게 표시한다.
   */
  function formatReviewDate(value: string) {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
      return ''
    }

    return format.dateTime(date, {
      year: 'numeric',

      month: 'long',

      day: 'numeric',
    })
  }

  /*
   * 별점은 기존과 동일하게
   * 소수점 첫째 자리까지 표시한다.
   */
  function formatRating(value: number) {
    return format.number(value, {
      minimumFractionDigits: 1,

      maximumFractionDigits: 1,
    })
  }

  /*
   * 전체 후기 및 평균 별점 조회
   */
  const loadReviews = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      setLoadError('')

      try {
        const response = await fetch(`${reviewsUrl}?sort=${sort}`, {
          cache: 'no-store',

          signal,
        })

        const data = await response.json().catch(() => null)

        if (signal?.aborted) {
          return
        }

        if (!response.ok) {
          console.error('Reviews load failed:', data?.message)

          setLoadError('loadFailed')

          return
        }

        setReviewsData(data as ReviewsResponse)
      } catch (error) {
        if (signal?.aborted) {
          return
        }

        console.error('Reviews load error:', error)

        setLoadError('loadError')
      } finally {
        if (!signal?.aborted) {
          setLoading(false)
        }
      }
    },
    [reviewsUrl, sort],
  )

  /*
   * 본인 후기 및 작성 자격 조회
   */
  const loadMyReview = useCallback(
    async (signal?: AbortSignal) => {
      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken || userRole !== 'USER') {
        setMyReviewData(null)

        setMyError('')

        setMyLoading(false)

        return
      }

      setMyLoading(true)

      setMyError('')

      try {
        const response = await fetch(myReviewUrl, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',

          signal,
        })

        const data = await response.json().catch(() => null)

        if (signal?.aborted) {
          return
        }

        if (!response.ok) {
          setMyReviewData(null)

          if (response.status === 401) {
            setMyError('sessionExpired')

            return
          }

          console.error('Review eligibility check failed:', data?.message)

          setMyError('eligibilityFailed')

          return
        }

        const result = data as MyReviewResponse

        setMyReviewData(result)
      } catch (error) {
        if (signal?.aborted) {
          return
        }

        console.error('My review load error:', error)

        setMyReviewData(null)

        setMyError('myReviewError')
      } finally {
        if (!signal?.aborted) {
          setMyLoading(false)
        }
      }
    },
    [myReviewUrl, userRole],
  )

  /*
   * Challenge 또는 정렬 방식 변경 시 조회
   */
  useEffect(() => {
    const controller = new AbortController()

    void loadReviews(controller.signal)

    return () => {
      controller.abort()
    }
  }, [loadReviews])

  /*
   * 로그인 사용자 및 Challenge 완료 상태
   * 변경 시 후기 작성 자격 다시 확인
   */
  useEffect(() => {
    const controller = new AbortController()

    void loadMyReview(controller.signal)

    return () => {
      controller.abort()
    }
  }, [loadMyReview, refreshKey])

  /*
   * 정렬 또는 Challenge 변경 시
   * 후기 표시 개수 초기화
   */
  useEffect(() => {
    setVisibleCount(5)
  }, [challengeId, sort])

  /*
   * Challenge 또는 사용자 역할 변경 시
   * 작성 화면 초기화
   */
  useEffect(() => {
    setMyReviewData(null)

    setEditing(false)

    setRating(0)

    setComment('')

    setActionError('')

    setActionMessage('')
  }, [challengeId, userRole])

  /*
   * 후기 수정 시작
   */
  function handleStartEdit() {
    const review = myReviewData?.review

    if (!review || !myReviewData?.canEditReview) {
      return
    }

    setRating(review.rating)

    setComment(review.comment ?? '')

    setEditing(true)

    setActionError('')

    setActionMessage('')
  }

  /*
   * 후기 작성 또는 수정 취소
   */
  function handleCancelEdit() {
    setEditing(false)

    setRating(0)

    setComment('')

    setActionError('')
  }

  /*
   * 후기 등록 및 수정
   */
  async function handleSaveReview() {
    if (saving || deleting) {
      return
    }

    setActionError('')

    setActionMessage('')

    /*
     * 별점은 반드시 1~5점 사이의 정수여야 한다.
     */
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setActionError('ratingRequired')

      return
    }

    /*
     * 후기 댓글은 최대 500자
     */
    if (Array.from(comment).length > 500) {
      setActionError('commentTooLong')

      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      setActionError('loginRequired')

      return
    }

    /*
     * 기존 후기 작성 및 수정 권한 검사
     */
    if (editing) {
      if (!myReviewData?.canEditReview) {
        setActionError('cannotEdit')

        return
      }
    } else if (!myReviewData?.canWriteReview) {
      setActionError('completionRequired')

      return
    }

    setSaving(true)

    try {
      /*
       * 신규 작성:
       * POST /challenges/:id/reviews
       *
       * 기존 후기 수정:
       * PATCH /challenges/:id/reviews/me
       */
      const response = await fetch(editing ? myReviewUrl : reviewsUrl, {
        method: editing ? 'PATCH' : 'POST',

        headers: {
          'Content-Type': 'application/json',

          Authorization: `Bearer ${accessToken}`,
        },

        body: JSON.stringify({
          rating,

          comment: comment.trim() || null,
        }),
      })

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        if (response.status === 401) {
          setActionError('sessionExpired')

          return
        }

        console.error('Review save failed:', data?.message)

        setActionError(editing ? 'updateFailed' : 'createFailed')

        return
      }

      /*
       * 번역된 문자열 대신 번역 키를 저장한다.
       */
      setActionMessage(editing ? 'updated' : 'created')

      setEditing(false)

      setRating(0)

      setComment('')

      /*
       * 저장 직후 평균 별점, 후기 개수,
       * 내 후기 내용을 다시 조회한다.
       */
      await Promise.all([loadReviews(), loadMyReview()])
    } catch (error) {
      console.error('Review save error:', error)

      setActionError('saveError')
    } finally {
      setSaving(false)
    }
  }

  /*
   * 본인 후기 삭제
   *
   * Challenge 완료 기록과 획득 배지는 유지한다.
   */
  async function handleDeleteReview() {
    if (saving || deleting || !myReviewData?.canDeleteReview) {
      return
    }

    const confirmed = window.confirm(t('myReview.confirmDelete'))

    if (!confirmed) {
      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      setActionError('loginRequired')

      return
    }

    setDeleting(true)

    setActionError('')

    setActionMessage('')

    try {
      const response = await fetch(myReviewUrl, {
        method: 'DELETE',

        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      })

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        if (response.status === 401) {
          setActionError('sessionExpired')

          return
        }

        console.error('Review delete failed:', data?.message)

        setActionError('deleteFailed')

        return
      }

      setActionMessage('deleted')

      setEditing(false)

      setRating(0)

      setComment('')

      /*
       * 삭제 직후 전체 후기 및
       * 내 후기 작성 자격을 다시 조회한다.
       */
      await Promise.all([loadReviews(), loadMyReview()])
    } catch (error) {
      console.error('Review delete error:', error)

      setActionError('deleteError')
    } finally {
      setDeleting(false)
    }
  }

  /*
   * 화면에 표시할 통계
   *
   * 평균 별점 및 후기 개수는 기존과 동일하게
   * 백엔드에서 계산한 값을 사용한다.
   */
  const averageRating = reviewsData?.averageRating ?? 0

  const reviewCount = reviewsData?.reviewCount ?? 0

  const distribution = reviewsData?.ratingDistribution ?? EMPTY_DISTRIBUTION

  const reviews = reviewsData?.reviews ?? []

  const visibleReviews = reviews.slice(0, visibleCount)

  const myReview = myReviewData?.review ?? null

  const busy = saving || deleting

  /*
   * 후기 작성 및 수정 폼 표시 조건
   */
  const showReviewForm =
    userRole === 'USER' &&
    !myLoading &&
    !myError &&
    Boolean(
      myReviewData?.canWriteReview || (editing && myReviewData?.canEditReview),
    )

  return (
    <section
      id="challenge-reviews"
      className="scroll-mt-28 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8"
    >
      {/* 후기 영역 제목 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-black tracking-[0.2em] text-sky-500">
            {t('eyebrow')}
          </p>

          <h2 className="mt-2 text-2xl font-black text-slate-900">
            {t('title')}
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            {t('description')}
          </p>
        </div>

        {reviewsData && !loadError && (
          <span className="rounded-full bg-sky-50 px-4 py-2 text-sm font-bold text-sky-700">
            {t('reviewCount', {
              count: reviewCount,
            })}
          </span>
        )}
      </div>

      {/* 후기 통계 */}
      {!loadError && reviewsData && (
        <div className="mt-6 grid gap-6 rounded-2xl border border-slate-100 bg-slate-50 p-5 sm:grid-cols-[150px_1fr] sm:items-center sm:p-6">
          <div className="text-center">
            <div className="flex items-end justify-center gap-1">
              <span className="text-5xl font-black text-slate-900">
                {reviewCount > 0 ? formatRating(averageRating) : '—'}
              </span>

              {reviewCount > 0 && (
                <span className="pb-1 text-sm font-bold text-slate-400">
                  / 5
                </span>
              )}
            </div>

            <RatingStars rating={averageRating} className="mt-3 text-2xl" />

            <p className="mt-2 text-sm font-medium text-slate-500">
              {reviewCount > 0
                ? t('ratingCount', {
                    count: reviewCount,
                  })
                : t('noRatings')}
            </p>
          </div>

          {/* 별점별 후기 분포 */}
          <div className="space-y-3">
            {([5, 4, 3, 2, 1] as const).map((score) => {
              const count = distribution[score] ?? 0

              const percent = reviewCount > 0 ? (count / reviewCount) * 100 : 0

              return (
                <div key={score} className="flex items-center gap-3">
                  <span className="w-8 shrink-0 text-sm font-semibold text-slate-600">
                    {t('stars.score', {
                      score,
                    })}
                  </span>

                  <div
                    className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200"
                    role="progressbar"
                    aria-label={t('stars.distribution', {
                      score,
                    })}
                    aria-valuenow={Math.round(percent)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-500"
                      style={{
                        width: `${percent}%`,
                      }}
                    />
                  </div>

                  <span className="min-w-8 shrink-0 text-right text-xs font-bold text-slate-500">
                    {format.number(count)}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* 비로그인 사용자 안내 */}
      {!userRole && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-100 bg-sky-50 p-5">
          <div>
            <p className="font-bold text-slate-800">{t('guest.title')}</p>

            <p className="mt-1 text-sm leading-6 text-slate-500">
              {t('guest.description')}
            </p>
          </div>

          <Link
            href="/login"
            className="rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-sky-700"
          >
            {t('guest.login')}
          </Link>
        </div>
      )}

      {/* 여행자 작성 자격 로딩 */}
      {userRole === 'USER' && myLoading && (
        <div
          role="status"
          className="mt-6 rounded-2xl bg-slate-50 p-5 text-sm text-slate-500"
        >
          {t('eligibility.checking')}
        </div>
      )}

      {/* 작성 자격 조회 오류 */}
      {userRole === 'USER' && myError && (
        <div
          role="alert"
          className="mt-6 rounded-2xl border border-rose-100 bg-rose-50 p-5"
        >
          <p className="text-sm font-semibold text-rose-700">
            {t(`errors.${myError}`)}
          </p>

          <button
            type="button"
            onClick={() => void loadMyReview()}
            className="mt-3 text-sm font-bold text-rose-700 underline"
          >
            {t('eligibility.retry')}
          </button>
        </div>
      )}

      {/* 아직 Challenge를 완료하지 않은 USER */}
      {userRole === 'USER' &&
        !myLoading &&
        !myError &&
        myReviewData &&
        !myReviewData.hasCompletedChallenge &&
        !myReview && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🔒</span>

              <div>
                <p className="font-bold text-slate-700">
                  {t('eligibility.lockedTitle')}
                </p>

                <p className="mt-1 text-sm leading-6 text-slate-500">
                  {t('eligibility.lockedDescription')}
                </p>
              </div>
            </div>
          </div>
        )}

      {/* 내 후기 표시 */}
      {myReview && !editing && !myLoading && !myError && (
        <div className="mt-6 rounded-2xl border border-sky-100 bg-sky-50/60 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-black text-slate-900">
              {t('myReview.title')}
            </h3>

            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
              ✓ {t('myReview.written')}
            </span>
          </div>

          <RatingStars rating={myReview.rating} className="mt-4 text-3xl" />

          <p className="mt-2 text-sm font-semibold text-slate-600">
            {t(`ratingLabels.${normalizeRatingScore(myReview.rating)}`)}
          </p>

          {/* 여행자가 직접 작성한 후기 원문 */}
          {myReview.comment ? (
            <div className="mt-4 whitespace-pre-wrap wrap-break-words rounded-xl border border-sky-100 bg-white p-4 text-sm leading-7 text-slate-700">
              {myReview.comment}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              {t('list.ratingOnly')}
            </p>
          )}

          <p className="mt-3 text-xs text-slate-400">
            {t('myReview.createdAt', {
              date: formatReviewDate(myReview.createdAt),
            })}
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {myReviewData?.canEditReview && (
              <button
                type="button"
                disabled={busy}
                onClick={handleStartEdit}
                className="rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-sm font-bold text-sky-700 transition hover:bg-sky-100 disabled:opacity-50"
              >
                {t('myReview.edit')}
              </button>
            )}

            {myReviewData?.canDeleteReview && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteReview()}
                className="rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-bold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
              >
                {deleting ? t('myReview.deleting') : t('myReview.delete')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 후기 작성 및 수정 폼 */}
      {showReviewForm && (
        <form
          className="mt-6 rounded-2xl border border-sky-100 bg-linear-to-b from-sky-50 to-white p-5 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault()

            void handleSaveReview()
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-black text-slate-900">
              {editing ? t('form.editTitle') : t('form.createTitle')}
            </h3>

            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
              ✓ {t('form.completed')}
            </span>
          </div>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            {t('form.description')}
          </p>

          {/* 별점 선택 */}
          <div className="my-7">
            <RatingPicker value={rating} onChange={setRating} disabled={busy} />
          </div>

          {/* 후기 내용 입력 */}
          <label
            htmlFor={`challenge-review-${challengeId}`}
            className="text-sm font-bold text-slate-700"
          >
            {t('form.comment')}

            <span className="ml-2 text-xs font-normal text-slate-400">
              {t('form.optional')}
            </span>
          </label>

          <textarea
            id={`challenge-review-${challengeId}`}
            value={comment}
            disabled={busy}
            rows={5}
            onChange={(event) => {
              const value = Array.from(event.target.value)
                .slice(0, 500)
                .join('')

              setComment(value)
            }}
            placeholder={t('form.placeholder')}
            className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white p-4 text-sm leading-7 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100 disabled:opacity-50"
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-400">
              {t('form.ratingOnlyAllowed')}
            </span>

            <span className="text-xs font-semibold text-slate-500">
              {t('form.characterCount', {
                count: Array.from(comment).length,
              })}
            </span>
          </div>

          {/* 후기 저장 및 수정 취소 */}
          <div className="mt-5 flex gap-3">
            {editing && (
              <button
                type="button"
                disabled={busy}
                onClick={handleCancelEdit}
                className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                {t('form.cancel')}
              </button>
            )}

            <button
              type="submit"
              disabled={rating === 0 || busy}
              className="flex-1 rounded-xl bg-sky-600 px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {saving
                ? t('form.saving')
                : editing
                  ? t('form.update')
                  : t('form.create')}
            </button>
          </div>

          <p className="mt-4 text-center text-xs leading-5 text-slate-400">
            {t('form.notice')}
          </p>
        </form>
      )}

      {/* 작업 성공 메시지 */}
      {actionMessage && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700"
        >
          {t(`messages.${actionMessage}`)}
        </div>
      )}

      {/* 작업 실패 메시지 */}
      {actionError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
        >
          {t(`errors.${actionError}`)}
        </div>
      )}

      {/* 전체 후기 목록 */}
      <div className="mt-8 border-t border-slate-100 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-black text-slate-900">
            {t('list.title')}

            {reviewsData && !loadError && (
              <span className="ml-2 text-sm font-bold text-slate-400">
                {format.number(reviewCount)}
              </span>
            )}
          </h3>

          {/* 후기 정렬 방식 */}
          <select
            value={sort}
            aria-label={t('list.sortLabel')}
            disabled={busy}
            onChange={(event) => setSort(event.target.value as ReviewSort)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 outline-none focus:border-sky-400"
          >
            <option value="latest">{t('list.sort.latest')}</option>

            <option value="highest">{t('list.sort.highest')}</option>

            <option value="lowest">{t('list.sort.lowest')}</option>
          </select>
        </div>

        {/* 전체 후기 조회 중 */}
        {loading && (
          <div
            role="status"
            className="py-12 text-center text-sm text-slate-500"
          >
            {t('list.loading')}
          </div>
        )}

        {/* 전체 후기 조회 실패 */}
        {!loading && loadError && (
          <div
            role="alert"
            className="mt-5 rounded-xl bg-rose-50 p-5 text-center"
          >
            <p className="text-sm font-semibold text-rose-700">
              {t(`errors.${loadError}`)}
            </p>

            <button
              type="button"
              onClick={() => void loadReviews()}
              className="mt-3 rounded-lg border border-rose-200 bg-white px-4 py-2 text-sm font-bold text-rose-600"
            >
              {t('list.retry')}
            </button>
          </div>
        )}

        {/* 아직 후기가 없는 경우 */}
        {!loading && !loadError && reviews.length === 0 && (
          <div className="py-12 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sky-50 text-3xl">
              💬
            </div>

            <p className="mt-4 font-bold text-slate-700">
              {t('list.emptyTitle')}
            </p>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              {t('list.emptyDescription')}
            </p>
          </div>
        )}

        {/* 실제 후기 목록 */}
        {!loading && !loadError && visibleReviews.length > 0 && (
          <div className="mt-3 divide-y divide-slate-100">
            {visibleReviews.map((review) => {
              const isMine = myReview?.id === review.id

              /*
               * 실제 닉네임은 번역하지 않는다.
               *
               * 닉네임이 없는 경우에만
               * 현재 언어의 기본 여행자 이름을 사용한다.
               */
              const nickname =
                review.author.nickname || t('list.defaultTraveler')

              return (
                <article key={review.id} className="py-5 sm:py-6">
                  <div className="flex items-start gap-3">
                    {/* 작성자 프로필 */}
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-lg font-black text-sky-700">
                      {Array.from(nickname)[0] ||
                        Array.from(t('list.defaultTraveler'))[0] ||
                        '?'}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* 여행자 닉네임 원본 */}
                        <span className="break-all font-bold text-slate-800">
                          {nickname}
                        </span>

                        {/* 본인이 작성한 후기 */}
                        {isMine && (
                          <span className="rounded-full bg-sky-100 px-2 py-1 text-[10px] font-bold text-sky-700">
                            {t('list.mine')}
                          </span>
                        )}

                        {/* Challenge 완료 여행자 */}
                        {review.isVerifiedTraveler && (
                          <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                            ✓ {t('list.verifiedTraveler')}
                          </span>
                        )}
                      </div>

                      {/* 후기 별점 및 작성일 */}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <RatingStars
                          rating={review.rating}
                          className="text-lg"
                        />

                        <span className="text-xs font-bold text-slate-500">
                          {formatRating(review.rating)}
                        </span>

                        <span className="text-xs text-slate-400">
                          · {formatReviewDate(review.createdAt)}
                        </span>

                        {review.isEdited && (
                          <span className="text-xs text-slate-400">
                            · {t('list.edited')}
                          </span>
                        )}
                      </div>

                      {/* 여행자가 작성한 후기 원문 */}
                      {review.comment ? (
                        <p className="mt-3 whitespace-pre-wrap wrap-break-words text-sm leading-7 text-slate-700">
                          {review.comment}
                        </p>
                      ) : (
                        <p className="mt-3 text-sm text-slate-400">
                          {t('list.ratingOnly')}
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* 후기 더 보기 */}
        {!loading && !loadError && visibleCount < reviews.length && (
          <button
            type="button"
            onClick={() => setVisibleCount((current) => current + 5)}
            className="mt-3 w-full rounded-xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700"
          >
            {t('list.showMore', {
              visible: visibleReviews.length,

              total: reviews.length,
            })}
          </button>
        )}
      </div>
    </section>
  )
}
