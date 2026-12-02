'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ChangeEvent,
  FormEvent,
  MouseEvent as ReactMouseEvent,
  useEffect,
  useState,
} from 'react'
import { useTranslations, useFormatter } from 'next-intl'

import { API_BASE_URL } from '../../../lib/api'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../../../lib/api-error'

const MAX_COVER_IMAGE_SIZE = 10 * 1024 * 1024

const ALLOWED_COVER_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

/*
 * Challenge 생성 오류 번역 키
 */
type NewChallengeError =
  | 'authFailed'
  | 'institutionOnly'
  | 'authError'
  | 'invalidImage'
  | 'emptyImage'
  | 'imageTooLarge'
  | 'titleRequired'
  | 'invalidPeriod'
  | 'invalidImageUpload'
  | 'createFailed'
  | 'createError'

/*
 * 기존 번역 키와 Backend 오류 응답을 함께 저장한다.
 *
 * Backend 오류 코드가 등록되어 있다면
 * ApiErrors 번역을 우선 사용한다.
 */
type NewChallengeErrorState = {
  fallbackKey: NewChallengeError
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

export default function NewChallengePage() {
  const t = useTranslations('NewChallenge')

  const challengesT = useTranslations('InstitutionChallenges')

  const apiErrorT = useTranslations('ApiErrors')

  const format = useFormatter()

  const router = useRouter()

  /*
   * 기관이 직접 작성하는 Challenge 데이터
   *
   * 현재 단계에서는 입력 내용을 번역하지 않는다.
   * 추후 기관 직접 번역 및 자동 번역 기능을 연동한다.
   */
  const [title, setTitle] = useState('')

  const [description, setDescription] = useState('')

  const [region, setRegion] = useState('')

  const [startAt, setStartAt] = useState('')

  const [endAt, setEndAt] = useState('')

  const [coverImage, setCoverImage] = useState<File | null>(null)

  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null)

  /*
   * Challenge 대표사진 초점 위치
   *
   * X / Y 모두 0 ~ 100 백분율 값으로 저장한다.
   *
   * 50 / 50은 사진의 정중앙이다.
   */
  const [coverPositionX, setCoverPositionX] = useState(50)

  const [coverPositionY, setCoverPositionY] = useState(50)

  const [loading, setLoading] = useState(false)

  const [checkingAuth, setCheckingAuth] = useState(true)

  /*
   * 기관 계정 접근 권한 확인 결과
   */
  const [authorized, setAuthorized] = useState(false)

  const [error, setError] = useState<NewChallengeErrorState | null>(null)

  /*
   * 현재 선택한 언어로 오류 메시지를 변환한다.
   *
   * Backend 오류 코드가 존재하고
   * ApiErrors에 등록된 코드라면 해당 번역을 사용한다.
   *
   * 그렇지 않으면 기존 NewChallenge 번역을 사용한다.
   */
  const errorMessage = error
    ? translateApiError(
        error.apiData,
        apiErrorT,
        t(`errors.${error.fallbackKey}`),
      )
    : ''

  /*
   * 프런트 자체 입력 검증 오류
   */
  function setLocalError(fallbackKey: NewChallengeError) {
    setError({
      fallbackKey,
    })
  }

  /*
   * Backend 오류 응답 저장
   */
  function setApiError(fallbackKey: NewChallengeError, apiData: unknown) {
    setError({
      fallbackKey,
      apiData,
    })
  }

  /*
   * 현재 로그인한 사용자 확인
   */
  useEffect(() => {
    async function checkAuth() {
      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken) {
        router.replace('/login')

        return
      }

      try {
        const response = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',
        })

        /*
         * 기존 로그인 세션 만료 처리
         */
        if (response.status === 401) {
          sessionStorage.removeItem('accessToken')
          sessionStorage.removeItem('user')

          router.replace('/login')

          return
        }

        /*
         * 로그인 정보 조회 실패
         *
         * Backend 오류 코드와 함께 저장한다.
         */
        if (!response.ok) {
          const data = await response.json().catch(() => null)

          logApiError(
            'Challenge creation authentication failed:',
            response,
            data,
          )

          setAuthorized(false)

          setError({
            fallbackKey: 'authFailed',
            apiData: data,
          })

          return
        }

        const data = await response.json().catch(() => null)

        const user = data?.user ?? data

        /*
         * 사용자 정보 확인
         */
        if (!user || typeof user.role !== 'string') {
          setAuthorized(false)

          setError({
            fallbackKey: 'authFailed',
          })

          return
        }

        /*
         * 기관 계정만 Challenge를 생성할 수 있다.
         */
        if (user.role !== 'INSTITUTION') {
          setAuthorized(false)

          setError({
            fallbackKey: 'institutionOnly',
          })

          return
        }

        /*
         * 기관 계정 확인에 성공한 경우에만
         * Challenge 생성 폼을 표시한다.
         */
        setAuthorized(true)

        setError(null)
      } catch (err) {
        console.error('Challenge creation authentication error:', err)

        setAuthorized(false)

        setError({
          fallbackKey: 'authError',
        })
      } finally {
        setCheckingAuth(false)
      }
    }

    void checkAuth()
  }, [router])

  /*
   * 브라우저에서 만든 이미지 미리보기 URL은
   * 더 이상 사용하지 않을 때 해제한다.
   */
  useEffect(() => {
    return () => {
      if (coverPreviewUrl) {
        URL.revokeObjectURL(coverPreviewUrl)
      }
    }
  }, [coverPreviewUrl])

  /*
   * Challenge 대표사진 선택
   */
  function handleCoverImageChange(event: ChangeEvent<HTMLInputElement>) {
    if (loading) {
      return
    }

    const file = event.target.files?.[0]

    setError(null)

    if (!file) {
      return
    }

    /*
     * 프런트에서도 1차 검증한다.
     *
     * 실제 보안 검증은 백엔드에서 다시 수행한다.
     */
    if (!ALLOWED_COVER_IMAGE_TYPES.has(file.type)) {
      event.target.value = ''

      setLocalError('invalidImage')

      return
    }

    if (file.size <= 0) {
      event.target.value = ''

      setLocalError('emptyImage')

      return
    }

    if (file.size > MAX_COVER_IMAGE_SIZE) {
      event.target.value = ''

      setLocalError('imageTooLarge')

      return
    }

    if (coverPreviewUrl) {
      URL.revokeObjectURL(coverPreviewUrl)
    }

    const previewUrl = URL.createObjectURL(file)

    setCoverImage(file)

    setCoverPreviewUrl(previewUrl)

    /*
     * 새 사진을 선택하면 이전 사진에서 설정했던
     * 초점이 의미가 없으므로 중앙으로 초기화한다.
     */
    setCoverPositionX(50)

    setCoverPositionY(50)
  }

  /*
   * 대표사진 미리보기에서 클릭한 위치를
   * 0 ~ 100 백분율 좌표로 변환한다.
   */
  function handleCoverFocusClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (loading) {
      return
    }

    const rect = event.currentTarget.getBoundingClientRect()

    if (rect.width <= 0 || rect.height <= 0) {
      return
    }

    const rawX = ((event.clientX - rect.left) / rect.width) * 100

    const rawY = ((event.clientY - rect.top) / rect.height) * 100

    const nextX = Math.min(100, Math.max(0, rawX))

    const nextY = Math.min(100, Math.max(0, rawY))

    /*
     * 지나치게 긴 소수값은 필요하지 않으므로
     * 소수 둘째 자리까지 저장한다.
     */
    setCoverPositionX(Number(nextX.toFixed(2)))

    setCoverPositionY(Number(nextY.toFixed(2)))
  }

  /*
   * 대표사진 초점 중앙 초기화
   */
  function resetCoverFocus() {
    if (loading) {
      return
    }

    setCoverPositionX(50)

    setCoverPositionY(50)
  }

  /*
   * 선택한 대표사진 제거
   */
  function handleRemoveCoverImage() {
    if (loading) {
      return
    }

    if (coverPreviewUrl) {
      URL.revokeObjectURL(coverPreviewUrl)
    }

    setCoverImage(null)

    setCoverPreviewUrl(null)

    setCoverPositionX(50)

    setCoverPositionY(50)

    setError(null)

    const input = document.getElementById(
      'coverImage',
    ) as HTMLInputElement | null

    if (input) {
      input.value = ''
    }
  }

  /*
   * 대표사진 초점 백분율 표시
   *
   * 실제 저장하는 좌표값은 0~100 그대로 유지하고,
   * 화면에 표시할 때만 언어별 형식을 적용한다.
   */
  function formatCoverPosition(value: number) {
    return format.number(value / 100, {
      style: 'percent',

      minimumFractionDigits: 1,

      maximumFractionDigits: 1,
    })
  }

  /*
   * 이미지 파일 크기 표시
   *
   * 기존 코드와 동일하게 1024 * 1024 기준으로 계산한다.
   */
  function formatImageSize(size: number) {
    const sizeInMb = size / (1024 * 1024)

    return format.number(sizeInMb, {
      style: 'unit',

      unit: 'megabyte',

      unitDisplay: 'short',

      minimumFractionDigits: 2,

      maximumFractionDigits: 2,
    })
  }

  /*
   * Challenge 생성 요청
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) {
      return
    }

    /*
     * 기관 계정 확인 전에는 생성하지 않는다.
     */
    if (!authorized) {
      setLocalError('institutionOnly')

      return
    }

    /*
     * Challenge 제목 필수 검사
     */
    const normalizedTitle = title.trim()

    if (!normalizedTitle) {
      setLocalError('titleRequired')

      return
    }

    /*
     * Backend와 동일하게
     * 공백을 제거한 제목이 최소 2자 이상인지 검사한다.
     *
     * 기존 ApiErrors 번역 항목을 재사용한다.
     */
    if (normalizedTitle.length < 2) {
      setError({
        fallbackKey: 'titleRequired',

        apiData: {
          code: 'CHALLENGE_TITLE_TOO_SHORT',
        },
      })

      return
    }

    /*
     * 운영 기간 검사
     */
    if (startAt && endAt) {
      if (new Date(startAt).getTime() >= new Date(endAt).getTime()) {
        setLocalError('invalidPeriod')

        return
      }
    }

    /*
     * 대표사진 최종 검증
     */
    if (coverImage) {
      if (!ALLOWED_COVER_IMAGE_TYPES.has(coverImage.type)) {
        setLocalError('invalidImageUpload')

        return
      }

      if (coverImage.size <= 0) {
        setLocalError('emptyImage')

        return
      }

      if (coverImage.size > MAX_COVER_IMAGE_SIZE) {
        setLocalError('imageTooLarge')

        return
      }
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    setLoading(true)

    setError(null)

    try {
      /*
       * 사진 파일과 Challenge 기본정보를
       * 한 요청에서 함께 보내기 위해
       * FormData를 사용한다.
       */
      const formData = new FormData()

      /*
       * 기관이 직접 입력한 원본 데이터를 전달한다.
       *
       * 번역된 화면 문구를 DB에 저장하지 않는다.
       */
      formData.append('title', normalizedTitle)

      if (description.trim()) {
        formData.append('description', description.trim())
      }

      if (region.trim()) {
        formData.append('region', region.trim())
      }

      /*
       * 운영 기간은 기존과 동일하게
       * ISO 형식으로 변환하여 전달한다.
       */
      if (startAt) {
        formData.append('startAt', new Date(startAt).toISOString())
      }

      if (endAt) {
        formData.append('endAt', new Date(endAt).toISOString())
      }

      /*
       * 대표사진 및 초점 위치
       */
      if (coverImage) {
        formData.append('coverImage', coverImage)

        /*
         * 대표사진을 함께 등록하는 경우
         * 사용자가 선택한 초점 위치도 함께 저장한다.
         */
        formData.append('coverPositionX', String(coverPositionX))

        formData.append('coverPositionY', String(coverPositionY))
      }

      const response = await fetch(`${API_BASE_URL}/challenges`, {
        method: 'POST',

        /*
         * FormData를 사용할 때는
         * Content-Type을 직접 지정하지 않는다.
         *
         * 브라우저가 multipart boundary를
         * 자동으로 설정해야 한다.
         */
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },

        body: formData,
      })

      /*
       * 로그인 세션 만료 처리
       */
      if (response.status === 401) {
        sessionStorage.removeItem('accessToken')
        sessionStorage.removeItem('user')

        router.replace('/login')

        return
      }

      const data = await response.json().catch(() => null)

      /*
       * Challenge 생성 실패
       *
       * Backend 오류 응답을 저장하여
       * 현재 선택한 언어로 상세 오류를 표시한다.
       *
       * 오류 코드가 없는 경우 기존
       * NewChallenge.errors.createFailed를 사용한다.
       */
      if (!response.ok) {
        logApiError('Challenge creation failed:', response, data)

        setApiError('createFailed', data)

        return
      }

      /*
       * 생성 직후 Challenge는
       * DRAFT 상태로 저장된다.
       *
       * 생성이 완료되면
       * Challenge 관리 목록으로 이동한다.
       */
      router.push('/institution/challenges')

      router.refresh()
    } catch (err) {
      console.error('Challenge creation error:', err)

      setLocalError('createError')
    } finally {
      setLoading(false)
    }
  }

  /*
   * 계정 정보 확인 중
   */
  if (checkingAuth) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <p role="status" className="font-semibold text-slate-500">
          {t('checkingAuth')}
        </p>
      </main>
    )
  }

  /*
   * 기관 계정이 아닌 경우 생성 폼 접근 제한
   */
  if (!authorized) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <div
          role="alert"
          className="w-full max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-bold text-slate-900">
            {t('accessDenied')}
          </h1>

          <p className="mt-3 text-sm leading-6 text-red-600">
            {errorMessage || t('errors.institutionOnly')}
          </p>

          <Link
            href="/institution/challenges"
            className="mt-6 inline-block font-bold text-sky-600 transition hover:text-sky-700"
          >
            <span aria-hidden="true">← </span>

            {challengesT('title')}
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="flex flex-1 justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-3xl">
        {/* Challenge 관리 페이지 이동 */}
        <Link
          href="/institution/challenges"
          className="text-sm font-bold text-slate-500 hover:text-slate-800"
        >
          <span aria-hidden="true">← </span>

          {challengesT('title')}
        </Link>

        {/* 페이지 제목 */}
        <div className="mt-6">
          <p className="text-sm font-bold tracking-widest text-sky-600">
            {t('eyebrow')}
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {t('title')}
          </h1>

          <p className="mt-2 text-slate-600">{t('description')}</p>
        </div>

        {/* Challenge 생성 폼 */}
        <form
          onSubmit={handleSubmit}
          aria-busy={loading}
          className="mt-8 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm"
        >
          {/* 대표사진 */}
          <div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <label
                  htmlFor="coverImage"
                  className="text-sm font-bold text-slate-800"
                >
                  {t('cover.title')}
                </label>

                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {t('cover.description')}
                </p>
              </div>

              <span className="text-xs font-semibold text-slate-400">
                {t('cover.optional')}
              </span>
            </div>

            {/* 대표사진 미리보기 */}
            {coverPreviewUrl ? (
              <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                {/*
                 * 실제 공개 상세 화면과 비슷한 비율로
                 * 초점 위치를 바로 확인할 수 있도록 한다.
                 */}
                <div
                  className={`group relative aspect-16/7 w-full overflow-hidden ${
                    loading ? 'cursor-not-allowed' : 'cursor-crosshair'
                  }`}
                  onClick={handleCoverFocusClick}
                  title={t('cover.focusClickTitle')}
                >
                  <img
                    src={coverPreviewUrl}
                    alt={t('cover.previewAlt')}
                    className="h-full w-full select-none object-cover"
                    style={{
                      objectPosition: `${coverPositionX}% ${coverPositionY}%`,
                    }}
                    draggable={false}
                  />

                  {/*
                   * 사용자가 선택한 초점 표시
                   */}
                  <div
                    className="pointer-events-none absolute z-20"
                    style={{
                      left: `${coverPositionX}%`,

                      top: `${coverPositionY}%`,

                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-sky-600/90 shadow-lg">
                      <div className="h-2.5 w-2.5 rounded-full bg-white" />
                    </div>
                  </div>

                  {/* 상세 페이지 미리보기 */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 via-black/30 to-transparent px-5 pb-5 pt-16 text-white">
                    <p className="text-xs font-bold text-white/80">
                      {t('cover.previewTitle')}
                    </p>

                    {/* 기관이 작성한 Challenge 제목 */}
                    <p className="mt-1 line-clamp-1 text-xl font-bold">
                      {title.trim() || t('cover.defaultTitle')}
                    </p>

                    {/* 기관이 작성한 지역 */}
                    <p className="mt-1 text-sm text-white/80">
                      📍 {region.trim() || t('cover.defaultRegion')}
                    </p>
                  </div>

                  <div className="pointer-events-none absolute right-4 top-4 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
                    {t('cover.clickToFocus')}
                  </div>
                </div>

                {/* 초점 위치 설정 */}
                <div className="border-t border-slate-200 bg-white px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        {t('cover.focusTitle')}
                      </p>

                      <p className="mt-1 max-w-lg text-xs leading-5 text-slate-500">
                        {t('cover.focusDescription')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={resetCoverFocus}
                      disabled={loading}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {t('cover.resetFocus')}
                    </button>
                  </div>

                  {/* 초점 좌표 표시 */}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="rounded-lg bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700">
                      {t('cover.positionX', {
                        value: formatCoverPosition(coverPositionX),
                      })}
                    </span>

                    <span className="rounded-lg bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700">
                      {t('cover.positionY', {
                        value: formatCoverPosition(coverPositionY),
                      })}
                    </span>
                  </div>
                </div>

                {/* 선택한 대표사진 파일 정보 */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-700">
                      {coverImage?.name}
                    </p>

                    {coverImage && (
                      <p className="mt-1 text-xs text-slate-400">
                        {formatImageSize(coverImage.size)}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleRemoveCoverImage}
                    disabled={loading}
                    className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {t('cover.cancelSelection')}
                  </button>
                </div>
              </div>
            ) : (
              /* 대표사진을 선택하지 않은 경우 */
              <label
                htmlFor="coverImage"
                className={`mt-4 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center transition ${
                  loading
                    ? 'cursor-not-allowed opacity-60'
                    : 'cursor-pointer hover:border-sky-400 hover:bg-sky-50'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-2xl shadow-sm">
                  📷
                </div>

                <p className="mt-4 font-bold text-slate-700">
                  {t('cover.selectImage')}
                </p>

                <p className="mt-2 text-sm text-slate-500">
                  {t('cover.fileLimit')}
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  {t('cover.recommendation')}
                </p>
              </label>
            )}

            {/* 대표사진 파일 입력 */}
            <input
              id="coverImage"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleCoverImageChange}
              disabled={loading}
              className="hidden"
            />

            {/* 다른 대표사진 선택 */}
            {coverPreviewUrl && (
              <label
                htmlFor="coverImage"
                className={`mt-3 inline-flex rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition ${
                  loading
                    ? 'cursor-not-allowed opacity-50'
                    : 'cursor-pointer hover:bg-slate-50'
                }`}
              >
                {t('cover.changeImage')}
              </label>
            )}
          </div>

          {/* Challenge 제목 */}
          <div className="mt-8">
            <label htmlFor="title" className="text-sm font-bold text-slate-800">
              {t('fields.title')}

              <span className="ml-1 text-red-500">*</span>
            </label>

            <input
              id="title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              minLength={2}
              maxLength={100}
              disabled={loading}
              placeholder={t('fields.titlePlaceholder')}
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500 disabled:cursor-not-allowed disabled:bg-slate-50"
              required
            />
          </div>

          {/* Challenge 설명 */}
          <div className="mt-6">
            <label
              htmlFor="description"
              className="text-sm font-bold text-slate-800"
            >
              {t('fields.description')}
            </label>

            <textarea
              id="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={2000}
              rows={6}
              disabled={loading}
              placeholder={t('fields.descriptionPlaceholder')}
              className="mt-2 w-full resize-none rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500 disabled:cursor-not-allowed disabled:bg-slate-50"
            />

            <p className="mt-1 text-right text-xs text-slate-400">
              {t('fields.descriptionCount', {
                count: description.length,
              })}
            </p>
          </div>

          {/* Challenge 지역 */}
          <div className="mt-6">
            <label
              htmlFor="region"
              className="text-sm font-bold text-slate-800"
            >
              {t('fields.region')}
            </label>

            <input
              id="region"
              type="text"
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              maxLength={100}
              disabled={loading}
              placeholder={t('fields.regionPlaceholder')}
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500 disabled:cursor-not-allowed disabled:bg-slate-50"
            />
          </div>

          {/* Challenge 운영 기간 */}
          <div className="mt-6">
            <p className="text-sm font-bold text-slate-800">
              {t('fields.period')}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              {t('fields.periodDescription')}
            </p>

            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {/* 시작일 */}
              <div>
                <label
                  htmlFor="startAt"
                  className="text-xs font-bold text-slate-500"
                >
                  {challengesT('list.startDate')}
                </label>

                <input
                  id="startAt"
                  type="datetime-local"
                  value={startAt}
                  onChange={(event) => setStartAt(event.target.value)}
                  disabled={loading}
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              </div>

              {/* 종료일 */}
              <div>
                <label
                  htmlFor="endAt"
                  className="text-xs font-bold text-slate-500"
                >
                  {challengesT('list.endDate')}
                </label>

                <input
                  id="endAt"
                  type="datetime-local"
                  value={endAt}
                  onChange={(event) => setEndAt(event.target.value)}
                  disabled={loading}
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>

          {/* DRAFT 상태 생성 안내 */}
          <div className="mt-7 rounded-2xl bg-sky-50 p-5">
            <p className="text-sm font-bold text-sky-800">
              {t('notice.title')}
            </p>

            <p className="mt-1 text-sm leading-6 text-sky-700">
              {t('notice.description')}
            </p>
          </div>

          {/* 오류 메시지 */}
          {errorMessage && (
            <div
              role="alert"
              className="mt-6 whitespace-pre-wrap rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700"
            >
              {errorMessage}
            </div>
          )}

          {/* 취소 및 Challenge 생성 */}
          <div className="mt-8 flex flex-wrap justify-end gap-3">
            <Link
              href="/institution/challenges"
              aria-disabled={loading}
              onClick={(event) => {
                if (loading) {
                  event.preventDefault()
                }
              }}
              className={`rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-700 transition ${
                loading ? 'cursor-not-allowed opacity-50' : 'hover:bg-slate-50'
              }`}
            >
              {t('actions.cancel')}
            </Link>

            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-sky-600 px-6 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {loading ? t('actions.creating') : t('actions.create')}
            </button>
          </div>
        </form>
      </div>
    </main>
  )
}
