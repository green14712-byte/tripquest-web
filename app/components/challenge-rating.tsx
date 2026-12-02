'use client'

import { useTranslations, useFormatter } from 'next-intl'

type ChallengeRatingProps = {
  averageRating?: number
  reviewCount?: number
  variant?: 'card' | 'hero'
}

export default function ChallengeRating({
  averageRating = 0,
  reviewCount = 0,
  variant = 'card',
}: ChallengeRatingProps) {
  const t = useTranslations('ChallengeRating')

  const format = useFormatter()

  /*
   * 평균 별점의 유효 범위를 0~5점으로 제한한다.
   */
  const normalizedRating = Number.isFinite(averageRating)
    ? Math.max(0, Math.min(5, averageRating))
    : 0

  /*
   * 후기 개수는 0 이상의 정수로 처리한다.
   */
  const normalizedCount = Number.isFinite(reviewCount)
    ? Math.max(0, Math.floor(reviewCount))
    : 0

  /*
   * 실제 후기가 존재하는지 확인한다.
   */
  const hasReviews = normalizedCount > 0

  const displayedRating = hasReviews ? normalizedRating : 0

  const isHero = variant === 'hero'

  /*
   * 평균 별점은 기존과 동일하게
   * 소수점 첫째 자리까지 표시한다.
   *
   * 숫자 형식은 현재 선택한 언어를 기준으로 한다.
   */
  const formattedRating = format.number(displayedRating, {
    minimumFractionDigits: 1,

    maximumFractionDigits: 1,
  })

  /*
   * 후기 개수의 언어별 숫자 형식
   */
  const formattedCount = format.number(normalizedCount)

  /*
   * 화면 낭독기에서 사용할 별점 안내
   */
  const accessibleLabel = hasReviews
    ? t('accessibleLabel', {
        rating: formattedRating,

        count: normalizedCount,
      })
    : t('noReviews')

  /*
   * 별점 시각화
   *
   * 기존 소수점 별 채우기 방식을 유지한다.
   *
   * 예:
   * 3.0점 → 별 3개
   * 3.5점 → 별 3개 + 절반
   * 4.8점 → 별 4개 + 80%
   */
  const stars = (
    <div
      className={`inline-flex items-center gap-0.5 ${
        isHero ? 'text-2xl' : 'text-lg'
      }`}
      aria-hidden="true"
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const fillPercent =
          Math.max(0, Math.min(1, displayedRating - (star - 1))) * 100

        return (
          <span key={star} className="relative inline-block leading-none">
            {/* 빈 별 */}
            <span className={isHero ? 'text-white/35' : 'text-slate-200'}>
              ★
            </span>

            {/* 실제 평균 별점만큼 채워진 별 */}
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

  /*
   * Challenge 상세 페이지 Hero 별점
   */
  if (isHero) {
    return (
      <div
        className="flex flex-col items-center gap-2"
        role="group"
        aria-label={accessibleLabel}
      >
        {hasReviews ? (
          <>
            {/* 평균 별점 */}
            <div className="flex items-end gap-1">
              <span className="text-4xl font-black text-white">
                {formattedRating}
              </span>

              <span className="pb-1 text-sm font-bold text-white/70">/ 5</span>
            </div>

            {/* 별점 이미지 */}
            {stars}

            {/* 여행자 후기 개수 */}
            <p className="text-xs font-semibold text-white/80">
              {t('reviewCount', {
                count: normalizedCount,
              })}
            </p>
          </>
        ) : (
          <>
            {/* 아직 평가가 없는 경우 */}
            {stars}

            <p className="text-sm font-semibold text-white/80">
              {t('noReviews')}
            </p>
          </>
        )}
      </div>
    )
  }

  /*
   * 홈 화면 Challenge 카드 별점
   */
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label={accessibleLabel}
    >
      {stars}

      {hasReviews ? (
        <>
          {/* 평균 별점 */}
          <span className="text-sm font-black text-slate-800">
            {formattedRating}
          </span>

          {/* 후기 개수 */}
          <span className="text-xs font-semibold text-slate-400">
            ({formattedCount})
          </span>
        </>
      ) : (
        /* 아직 평가가 없는 경우 */
        <span className="text-xs font-medium text-slate-400">
          {t('noReviews')}
        </span>
      )}
    </div>
  )
}
