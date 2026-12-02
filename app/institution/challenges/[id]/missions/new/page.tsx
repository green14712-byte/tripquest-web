'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ChangeEvent,
  FormEvent,
  MouseEvent as ReactMouseEvent,
  useEffect,
  useState,
} from 'react'
import QRCode from 'qrcode'
import { useTranslations, useFormatter, useLocale } from 'next-intl'

import MissionLocationMap from '../../../../../components/mission-location-map'
import { API_BASE_URL } from '../../../../../lib/api'

type VerificationMode = 'LOCATION_ONLY' | 'LOCATION_AND_QR' | 'LOCATION_OR_QR'

type Challenge = {
  id: number
  title: string
  status: string
}

type CreatedMission = {
  id: number
  title: string
  verificationMode: VerificationMode
  hasPhotoImage: boolean
}

const ORIGINAL_CONTENT_NOTICE = {
  ko: '미션 이름, 설명, 주소 및 QR 설치 위치 안내는 한국어 원본으로 작성해 주세요. 생성 후 미션 수정 또는 다국어 콘텐츠 관리에서 외국어 번역을 등록할 수 있습니다.',
  en: 'Enter the mission name, description, address and QR location instructions in Korean as the original content. After creating the mission, you can add translations in Edit Mission or Multilingual Content Management.',
  ja: 'ミッション名、説明、住所、QR設置場所の案内は韓国語の原文で入力してください。作成後、ミッション編集または多言語コンテンツ管理で翻訳を登録できます。',
  'zh-CN':
    '请使用韩语填写任务名称、说明、地址和二维码设置位置，作为原始内容。创建后，可在任务编辑或多语言内容管理中添加翻译。',
} as const

const MAX_PHOTO_SIZE = 10 * 1024 * 1024

const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const VERIFICATION_OPTIONS = [
  {
    value: 'LOCATION_ONLY',
    description: 'verification.locationOnlyDescription',
  },
  {
    value: 'LOCATION_AND_QR',
    description: 'verification.locationAndQrDescription',
  },
  {
    value: 'LOCATION_OR_QR',
    description: 'verification.locationOrQrDescription',
  },
] as const

type ErrorKey =
  | 'errors.invalidPhoto'
  | 'errors.emptyPhoto'
  | 'errors.photoTooLarge'
  | 'errors.invalidChallenge'
  | 'errors.challengeLoadFailed'
  | 'errors.challengeLoadError'
  | 'errors.titleRequired'
  | 'errors.locationRequired'
  | 'errors.qrLocationRequired'
  | 'errors.createFailed'
  | 'errors.createError'

class LocalizedApiError extends Error {
  constructor(public readonly key: ErrorKey) {
    super(key)

    this.name = 'LocalizedApiError'
  }
}

function localizedApiError(message: unknown, key: ErrorKey) {
  console.error('Mission API error:', message)

  return new LocalizedApiError(key)
}

function getLocalizedErrorKey(error: unknown, fallback: ErrorKey): ErrorKey {
  if (error instanceof LocalizedApiError) {
    return error.key
  }

  console.error('Mission error:', error)

  return fallback
}

export default function NewMissionPage() {
  const params = useParams()
  const id = Array.isArray(params.id) ? params.id[0] : params.id

  return <NewMissionContent key={id} />
}

function NewMissionContent() {
  const t = useTranslations('NewMission')

  const detailT = useTranslations('InstitutionChallengeDetail')

  const newChallengeT = useTranslations('NewChallenge')

  const format = useFormatter()

  const locale = useLocale()

  const originalContentNotice =
    ORIGINAL_CONTENT_NOTICE[
      locale === 'en' || locale === 'ja' || locale === 'zh-CN' ? locale : 'ko'
    ]

  const router = useRouter()

  const params = useParams()

  const challengeId = Array.isArray(params.id) ? params.id[0] : params.id

  const [challenge, setChallenge] = useState<Challenge | null>(null)

  const [title, setTitle] = useState('')

  const [description, setDescription] = useState('')

  const [address, setAddress] = useState('')

  const [latitude, setLatitude] = useState<number | null>(null)

  const [longitude, setLongitude] = useState<number | null>(null)

  const [verificationRadius, setVerificationRadius] = useState(100)

  const [verificationMode, setVerificationMode] =
    useState<VerificationMode>('LOCATION_AND_QR')

  const [qrLocationNote, setQrLocationNote] = useState('')

  const [loading, setLoading] = useState(false)

  const [pageLoading, setPageLoading] = useState(true)

  const [error, setError] = useState<ErrorKey | ''>('')

  const [challengeLoadError, setChallengeLoadError] = useState<ErrorKey | ''>(
    '',
  )

  const [loadedLocale, setLoadedLocale] = useState<string | null>(null)

  const challengeReady =
    challenge?.id === Number(challengeId) &&
    loadedLocale === locale &&
    !challengeLoadError

  /*
   * QR 방식 Mission 생성 후
   * 발급된 QR을 바로 보여주기 위한 상태
   */
  const [createdMission, setCreatedMission] = useState<CreatedMission | null>(
    null,
  )

  const [qrImageUrl, setQrImageUrl] = useState('')

  const [qrPath, setQrPath] = useState('')

  /*
   * Mission 관광지 대표사진.
   *
   * Mission 생성 요청과 함께
   * multipart/form-data의 photoImage 필드로 전송한다.
   */
  const [photoFile, setPhotoFile] = useState<File | null>(null)

  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('')

  /*
   * Mission 관광지 대표사진 초점 위치.
   *
   * 0 ~ 100 백분율 좌표를 사용한다.
   *
   * 50 / 50
   * → 사진 중앙
   */
  const [photoPositionX, setPhotoPositionX] = useState(50)

  const [photoPositionY, setPhotoPositionY] = useState(50)

  /*
   * 현재 선택한 언어에 맞게
   * 백분율 표시 형식을 변경한다.
   *
   * DB에 저장되는 실제 값은 변경하지 않는다.
   */
  function formatPercent(value: number) {
    return format.number(value / 100, {
      style: 'percent',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
  }

  /*
   * 현재 언어에 맞는 거리 표시
   */
  function formatDistance(value: number) {
    return format.number(value, {
      style: 'unit',
      unit: 'meter',
      unitDisplay: 'short',
      maximumFractionDigits: 0,
    })
  }

  /*
   * 선택한 로컬 이미지의 미리보기 URL을 생성한다.
   *
   * 파일이 변경되거나 페이지가 정리될 때
   * 기존 Object URL을 해제해 메모리 누수를 막는다.
   */
  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl('')

      return
    }

    const url = URL.createObjectURL(photoFile)

    setPhotoPreviewUrl(url)

    return () => URL.revokeObjectURL(url)
  }, [photoFile])

  /*
   * 인증이 만료되었을 때
   * 기존 로그인 정보를 정리한다.
   */
  function handleUnauthorized() {
    sessionStorage.removeItem('accessToken')

    sessionStorage.removeItem('user')

    router.replace('/login')
  }

  /*
   * 관광지 대표사진 선택
   *
   * Frontend에서도 기본적인 MIME / 크기 검사를 하지만,
   * 최종 검증은 Backend에서 다시 수행한다.
   */
  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    /*
     * 같은 파일을 다시 선택할 수 있도록
     * 브라우저 input 값을 초기화한다.
     *
     * 실제 선택 파일은 photoFile state에 보관한다.
     */
    event.target.value = ''

    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setError('errors.invalidPhoto')

      return
    }

    if (file.size <= 0) {
      setError('errors.emptyPhoto')

      return
    }

    if (file.size > MAX_PHOTO_SIZE) {
      setError('errors.photoTooLarge')

      return
    }

    setError('')

    setPhotoFile(file)

    /*
     * 새 사진을 선택하면
     * 이전 사진에서 지정했던 초점을 재사용하지 않고
     * 중앙에서 다시 시작한다.
     */
    setPhotoPositionX(50)

    setPhotoPositionY(50)
  }

  /*
   * 관광지 대표사진 미리보기에서
   * 사용자가 클릭한 위치를 0 ~ 100% 좌표로 변환한다.
   */
  function handlePhotoFocusClick(event: ReactMouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()

    if (rect.width <= 0 || rect.height <= 0) {
      return
    }

    const rawX = ((event.clientX - rect.left) / rect.width) * 100

    const rawY = ((event.clientY - rect.top) / rect.height) * 100

    const nextX = Math.min(100, Math.max(0, rawX))

    const nextY = Math.min(100, Math.max(0, rawY))

    setPhotoPositionX(Number(nextX.toFixed(2)))

    setPhotoPositionY(Number(nextY.toFixed(2)))
  }

  /*
   * 대표사진 초점 위치 초기화
   */
  function resetPhotoFocus() {
    setPhotoPositionX(50)

    setPhotoPositionY(50)
  }

  /*
   * 기관 소유 Challenge 조회 및 표시용 콘텐츠 번역.
   * 언어 전환 시 기존 작성 중인 Mission 폼은 유지한다.
   */
  useEffect(() => {
    const controller = new AbortController()

    async function loadChallenge() {
      setChallengeLoadError('')
      setLoadedLocale(null)

      try {
        const accessToken = sessionStorage.getItem('accessToken')

        if (!accessToken) {
          router.replace('/login')
          return
        }

        if (!challengeId) {
          setChallengeLoadError('errors.invalidChallenge')
          return
        }

        const response = await fetch(
          `${API_BASE_URL}/challenges/institution/${challengeId}?locale=${encodeURIComponent(locale)}`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
            cache: 'no-store',
            signal: controller.signal,
          },
        )

        if (controller.signal.aborted) return

        if (response.status === 401) {
          sessionStorage.removeItem('accessToken')
          sessionStorage.removeItem('user')
          router.replace('/login')
          return
        }

        const data = await response.json().catch(() => null)

        if (controller.signal.aborted) return

        if (!response.ok) {
          const message = Array.isArray(data?.message)
            ? data.message.join(', ')
            : data?.message

          throw localizedApiError(message, 'errors.challengeLoadFailed')
        }

        if (
          data?.challenge?.id !== Number(challengeId) ||
          typeof data.challenge.title !== 'string' ||
          typeof data.challenge.status !== 'string'
        ) {
          throw new LocalizedApiError('errors.challengeLoadFailed')
        }

        setChallenge(data.challenge)
        setLoadedLocale(locale)
      } catch (err) {
        if (controller.signal.aborted) return

        setChallengeLoadError(
          getLocalizedErrorKey(err, 'errors.challengeLoadError'),
        )
      } finally {
        if (!controller.signal.aborted) setPageLoading(false)
      }
    }

    void loadChallenge()

    return () => controller.abort()
  }, [challengeId, router, locale])

  /*
   * 지도에서 선택한 Mission 위치 저장
   */
  function handleLocationChange(newLatitude: number, newLongitude: number) {
    setLatitude(newLatitude)

    setLongitude(newLongitude)
  }

  /*
   * 인증 반경 변경
   */
  function handleRadiusChange(value: number) {
    /*
     * 백엔드 DTO와 동일하게
     * 10m ~ 1000m 범위로 제한
     */
    const normalizedRadius = Math.min(1000, Math.max(10, value))

    setVerificationRadius(normalizedRadius)
  }

  /*
   * Mission 생성 요청
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading || createdMission || !challengeReady) {
      return
    }

    if (!challengeId) {
      setError('errors.invalidChallenge')

      return
    }

    if (!title.trim()) {
      setError('errors.titleRequired')

      return
    }

    if (latitude === null || longitude === null) {
      setError('errors.locationRequired')

      return
    }

    const requiresQr =
      verificationMode === 'LOCATION_AND_QR' ||
      verificationMode === 'LOCATION_OR_QR'

    if (requiresQr && !qrLocationNote.trim()) {
      setError('errors.qrLocationRequired')

      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    setLoading(true)

    setError('')

    /*
     * Mission 생성 API는
     * multipart/form-data를 사용한다.
     *
     * Mission 정보, 대표사진,
     * 대표사진 초점 좌표를 하나의 요청으로 전송한다.
     */
    try {
      const formData = new FormData()

      formData.append('title', title.trim())

      if (description.trim()) {
        formData.append('description', description.trim())
      }

      if (address.trim()) {
        formData.append('address', address.trim())
      }

      /*
       * FormData는 숫자를 문자열로 전송한다.
       *
       * Backend CreateMissionDto의
       * @Type(() => Number) + ValidationPipe transform:true가
       * 실제 number로 변환한다.
       */
      formData.append('latitude', String(latitude))

      formData.append('longitude', String(longitude))

      formData.append('verificationRadius', String(verificationRadius))

      formData.append('verificationMode', verificationMode)

      if (requiresQr && qrLocationNote.trim()) {
        formData.append('qrLocationNote', qrLocationNote.trim())
      }

      /*
       * 대표사진은 선택사항이다.
       *
       * 사진이 선택된 경우에만
       * 사진 파일과 초점 X/Y를 함께 전송한다.
       */
      if (photoFile) {
        formData.append('photoImage', photoFile)

        formData.append('photoPositionX', String(photoPositionX))

        formData.append('photoPositionY', String(photoPositionY))
      }

      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}/missions`,
        {
          method: 'POST',

          /*
           * multipart/form-data 요청에서는
           * Content-Type을 직접 지정하면 안 된다.
           *
           * 브라우저가 FormData boundary가 포함된
           * Content-Type을 자동으로 설정한다.
           */
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          body: formData,
        },
      )

      if (response.status === 401) {
        handleUnauthorized()

        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        const message = Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message

        throw localizedApiError(message, 'errors.createFailed')
      }

      if (!data?.mission) {
        throw new LocalizedApiError('errors.createFailed')
      }

      /*
       * Mission + 대표사진 저장까지 Backend에서 모두 성공한 뒤에만
       * 여기까지 도달한다.
       *
       * 사진 업로드 실패 시 Backend가 방금 생성한 Mission도
       * 정리하므로 Frontend에서 별도 재시도 API를 호출하지 않는다.
       */
      const mission: CreatedMission = {
        id: data.mission.id,

        title: data.mission.title,

        verificationMode: data.mission.verificationMode,

        hasPhotoImage: Boolean(data.mission.hasPhotoImage),
      }

      setCreatedMission(mission)

      /*
       * QR을 사용하는 Mission이면
       * Backend에서 전달받은 qrPath를 실제 QR 이미지로 만든다.
       */
      if (data.qrPath) {
        const absoluteQrUrl = `${window.location.origin}${data.qrPath}`

        setQrPath(absoluteQrUrl)

        try {
          const generatedQrImage = await QRCode.toDataURL(absoluteQrUrl, {
            width: 320,

            margin: 2,

            errorCorrectionLevel: 'M',
          })

          setQrImageUrl(generatedQrImage)
        } catch (qrError) {
          /*
           * QR 이미지 생성에 실패해도
           * Mission 자체와 QR 토큰 생성은 성공한 상태다.
           *
           * 사용자가 아래 QR 연결 주소를 확인할 수 있도록
           * 생성 완료 화면은 그대로 유지한다.
           */
          console.error('QR image generation failed:', qrError)
        }
      }
    } catch (err) {
      setError(getLocalizedErrorKey(err, 'errors.createError'))
    } finally {
      setLoading(false)
    }
  }

  /*
   * 페이지 로딩 화면
   */
  if (pageLoading) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <p role="status" className="font-semibold text-slate-500">
          {t('loading')}
        </p>
      </main>
    )
  }

  /*
   * Challenge 조회 실패 화면
   */
  if (challengeLoadError && !challenge) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <div
          role="alert"
          className="w-full max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-bold text-slate-900">
            {t('accessDenied')}
          </h1>

          <p className="mt-3 text-red-600">{t(challengeLoadError)}</p>

          <Link
            href="/institution/challenges"
            className="mt-6 inline-block font-bold text-sky-600"
          >
            ← {detailT('backList')}
          </Link>
        </div>
      </main>
    )
  }

  /*
   * Mission 생성 완료 화면.
   *
   * 현재는 Mission 기본정보 + 대표사진 + 대표사진 초점 위치가
   * 하나의 요청으로 처리되므로
   * 여기까지 왔다면 Backend 저장이 완료된 상태다.
   */
  if (createdMission) {
    return (
      <main className="flex flex-1 justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-2xl">
          <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
            <div className="text-5xl" aria-hidden="true">
              ✅
            </div>

            <h1 className="mt-5 text-2xl font-bold text-slate-900">
              {t('success.title')}
            </h1>

            <p className="mt-2 text-slate-600">{createdMission.title}</p>

            {qrPath && (
              <>
                {qrImageUrl ? (
                  <div className="mx-auto mt-8 max-w-sm rounded-3xl border border-slate-200 bg-white p-6">
                    <img
                      src={qrImageUrl}
                      alt={t('success.qrImageAlt')}
                      className="mx-auto h-auto w-full"
                    />
                  </div>
                ) : (
                  <p className="mt-6 text-sm text-amber-700">
                    {loading
                      ? detailT('qr.loading')
                      : t('success.qrImageFailed')}
                  </p>
                )}

                <div className="mt-6 rounded-2xl bg-amber-50 p-5 text-left">
                  <p className="font-bold text-amber-800">
                    {t('success.qrTitle')}
                  </p>

                  <p className="mt-2 text-sm leading-6 text-amber-700">
                    {t('success.qrNotice')}
                  </p>
                </div>

                <div className="mt-6 rounded-xl bg-slate-50 p-4 text-left">
                  <p className="text-xs font-bold text-slate-400">
                    {detailT('qr.url')}
                  </p>

                  <p className="mt-2 break-all text-sm text-slate-600">
                    {qrPath}
                  </p>
                </div>
              </>
            )}

            {createdMission.hasPhotoImage && (
              <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-left">
                <p className="font-bold text-emerald-800">
                  {detailT('photo.title')}
                </p>

                <p className="mt-2 text-sm text-emerald-700">
                  {t('success.photoSaved')}
                </p>

                {photoPreviewUrl && (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-emerald-200 bg-white">
                    <div className="relative aspect-video w-full overflow-hidden">
                      <img
                        src={photoPreviewUrl}
                        alt={t('photo.savedPreviewAlt')}
                        className="h-full w-full object-cover"
                        style={{
                          objectPosition: `${photoPositionX}% ${photoPositionY}%`,
                        }}
                      />
                    </div>

                    <div className="border-t border-emerald-100 px-4 py-3 text-xs text-emerald-700">
                      {t('photo.savedFocusPosition', {
                        x: formatPercent(photoPositionX),

                        y: formatPercent(photoPositionY),
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            <Link
              href={`/institution/challenges/${challengeId}`}
              className="mt-8 inline-block rounded-xl bg-sky-600 px-6 py-3 font-bold text-white transition hover:bg-sky-700"
            >
              {detailT('backList')}
            </Link>
          </div>
        </div>
      </main>
    )
  }

  if (!challenge) {
    return null
  }

  const requiresQr =
    verificationMode === 'LOCATION_AND_QR' ||
    verificationMode === 'LOCATION_OR_QR'

  return (
    <main className="flex flex-1 justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-7xl">
        <Link
          href={`/institution/challenges/${challengeId}`}
          className="text-sm font-bold text-slate-500 hover:text-slate-800"
        >
          ←{' '}
          {challengeReady
            ? challenge.title
            : challengeLoadError
              ? detailT('backList')
              : t('loading')}
        </Link>

        <div className="mt-6">
          <p className="text-sm font-bold tracking-widest text-sky-600">
            {t('eyebrow')}
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {t('title')}
          </h1>

          <p className="mt-2 text-slate-600">{t('description')}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-8 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
        >
          {/* 왼쪽: Mission 정보 */}
          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              {t('fields.sectionTitle')}
            </h2>

            <p className="mt-4 rounded-xl bg-sky-50 p-4 text-sm leading-6 text-sky-700">
              {originalContentNotice}
            </p>

            {challengeLoadError && (
              <p
                role="alert"
                className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700"
              >
                {t(challengeLoadError)}
              </p>
            )}

            {/* 제목 */}
            <div className="mt-6">
              <label
                htmlFor="mission-title"
                className="text-sm font-bold text-slate-800"
              >
                {t('fields.title')}

                <span className="ml-1 text-red-500">*</span>
              </label>

              <input
                id="mission-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                minLength={2}
                maxLength={100}
                placeholder={t('fields.titlePlaceholder')}
                className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500"
                required
              />
            </div>

            {/* 설명 */}
            <div className="mt-5">
              <label
                htmlFor="mission-description"
                className="text-sm font-bold text-slate-800"
              >
                {t('fields.description')}
              </label>

              <textarea
                id="mission-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={4}
                maxLength={2000}
                placeholder={t('fields.descriptionPlaceholder')}
                className="mt-2 w-full resize-none rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500"
              />
            </div>

            {/* 주소 */}
            <div className="mt-5">
              <label
                htmlFor="mission-address"
                className="text-sm font-bold text-slate-800"
              >
                {t('fields.address')}
              </label>

              <input
                id="mission-address"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                maxLength={200}
                placeholder={t('fields.addressPlaceholder')}
                className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500"
              />

              <p className="mt-2 text-xs text-slate-400">
                {t('fields.addressHint')}
              </p>
            </div>

            {/* Mission 관광지 대표사진 (선택) */}
            <div className="mt-7 border-t border-slate-100 pt-6">
              <label
                htmlFor="mission-photo"
                className="text-sm font-bold text-slate-800"
              >
                {t('photo.title')}
              </label>

              <p className="mt-2 text-xs text-slate-500">
                {t('photo.description')}
              </p>

              <input
                id="mission-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="mt-3 block w-full text-sm text-slate-700 file:mr-4 file:rounded-xl file:border-0 file:bg-sky-50 file:px-4 file:py-2 file:font-bold file:text-sky-700"
              />

              {photoPreviewUrl && (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-semibold text-sky-700">
                    {t('photo.focusHint')}
                  </p>

                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={t('photo.focusAriaLabel')}
                    onClick={handlePhotoFocusClick}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()

                        resetPhotoFocus()
                      }
                    }}
                    className="relative aspect-video w-full cursor-crosshair overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 outline-none ring-sky-400 focus:ring-2"
                  >
                    <img
                      src={photoPreviewUrl}
                      alt={t('photo.previewAlt')}
                      className="h-full w-full select-none object-cover"
                      draggable={false}
                      style={{
                        objectPosition: `${photoPositionX}% ${photoPositionY}%`,
                      }}
                    />

                    <div
                      className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-500 shadow-lg"
                      style={{
                        left: `${photoPositionX}%`,

                        top: `${photoPositionY}%`,
                      }}
                    >
                      <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {photoFile?.name}
                      </p>

                      <p className="mt-1 text-xs font-semibold text-slate-600">
                        {t('photo.focusPosition', {
                          x: formatPercent(photoPositionX),

                          y: formatPercent(photoPositionY),
                        })}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={resetPhotoFocus}
                      className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
                    >
                      {newChallengeT('cover.resetFocus')}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setPhotoFile(null)

                      setPhotoPositionX(50)

                      setPhotoPositionY(50)

                      setError('')
                    }}
                    className="mt-3 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {t('photo.cancel')}
                  </button>
                </div>
              )}
            </div>

            {/* 인증 방식 */}
            <div className="mt-7 border-t border-slate-100 pt-6">
              <p className="text-sm font-bold text-slate-800">
                {detailT('mission.verificationMode')}
              </p>

              <div
                role="group"
                aria-label={detailT('mission.verificationMode')}
                className="mt-3 space-y-3"
              >
                {VERIFICATION_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="flex cursor-pointer gap-3 rounded-2xl border border-slate-200 p-4 transition hover:border-sky-300"
                  >
                    <input
                      type="radio"
                      name="verificationMode"
                      value={option.value}
                      checked={verificationMode === option.value}
                      onChange={() => setVerificationMode(option.value)}
                      className="mt-1"
                    />

                    <div>
                      <p className="font-bold text-slate-900">
                        {detailT(`verification.${option.value}`)}
                      </p>

                      <p className="mt-1 text-sm leading-6 text-slate-500">
                        {t(option.description)}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* 인증 반경 */}
            <div className="mt-7 border-t border-slate-100 pt-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {t('verification.radiusTitle')}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {t('verification.radiusRange', {
                      min: formatDistance(10),

                      max: formatDistance(1000),
                    })}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={verificationRadius}
                    aria-label={t('verification.radiusTitle')}
                    onChange={(event) =>
                      handleRadiusChange(Number(event.target.value))
                    }
                    className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-right font-bold text-slate-900"
                  />

                  <span className="font-bold text-slate-500">m</span>
                </div>
              </div>

              <input
                type="range"
                min={10}
                max={1000}
                step={10}
                value={verificationRadius}
                aria-label={t('verification.radiusTitle')}
                onChange={(event) =>
                  handleRadiusChange(Number(event.target.value))
                }
                className="mt-4 w-full"
              />

              <p className="mt-2 text-xs text-slate-400">
                {t('verification.radiusHint')}
              </p>
            </div>

            {/* QR 설치 위치 */}
            {requiresQr && (
              <div className="mt-7 border-t border-slate-100 pt-6">
                <label
                  htmlFor="qr-location-note"
                  className="text-sm font-bold text-slate-800"
                >
                  {detailT('qr.location')}

                  <span className="ml-1 text-red-500">*</span>
                </label>

                <textarea
                  id="qr-location-note"
                  value={qrLocationNote}
                  onChange={(event) => setQrLocationNote(event.target.value)}
                  maxLength={300}
                  rows={3}
                  placeholder={t('verification.qrLocationPlaceholder')}
                  className="mt-2 w-full resize-none rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500"
                  required
                />

                <p className="mt-2 text-xs text-slate-400">
                  {t('verification.qrLocationHint')}
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700"
              >
                {t(error)}
              </div>
            )}

            <div className="mt-8 flex justify-end gap-3">
              <Link
                href={`/institution/challenges/${challengeId}`}
                className="rounded-xl border border-slate-300 px-5 py-3 font-bold text-slate-700 transition hover:bg-slate-50"
              >
                {newChallengeT('actions.cancel')}
              </Link>

              <button
                type="submit"
                disabled={loading || !challengeReady}
                className="rounded-xl bg-sky-600 px-6 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {loading ? t('actions.saving') : t('actions.save')}
              </button>
            </div>
          </div>

          {/* 오른쪽: 지도 */}
          <div className="lg:sticky lg:top-24">
            <div className="mb-3">
              <h2 className="text-xl font-bold text-slate-900">
                {t('map.title')}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {t('map.description')}
              </p>
            </div>

            <MissionLocationMap
              latitude={latitude}
              longitude={longitude}
              radius={verificationRadius}
              onLocationChange={handleLocationChange}
            />

            {latitude !== null && longitude !== null && (
              <div className="mt-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-400">
                      {t('map.availableRange')}
                    </p>

                    <p className="mt-1 text-lg font-bold text-sky-700">
                      {t('map.centerRadius', {
                        radius: formatDistance(verificationRadius),
                      })}
                    </p>
                  </div>

                  <span className="rounded-full bg-sky-100 px-4 py-2 text-sm font-bold text-sky-700">
                    GPS
                  </span>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </main>
  )
}
