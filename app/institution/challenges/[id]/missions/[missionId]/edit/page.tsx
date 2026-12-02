'use client'

import Link from 'next/link'
import QRCode from 'qrcode'
import {
  ChangeEvent,
  FormEvent,
  MouseEvent as ReactMouseEvent,
  useEffect,
  useState,
  useRef,
} from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useTranslations, useFormatter, useLocale } from 'next-intl'

import MissionLocationMap from '../../../../../../components/mission-location-map'
import { API_BASE_URL } from '../../../../../../lib/api'

type VerificationMode = 'LOCATION_ONLY' | 'LOCATION_AND_QR' | 'LOCATION_OR_QR'

type ChallengeStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED' | 'ARCHIVED'

type Challenge = {
  id: number
  title: string
  status: ChallengeStatus
}

type Mission = {
  id: number
  title: string
  description: string | null
  address: string | null
  latitude: number
  longitude: number
  verificationRadius: number
  verificationMode: VerificationMode
  qrLocationNote: string | null
  qrActive: boolean
  qrAvailable: boolean
  photoPositionX: number
  photoPositionY: number
  sortOrder: number
  challengeId: number
  createdAt: string
  updatedAt: string
}

type UpdatedMission = {
  id: number
  title: string
  verificationMode: VerificationMode
}

const TRANSLATION_FIELDS = [
  'title',
  'description',
  'address',
  'qrLocationNote',
] as const
type TranslationField = (typeof TRANSLATION_FIELDS)[number]
type TranslationDraft = Record<TranslationField, string>
type ForeignLocale = 'en' | 'ja' | 'zh-CN'

const TRANSLATION_COPY = {
  ko: {
    unsaved: '저장하지 않은 번역이 있습니다. 해당 언어로 돌아가 저장해주세요.',
    hint: '한국어 원본을 수정합니다. 사진, 위치 및 인증 설정은 모든 언어에 공통 적용됩니다.',
    save: '번역 저장',
    common: '공통 설정 저장',
    loading: '번역을 불러오는 중입니다.',
    failed: '번역 조회 또는 저장에 실패했습니다. 다시 불러와 확인해주세요.',
    saved: '번역이 저장되었습니다.',
    retry: '다시 불러오기',
    missing: '미번역 (비워두면 원본 표시)',
    foreign:
      '선택한 언어의 번역만 수정합니다. 공통 설정은 아래 버튼으로 별도 저장합니다.',
    qr: '한국어 화면에서 QR 설치 위치 원본을 먼저 입력하고 저장해주세요.',
    leave: '저장하지 않은 번역이 있습니다. 페이지를 나가시겠습니까?',
  },
  en: {
    unsaved:
      'Save the unsaved translation in its language before saving shared settings.',
    hint: 'Edit the Korean original. Photos, location and verification settings apply to all languages.',
    save: 'Save translation',
    common: 'Save shared settings',
    loading: 'Loading translations...',
    failed: 'Could not load or save translations. Reload to verify.',
    saved: 'Translation saved.',
    retry: 'Reload',
    missing: 'Not translated (original shown when empty)',
    foreign:
      'Edit only the selected language. Save shared settings separately below.',
    qr: 'First enter and save the original QR location in Korean.',
    leave: 'You have unsaved translations. Leave this page?',
  },
  ja: {
    unsaved: '未保存の翻訳があります。該当言語に戻って保存してください。',
    hint: '韓国語の原文を編集します。写真、位置、認証設定は全言語共通です。',
    save: '翻訳を保存',
    common: '共通設定を保存',
    loading: '翻訳を読み込み中です。',
    failed:
      '翻訳の取得または保存に失敗しました。再読み込みして確認してください。',
    saved: '翻訳を保存しました。',
    retry: '再読み込み',
    missing: '未翻訳（空欄の場合は原文を表示）',
    foreign:
      '選択した言語の翻訳のみ編集します。共通設定は下のボタンで別途保存してください。',
    qr: '韓国語画面でQR設置場所の原文を入力して保存してください。',
    leave: '未保存の翻訳があります。このページを離れますか？',
  },
  'zh-CN': {
    unsaved: '存在未保存的翻译，请返回对应语言并保存。',
    hint: '编辑韩语原文。照片、位置及认证设置适用于所有语言。',
    save: '保存翻译',
    common: '保存共用设置',
    loading: '正在加载翻译。',
    failed: '无法加载或保存翻译，请重新加载确认。',
    saved: '翻译已保存。',
    retry: '重新加载',
    missing: '未翻译（留空时显示原文）',
    foreign: '仅编辑当前语言的翻译。请使用下方按钮单独保存共用设置。',
    qr: '请先在韩语页面填写并保存二维码设置位置原文。',
    leave: '存在未保存的翻译，是否离开？',
  },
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

/*
 * 번역 키를 저장하는 오류 클래스.
 *
 * 서버 오류 원문은 개발자 콘솔에서 확인하고,
 * 사용자 화면에서는 현재 언어에 맞는 문구를 표시한다.
 */
class LocalizedApiError extends Error {
  constructor(public readonly key: string) {
    super(key)

    this.name = 'LocalizedApiError'
  }
}

function localizedApiError(message: unknown, key: string) {
  console.error('Mission edit API error:', message)

  return new LocalizedApiError(key)
}

function getLocalizedErrorKey(error: unknown, fallback: string) {
  if (error instanceof LocalizedApiError) {
    return error.key
  }

  console.error('Mission edit error:', error)

  return fallback
}

function requiresQr(mode: VerificationMode) {
  return mode === 'LOCATION_AND_QR' || mode === 'LOCATION_OR_QR'
}

export default function EditMissionPage() {
  const t = useTranslations('EditMission')

  const newMissionT = useTranslations('NewMission')

  const newChallengeT = useTranslations('NewChallenge')

  const detailT = useTranslations('InstitutionChallengeDetail')

  const mapT = useTranslations('MissionLocationMap')

  const allT = useTranslations()

  const format = useFormatter()
  const locale = useLocale()
  const foreignLocale: ForeignLocale | null =
    locale === 'en' || locale === 'ja' || locale === 'zh-CN' ? locale : null
  const copy =
    TRANSLATION_COPY[locale as keyof typeof TRANSLATION_COPY] ??
    TRANSLATION_COPY.ko

  const router = useRouter()

  const params = useParams()

  const challengeId = Array.isArray(params.id) ? params.id[0] : params.id

  const missionId = Array.isArray(params.missionId)
    ? params.missionId[0]
    : params.missionId

  const [challenge, setChallenge] = useState<Challenge | null>(null)

  // 뒤로가기 버튼에 표시할 언어별 Challenge 제목
  const [localizedChallengeTitle, setLocalizedChallengeTitle] = useState<{
    challengeId: string
    locale: string
    title: string
  } | null>(null)

  useEffect(() => {
    if (!challengeId || !foreignLocale) return

    const controller = new AbortController()
    const accessToken = sessionStorage.getItem('accessToken')
    if (!accessToken) return

    async function loadLocalizedChallengeTitle() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/challenges/institution/${challengeId}?locale=${encodeURIComponent(locale)}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            cache: 'no-store',
            signal: controller.signal,
          },
        )

        if (controller.signal.aborted || !response.ok) return

        const data = await response.json()

        if (
          controller.signal.aborted ||
          data?.challenge?.id !== Number(challengeId) ||
          typeof data.challenge.title !== 'string' ||
          !data.challenge.title.trim()
        )
          return

        setLocalizedChallengeTitle({
          challengeId: String(challengeId),
          locale,
          title: data.challenge.title,
        })
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn('Challenge title translation load failed', err)
        }
      }
    }

    void loadLocalizedChallengeTitle()
    return () => controller.abort()
  }, [challengeId, locale, foreignLocale])

  const backChallengeTitle =
    foreignLocale &&
    localizedChallengeTitle?.challengeId === String(challengeId) &&
    localizedChallengeTitle.locale === locale
      ? localizedChallengeTitle.title
      : (challenge?.title ?? '')

  const [mission, setMission] = useState<Mission | null>(null)

  const [title, setTitle] = useState('')

  const [description, setDescription] = useState('')

  const [address, setAddress] = useState('')

  const [latitude, setLatitude] = useState<number | null>(null)

  const [longitude, setLongitude] = useState<number | null>(null)

  const [verificationRadius, setVerificationRadius] = useState(100)

  const [verificationMode, setVerificationMode] =
    useState<VerificationMode>('LOCATION_AND_QR')

  const [originalVerificationMode, setOriginalVerificationMode] =
    useState<VerificationMode>('LOCATION_AND_QR')

  const [qrLocationNote, setQrLocationNote] = useState('')

  const [sortOrder, setSortOrder] = useState(0)
  const [saving, setSaving] = useState(false)
  const [savedTranslations, setSavedTranslations] = useState<
    Partial<Record<ForeignLocale, TranslationDraft>>
  >({})
  const [translationDrafts, setTranslationDrafts] = useState<
    Partial<Record<ForeignLocale, TranslationDraft>>
  >({})
  const [translationLoading, setTranslationLoading] = useState(false)
  const [translationSaving, setTranslationSaving] = useState(false)
  const [translationError, setTranslationError] = useState(false)
  const [translationSaved, setTranslationSaved] = useState(false)
  const [translationReloadKey, setTranslationReloadKey] = useState(0)
  const translationLock = useRef(false)
  const [commonQrError, setCommonQrError] = useState(false)
  const activeDraft = foreignLocale
    ? translationDrafts[foreignLocale]
    : undefined
  const activeSaved = foreignLocale
    ? savedTranslations[foreignLocale]
    : undefined
  const translationDirty = (['en', 'ja', 'zh-CN'] as const).some((lang) =>
    TRANSLATION_FIELDS.some(
      (field) =>
        (translationDrafts[lang]?.[field] ?? '').trim() !==
        (savedTranslations[lang]?.[field] ?? '').trim(),
    ),
  )
  const activeDirty =
    !!activeDraft &&
    !!activeSaved &&
    TRANSLATION_FIELDS.some(
      (field) => activeDraft[field].trim() !== activeSaved[field].trim(),
    )
  const translationDisabled =
    translationLoading ||
    translationSaving ||
    translationError ||
    !activeDraft ||
    saving

  function editTranslation(field: TranslationField, value: string) {
    if (!foreignLocale || translationDisabled) return
    const lang = foreignLocale
    setTranslationDrafts((previous) => {
      const draft = previous[lang]
      return draft
        ? { ...previous, [lang]: { ...draft, [field]: value } }
        : previous
    })
    setTranslationSaved(false)
  }

  useEffect(() => {
    if (!translationDirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [translationDirty])

  useEffect(() => {
    if (!missionId || !challengeId) return
    const controller = new AbortController()
    async function loadTranslations() {
      setTranslationLoading(true)
      setTranslationError(false)
      setTranslationSaved(false)
      try {
        const token = sessionStorage.getItem('accessToken')
        if (!token) {
          router.replace('/login')
          return
        }
        const response = await fetch(
          `${API_BASE_URL}/missions/${missionId}/translations`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
            signal: controller.signal,
          },
        )
        if (controller.signal.aborted) return
        if (response.status === 401) {
          handleUnauthorized()
          return
        }
        if (!response.ok) throw new Error('Translation load failed')
        const data = await response.json()
        if (controller.signal.aborted) return
        if (
          data.missionId !== Number(missionId) ||
          data.challengeId !== Number(challengeId) ||
          !Array.isArray(data.translations)
        )
          throw new Error('Invalid translation response')
        const next: Partial<Record<ForeignLocale, TranslationDraft>> = {}
        for (const lang of ['en', 'ja', 'zh-CN'] as const) {
          const records = data.translations.filter(
            (item: { locale?: string }) => item?.locale === lang,
          )
          if (records.length !== 1)
            throw new Error('Invalid translation language')
          const draft = {} as TranslationDraft
          for (const field of TRANSLATION_FIELDS) {
            const value = records[0]?.[field]?.value
            if (value !== null && typeof value !== 'string')
              throw new Error('Invalid translation field')
            draft[field] = value ?? ''
          }
          next[lang] = draft
        }
        setSavedTranslations(next)
        setTranslationDrafts(next)
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn('Mission translation load failed', err)
          setTranslationError(true)
        }
      } finally {
        if (!controller.signal.aborted) setTranslationLoading(false)
      }
    }
    void loadTranslations()
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeId, missionId, router, translationReloadKey])

  async function saveTranslation() {
    if (
      !foreignLocale ||
      !activeDraft ||
      !activeSaved ||
      !activeDirty ||
      translationDisabled ||
      translationLock.current ||
      !challenge ||
      !['DRAFT', 'PAUSED'].includes(challenge.status)
    )
      return
    const lang = foreignLocale
    const body: Partial<Record<TranslationField, string | null>> = {}
    for (const field of TRANSLATION_FIELDS) {
      if (activeDraft[field].trim() !== activeSaved[field].trim())
        body[field] = activeDraft[field].trim() || null
    }
    const token = sessionStorage.getItem('accessToken')
    if (!token) {
      router.replace('/login')
      return
    }
    translationLock.current = true
    setTranslationSaving(true)
    setTranslationSaved(false)
    try {
      const response = await fetch(
        `${API_BASE_URL}/missions/${missionId}/translations/${encodeURIComponent(lang)}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      )
      if (response.status === 401) {
        handleUnauthorized()
        return
      }
      if (!response.ok) throw new Error('Translation save failed')
      const data = await response.json()
      if (
        data.missionId !== Number(missionId) ||
        data.challengeId !== Number(challengeId) ||
        data.translation?.locale !== lang
      )
        throw new Error('Invalid saved translation')
      const saved = {} as TranslationDraft
      for (const field of TRANSLATION_FIELDS) {
        const value = data.translation[field]?.value
        if (value !== null && typeof value !== 'string')
          throw new Error('Invalid saved field')
        saved[field] = value ?? ''
      }
      setSavedTranslations((previous) => ({ ...previous, [lang]: saved }))
      setTranslationDrafts((previous) => ({ ...previous, [lang]: saved }))
      setTranslationSaved(true)
    } catch (err) {
      console.warn('Mission translation save failed', err)
      setTranslationError(true)
    } finally {
      translationLock.current = false
      setTranslationSaving(false)
    }
  }

  const [pageLoading, setPageLoading] = useState(true)

  /*
   * 오류 문자열 대신 전체 번역 키를 저장한다.
   *
   * EditMission과 NewMission 번역 항목을
   * 함께 재사용할 수 있다.
   */
  const [error, setError] = useState('')

  const [updatedMission, setUpdatedMission] = useState<UpdatedMission | null>(
    null,
  )

  const [qrImageUrl, setQrImageUrl] = useState('')

  const [qrPath, setQrPath] = useState('')

  /*
   * Mission 관광지 대표사진 상태
   */
  const [hasPhotoImage, setHasPhotoImage] = useState(false)

  const [currentPhotoUrl, setCurrentPhotoUrl] = useState('')

  const [photoFile, setPhotoFile] = useState<File | null>(null)

  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('')

  const [photoSaving, setPhotoSaving] = useState(false)

  const [photoDeleting, setPhotoDeleting] = useState(false)

  const [photoError, setPhotoError] = useState('')

  const [photoMessage, setPhotoMessage] = useState('')

  /*
   * 관광지 대표사진 초점 위치
   */
  const [photoPositionX, setPhotoPositionX] = useState(50)

  const [photoPositionY, setPhotoPositionY] = useState(50)

  /*
   * 서버에 마지막으로 저장된 초점 위치.
   *
   * 새 사진 선택을 취소했을 때
   * 기존 사진의 초점으로 되돌리기 위해 사용한다.
   */
  const [savedPhotoPositionX, setSavedPhotoPositionX] = useState(50)

  const [savedPhotoPositionY, setSavedPhotoPositionY] = useState(50)

  const [photoPositionSaving, setPhotoPositionSaving] = useState(false)

  /*
   * 현재 언어에 맞는 백분율 표시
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
   * 현재 수정 중인 초점 위치 표시
   */
  function formatFocusPosition() {
    return newMissionT('photo.focusPosition', {
      x: formatPercent(photoPositionX),
      y: formatPercent(photoPositionY),
    })
  }

  /*
   * 새 대표사진을 선택했을 때
   * 로컬 미리보기 URL 생성
   */
  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl('')

      return
    }

    const url = URL.createObjectURL(photoFile)

    setPhotoPreviewUrl(url)

    return () => {
      URL.revokeObjectURL(url)
    }
  }, [photoFile])

  /*
   * 세션 인증 만료 처리
   */
  function handleUnauthorized() {
    sessionStorage.removeItem('accessToken')

    sessionStorage.removeItem('user')

    router.replace('/login')
  }

  /*
   * 현재 Mission 대표사진 조회
   *
   * 사진이 등록되어 있지 않은 경우의 404는
   * 정상적인 "사진 없음" 상태로 처리한다.
   */
  async function loadCurrentPhoto(
    targetMissionId: string,
    accessToken: string,
  ) {
    try {
      const response = await fetch(
        `${API_BASE_URL}/missions/${targetMissionId}/photo`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      if (response.status === 404) {
        setHasPhotoImage(false)

        setCurrentPhotoUrl('')

        setPhotoPositionX(50)

        setPhotoPositionY(50)

        setSavedPhotoPositionX(50)

        setSavedPhotoPositionY(50)

        return
      }

      if (response.status === 401) {
        handleUnauthorized()

        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        const message = Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message

        throw localizedApiError(message, 'EditMission.errors.photoLoadFailed')
      }

      setHasPhotoImage(Boolean(data?.mission?.hasPhotoImage))

      setCurrentPhotoUrl(
        typeof data?.mission?.photoImageUrl === 'string'
          ? data.mission.photoImageUrl
          : '',
      )

      const loadedPhotoPositionX =
        typeof data?.mission?.photoPositionX === 'number'
          ? data.mission.photoPositionX
          : 50

      const loadedPhotoPositionY =
        typeof data?.mission?.photoPositionY === 'number'
          ? data.mission.photoPositionY
          : 50

      setPhotoPositionX(loadedPhotoPositionX)

      setPhotoPositionY(loadedPhotoPositionY)

      setSavedPhotoPositionX(loadedPhotoPositionX)

      setSavedPhotoPositionY(loadedPhotoPositionY)
    } catch (err) {
      setPhotoError(
        getLocalizedErrorKey(err, 'EditMission.errors.photoLoadError'),
      )
    }
  }

  /*
   * 현재 Challenge와 Mission 정보 조회
   */
  useEffect(() => {
    async function loadMission() {
      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken) {
        router.replace('/login')

        return
      }

      if (!challengeId || !missionId) {
        setError('EditMission.errors.invalidMission')

        setPageLoading(false)

        return
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/challenges/institution/${challengeId}`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
        )

        if (response.status === 401) {
          sessionStorage.removeItem('accessToken')

          sessionStorage.removeItem('user')

          router.replace('/login')

          return
        }

        const data = await response.json().catch(() => null)

        if (!response.ok) {
          const message = Array.isArray(data?.message)
            ? data.message.join(', ')
            : data?.message

          throw localizedApiError(
            message,
            'EditMission.errors.challengeLoadFailed',
          )
        }

        if (!data?.challenge) {
          throw new LocalizedApiError('EditMission.errors.challengeLoadFailed')
        }

        const loadedChallenge: Challenge = data.challenge

        const missions: Mission[] = Array.isArray(data.missions)
          ? data.missions
          : []

        const numericMissionId = Number(missionId)

        const loadedMission = missions.find(
          (item) => item.id === numericMissionId,
        )

        if (!loadedMission) {
          throw new LocalizedApiError('EditMission.errors.missionNotFound')
        }

        /*
         * Mission 수정은 DRAFT 및 PAUSED 상태에서만
         * 허용한다.
         */
        if (
          loadedChallenge.status !== 'DRAFT' &&
          loadedChallenge.status !== 'PAUSED'
        ) {
          throw new LocalizedApiError('EditMission.errors.missionLocked')
        }

        setChallenge(loadedChallenge)

        setMission(loadedMission)

        setTitle(loadedMission.title)

        setDescription(loadedMission.description ?? '')

        setAddress(loadedMission.address ?? '')

        setLatitude(loadedMission.latitude)

        setLongitude(loadedMission.longitude)

        setVerificationRadius(loadedMission.verificationRadius)

        setVerificationMode(loadedMission.verificationMode)

        setOriginalVerificationMode(loadedMission.verificationMode)

        setQrLocationNote(loadedMission.qrLocationNote ?? '')

        setSortOrder(loadedMission.sortOrder)

        /*
         * Mission 기본정보를 정상적으로 불러온 뒤
         * 대표사진을 별도 API로 조회한다.
         */
        await loadCurrentPhoto(missionId, accessToken)
      } catch (err) {
        setError(getLocalizedErrorKey(err, 'EditMission.errors.loadError'))
      } finally {
        setPageLoading(false)
      }
    }

    void loadMission()
  }, [challengeId, missionId, router])

  /*
   * 지도에서 선택한 위치 저장
   */
  function handleLocationChange(newLatitude: number, newLongitude: number) {
    setLatitude(newLatitude)

    setLongitude(newLongitude)
  }

  /*
   * GPS 인증 반경 변경
   *
   * 기존 10m ~ 1000m 범위 유지
   */
  function handleRadiusChange(value: number) {
    const normalizedRadius = Math.min(1000, Math.max(10, value))

    setVerificationRadius(normalizedRadius)
  }

  /*
   * 새 대표사진 선택
   *
   * 실제 최종 파일 검증은 Backend에서 다시 수행한다.
   */
  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    /*
     * 같은 파일을 다시 선택하는 경우에도
     * change 이벤트가 발생할 수 있도록 초기화한다.
     */
    event.target.value = ''

    setPhotoError('')

    setPhotoMessage('')

    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setPhotoFile(null)

      setPhotoPositionX(savedPhotoPositionX)

      setPhotoPositionY(savedPhotoPositionY)

      setPhotoError('NewMission.errors.invalidPhoto')

      return
    }

    if (file.size <= 0) {
      setPhotoFile(null)

      setPhotoPositionX(savedPhotoPositionX)

      setPhotoPositionY(savedPhotoPositionY)

      setPhotoError('NewMission.errors.emptyPhoto')

      return
    }

    if (file.size > MAX_PHOTO_SIZE) {
      setPhotoFile(null)

      setPhotoPositionX(savedPhotoPositionX)

      setPhotoPositionY(savedPhotoPositionY)

      setPhotoError('NewMission.errors.photoTooLarge')

      return
    }

    setPhotoFile(file)

    /*
     * 새 사진을 선택하면
     * 기존 사진 초점을 가져오지 않고 중앙에서 시작한다.
     */
    setPhotoPositionX(50)

    setPhotoPositionY(50)
  }

  /*
   * 사진에서 클릭한 위치를
   * 0 ~ 100% 좌표로 변환한다.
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

    setPhotoError('')

    setPhotoMessage('')
  }

  /*
   * 대표사진 초점 중앙 초기화
   */
  function resetPhotoFocus() {
    setPhotoPositionX(50)

    setPhotoPositionY(50)

    setPhotoError('')

    setPhotoMessage('')
  }

  /*
   * 새 사진 선택 취소
   *
   * 마지막으로 서버에 저장된 초점 위치 복원
   */
  function handleCancelPhotoSelection() {
    setPhotoFile(null)

    setPhotoPositionX(savedPhotoPositionX)

    setPhotoPositionY(savedPhotoPositionY)

    setPhotoError('')

    setPhotoMessage('')
  }

  /*
   * 기존 사진 파일은 그대로 두고
   * 초점 위치만 저장한다.
   */
  async function handleSavePhotoPosition() {
    if (!missionId) {
      setPhotoError('EditMission.errors.invalidMission')

      return
    }

    if (!hasPhotoImage) {
      setPhotoError('EditMission.errors.focusPhotoMissing')

      return
    }

    if (photoFile) {
      setPhotoError('EditMission.errors.focusNewPhoto')

      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    setPhotoPositionSaving(true)

    setPhotoError('')

    setPhotoMessage('')

    try {
      const response = await fetch(`${API_BASE_URL}/missions/${missionId}`, {
        method: 'PATCH',

        headers: {
          'Content-Type': 'application/json',

          Authorization: `Bearer ${accessToken}`,
        },

        body: JSON.stringify({
          photoPositionX,

          photoPositionY,
        }),
      })

      if (response.status === 401) {
        handleUnauthorized()

        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        const message = Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message

        throw localizedApiError(message, 'EditMission.errors.focusSaveFailed')
      }

      setSavedPhotoPositionX(photoPositionX)

      setSavedPhotoPositionY(photoPositionY)

      setPhotoMessage('EditMission.success.focusSaved')
    } catch (err) {
      setPhotoError(
        getLocalizedErrorKey(err, 'EditMission.errors.focusSaveError'),
      )
    } finally {
      setPhotoPositionSaving(false)
    }
  }

  /*
   * 대표사진 신규 등록 / 교체
   *
   * 사진을 먼저 저장하고,
   * 성공하면 선택한 초점 위치를 별도 PATCH로 저장한다.
   */
  async function handleSavePhoto() {
    if (!missionId) {
      setPhotoError('EditMission.errors.invalidMission')

      return
    }

    if (!photoFile) {
      setPhotoError('EditMission.errors.photoRequired')

      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    const wasReplacingPhoto = hasPhotoImage

    setPhotoSaving(true)

    setPhotoError('')

    setPhotoMessage('')

    try {
      const formData = new FormData()

      formData.append('photoImage', photoFile)

      /*
       * 1. 기존 대표사진 등록 / 교체
       */
      const response = await fetch(
        `${API_BASE_URL}/missions/${missionId}/photo`,
        {
          method: 'POST',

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

        throw localizedApiError(message, 'EditMission.errors.photoSaveFailed')
      }

      setHasPhotoImage(true)

      setCurrentPhotoUrl(
        typeof data?.mission?.photoImageUrl === 'string'
          ? data.mission.photoImageUrl
          : '',
      )

      /*
       * 여기까지 도달하면 대표사진 파일 자체는
       * 서버에 정상적으로 저장된 상태다.
       */
      setPhotoFile(null)

      /*
       * 2. 새 대표사진의 초점 위치 저장
       *
       * 초점 저장이 실패하더라도
       * 이미 저장된 대표사진을 다시 업로드하지 않는다.
       */
      try {
        const positionResponse = await fetch(
          `${API_BASE_URL}/missions/${missionId}`,
          {
            method: 'PATCH',

            headers: {
              'Content-Type': 'application/json',

              Authorization: `Bearer ${accessToken}`,
            },

            body: JSON.stringify({
              photoPositionX,

              photoPositionY,
            }),
          },
        )

        if (positionResponse.status === 401) {
          handleUnauthorized()

          return
        }

        const positionData = await positionResponse.json().catch(() => null)

        if (!positionResponse.ok) {
          const message = Array.isArray(positionData?.message)
            ? positionData.message.join(', ')
            : positionData?.message

          console.error('Mission photo focus save failed:', message)

          setPhotoError('EditMission.errors.photoPartialFailure')

          return
        }
      } catch (positionError) {
        console.error('Mission photo focus request failed:', positionError)

        setPhotoError('EditMission.errors.photoPartialFailure')

        return
      }

      setSavedPhotoPositionX(photoPositionX)

      setSavedPhotoPositionY(photoPositionY)

      setPhotoMessage(
        wasReplacingPhoto
          ? 'EditMission.success.photoReplaced'
          : 'EditMission.success.photoRegistered',
      )
    } catch (err) {
      setPhotoError(
        getLocalizedErrorKey(err, 'EditMission.errors.photoSaveError'),
      )
    } finally {
      setPhotoSaving(false)
    }
  }

  /*
   * 대표사진 삭제
   */
  async function handleDeletePhoto() {
    if (!missionId) {
      setPhotoError('EditMission.errors.invalidMission')

      return
    }

    if (!hasPhotoImage) {
      setPhotoError('EditMission.errors.photoMissing')

      return
    }

    const confirmed = window.confirm(t('confirm.deletePhoto'))

    if (!confirmed) {
      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    setPhotoDeleting(true)

    setPhotoError('')

    setPhotoMessage('')

    try {
      const response = await fetch(
        `${API_BASE_URL}/missions/${missionId}/photo`,
        {
          method: 'DELETE',

          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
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

        throw localizedApiError(message, 'EditMission.errors.photoDeleteFailed')
      }

      setHasPhotoImage(false)

      setCurrentPhotoUrl('')

      setPhotoFile(null)

      setPhotoPositionX(50)

      setPhotoPositionY(50)

      setSavedPhotoPositionX(50)

      setSavedPhotoPositionY(50)

      setPhotoMessage('EditMission.success.photoDeleted')
    } catch (err) {
      setPhotoError(
        getLocalizedErrorKey(err, 'EditMission.errors.photoDeleteError'),
      )
    } finally {
      setPhotoDeleting(false)
    }
  }

  /*
   * Mission 기본정보 수정
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (
      saving ||
      updatedMission ||
      translationSaving ||
      translationLock.current
    ) {
      return
    }

    if (!challengeId || !missionId) {
      setError('EditMission.errors.invalidMission')

      return
    }

    if (
      !challenge ||
      (challenge.status !== 'DRAFT' && challenge.status !== 'PAUSED')
    ) {
      setError('EditMission.errors.missionLocked')

      return
    }

    setCommonQrError(false)

    if (translationDirty) return

    if (!foreignLocale && !title.trim()) {
      setError('NewMission.errors.titleRequired')

      return
    }

    if (latitude === null || longitude === null) {
      setError('NewMission.errors.locationRequired')

      return
    }

    const nextRequiresQr = requiresQr(verificationMode)

    if (foreignLocale && nextRequiresQr && !mission?.qrLocationNote?.trim()) {
      setCommonQrError(true)
      return
    }

    if (!foreignLocale && nextRequiresQr && !qrLocationNote.trim()) {
      setError('NewMission.errors.qrLocationRequired')

      return
    }

    /*
     * QR 사용 방식에서 LOCATION_ONLY로 변경하는 경우
     *
     * 기존 QR이 완전히 무효화된다는 점을
     * 저장 전에 확인한다.
     */
    if (
      requiresQr(originalVerificationMode) &&
      verificationMode === 'LOCATION_ONLY'
    ) {
      const confirmed = window.confirm(t('confirm.invalidateQr'))

      if (!confirmed) {
        return
      }
    }

    /*
     * LOCATION_ONLY에서 QR 사용 방식으로 변경하는 경우
     *
     * 새로운 QR 자동 발급을 안내한다.
     */
    if (originalVerificationMode === 'LOCATION_ONLY' && nextRequiresQr) {
      const confirmed = window.confirm(t('confirm.issueQr'))

      if (!confirmed) {
        return
      }
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    setSaving(true)

    setError('')

    try {
      const body: {
        title?: string
        description?: string
        address?: string
        latitude: number
        longitude: number
        verificationRadius: number
        verificationMode: VerificationMode
        qrLocationNote?: string
        sortOrder: number
      } = {
        ...(!foreignLocale
          ? {
              title: title.trim(),
              description: description.trim(),
              address: address.trim(),
            }
          : {}),

        latitude,

        longitude,

        verificationRadius,

        verificationMode,

        sortOrder,
      }

      /*
       * QR 사용 방식일 때만
       * QR 설치 위치를 서버로 전달한다.
       */
      if (nextRequiresQr && !foreignLocale) {
        body.qrLocationNote = qrLocationNote.trim()
      }

      const response = await fetch(`${API_BASE_URL}/missions/${missionId}`, {
        method: 'PATCH',

        headers: {
          'Content-Type': 'application/json',

          Authorization: `Bearer ${accessToken}`,
        },

        body: JSON.stringify(body),
      })

      if (response.status === 401) {
        handleUnauthorized()

        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        const message = Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message

        throw localizedApiError(message, 'EditMission.errors.saveFailed')
      }

      /*
       * 새 QR이 발급된 경우에만
       * QR 발급 완료 화면을 표시한다.
       */
      if (data?.qrToken) {
        const missionQrPath =
          typeof data.qrPath === 'string' && data.qrPath
            ? data.qrPath
            : `/checkin/${data.qrToken}`

        const absoluteQrUrl = new URL(
          missionQrPath,
          window.location.origin,
        ).toString()

        /*
         * QR 이미지 생성보다 먼저
         * 실제 Mission 수정 성공 상태를 저장한다.
         */
        setUpdatedMission({
          id: data.mission.id,

          title: data.mission.title,

          verificationMode: data.mission.verificationMode,
        })

        setQrPath(absoluteQrUrl)

        /*
         * QR 이미지 생성에 실패하더라도
         * Mission 수정은 이미 성공한 상태다.
         *
         * QR 연결 주소를 확인할 수 있도록
         * 수정 완료 화면을 유지한다.
         */
        try {
          const generatedQrImage = await QRCode.toDataURL(absoluteQrUrl, {
            width: 320,

            margin: 2,

            errorCorrectionLevel: 'M',
          })

          setQrImageUrl(generatedQrImage)
        } catch (qrError) {
          console.error('Mission QR image generation failed:', qrError)
        }

        return
      }

      /*
       * 일반 Mission 수정 또는 기존 QR 유지의 경우
       * Challenge 상세 관리 화면으로 돌아간다.
       */
      router.push(`/institution/challenges/${challengeId}`)

      router.refresh()
    } catch (err) {
      setError(getLocalizedErrorKey(err, 'EditMission.errors.saveError'))
    } finally {
      setSaving(false)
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
   * Challenge 또는 Mission 조회 실패 화면
   */
  if (error && (!challenge || !mission)) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <div
          role="alert"
          className="w-full max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-bold text-slate-900">
            {t('accessDenied')}
          </h1>

          <p className="mt-3 text-red-600">{allT(error)}</p>

          <Link
            href={
              challengeId
                ? `/institution/challenges/${challengeId}`
                : '/institution/challenges'
            }
            className="mt-6 inline-block font-bold text-sky-600"
          >
            ← {detailT('backList')}
          </Link>
        </div>
      </main>
    )
  }

  /*
   * 새로운 QR이 발급된 Mission 수정 완료 화면
   */
  if (updatedMission) {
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

            <p className="mt-2 text-slate-600">{updatedMission.title}</p>

            <div className="mt-5 rounded-2xl bg-violet-50 p-5 text-left">
              <p className="font-bold text-violet-800">
                {t('success.qrTitle')}
              </p>

              <p className="mt-2 text-sm leading-6 text-violet-700">
                {t('success.qrDescription')}
              </p>
            </div>

            {qrImageUrl ? (
              <div className="mx-auto mt-8 max-w-sm rounded-3xl border border-slate-200 bg-white p-6">
                <img
                  src={qrImageUrl}
                  alt={newMissionT('success.qrImageAlt')}
                  className="mx-auto h-auto w-full"
                />
              </div>
            ) : (
              <p role="status" className="mt-6 text-sm text-amber-700">
                {saving
                  ? detailT('qr.loading')
                  : newMissionT('success.qrImageFailed')}
              </p>
            )}

            {qrPath && (
              <div className="mt-6 rounded-xl bg-slate-50 p-4 text-left">
                <p className="text-xs font-bold text-slate-400">
                  {detailT('qr.url')}
                </p>

                <p className="mt-2 break-all text-sm text-slate-600">
                  {qrPath}
                </p>
              </div>
            )}

            <Link
              href={`/institution/challenges/${challengeId}`}
              onClick={(event) => {
                if (
                  translationSaving ||
                  (translationDirty && !window.confirm(copy.leave))
                )
                  event.preventDefault()
              }}
              className="mt-8 inline-block rounded-xl bg-sky-600 px-6 py-3 font-bold text-white transition hover:bg-sky-700"
            >
              {detailT('backList')}
            </Link>
          </div>
        </div>
      </main>
    )
  }

  if (!challenge || !mission) {
    return null
  }

  const qrRequired = requiresQr(verificationMode)

  const photoBusy = photoSaving || photoDeleting || photoPositionSaving

  return (
    <main className="flex flex-1 justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-7xl">
        <Link
          href={`/institution/challenges/${challengeId}`}
          onClick={(event) => {
            if (
              translationSaving ||
              (translationDirty && !window.confirm(copy.leave))
            )
              event.preventDefault()
          }}
          className="text-sm font-bold text-slate-500 hover:text-slate-800"
        >
          ← {backChallengeTitle}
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

        <form
          onSubmit={handleSubmit}
          className="mt-8 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
        >
          {/* 왼쪽: Mission 기본정보 */}
          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              {newMissionT('fields.sectionTitle')}
            </h2>

            <p className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-700">
              {foreignLocale ? copy.foreign : copy.hint}
            </p>
            {foreignLocale && translationLoading && (
              <p role="status" className="mt-3 text-sm text-slate-500">
                {copy.loading}
              </p>
            )}
            {foreignLocale && translationError && (
              <div role="alert" className="mt-3 text-sm text-red-600">
                {copy.failed}{' '}
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    if (!translationDirty || window.confirm(copy.leave))
                      setTranslationReloadKey((key) => key + 1)
                  }}
                >
                  {copy.retry}
                </button>
              </div>
            )}
            {/* Mission 제목 */}
            <div className="mt-6">
              <label
                htmlFor="mission-title"
                className="text-sm font-bold text-slate-800"
              >
                {newMissionT('fields.title')}

                <span className="ml-1 text-red-500">*</span>
              </label>

              <input
                id="mission-title"
                value={foreignLocale ? (activeDraft?.title ?? '') : title}
                onChange={(event) =>
                  foreignLocale
                    ? editTranslation('title', event.target.value)
                    : setTitle(event.target.value)
                }
                disabled={saving || (!!foreignLocale && translationDisabled)}
                placeholder={foreignLocale ? copy.missing : undefined}
                minLength={foreignLocale ? undefined : 2}
                maxLength={foreignLocale ? 300 : 100}
                className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500"
                required={!foreignLocale}
              />
            </div>

            {/* Mission 설명 */}
            <div className="mt-5">
              <label
                htmlFor="mission-description"
                className="text-sm font-bold text-slate-800"
              >
                {newMissionT('fields.description')}
              </label>

              <textarea
                id="mission-description"
                value={
                  foreignLocale ? (activeDraft?.description ?? '') : description
                }
                onChange={(event) =>
                  foreignLocale
                    ? editTranslation('description', event.target.value)
                    : setDescription(event.target.value)
                }
                disabled={saving || (!!foreignLocale && translationDisabled)}
                placeholder={foreignLocale ? copy.missing : undefined}
                rows={4}
                maxLength={foreignLocale ? 10000 : 2000}
                className="mt-2 w-full resize-none rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500"
              />
            </div>

            {/* 장소 및 주소 */}
            <div className="mt-5">
              <label
                htmlFor="mission-address"
                className="text-sm font-bold text-slate-800"
              >
                {newMissionT('fields.address')}
              </label>

              <input
                id="mission-address"
                value={foreignLocale ? (activeDraft?.address ?? '') : address}
                onChange={(event) =>
                  foreignLocale
                    ? editTranslation('address', event.target.value)
                    : setAddress(event.target.value)
                }
                disabled={saving || (!!foreignLocale && translationDisabled)}
                placeholder={foreignLocale ? copy.missing : undefined}
                maxLength={foreignLocale ? 1000 : 200}
                className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500"
              />

              <p className="mt-2 text-xs text-slate-400">{t('addressHint')}</p>
            </div>

            {/* Mission 관광지 대표사진 */}
            <div className="mt-7 border-t border-slate-100 pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {detailT('photo.title')}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {newChallengeT('cover.fileLimit')}
                  </p>
                </div>

                <span
                  className={
                    hasPhotoImage
                      ? 'rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700'
                      : 'rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-500'
                  }
                >
                  {hasPhotoImage
                    ? t('photo.registered')
                    : t('photo.unregistered')}
                </span>
              </div>

              {/* 현재 등록된 대표사진 */}
              {hasPhotoImage && currentPhotoUrl ? (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-bold text-slate-500">
                    {t('photo.current')}
                  </p>

                  {!photoFile && (
                    <p className="mb-2 text-xs font-semibold text-sky-700">
                      {t('photo.currentFocusHint')}
                    </p>
                  )}

                  <div
                    role={!photoFile ? 'button' : undefined}
                    tabIndex={!photoFile ? 0 : -1}
                    aria-label={
                      !photoFile
                        ? newMissionT('photo.focusAriaLabel')
                        : undefined
                    }
                    onClick={
                      !photoFile && !photoBusy
                        ? handlePhotoFocusClick
                        : undefined
                    }
                    onKeyDown={(event) => {
                      if (
                        !photoFile &&
                        !photoBusy &&
                        (event.key === 'Enter' || event.key === ' ')
                      ) {
                        event.preventDefault()

                        resetPhotoFocus()
                      }
                    }}
                    className={`relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 outline-none ring-sky-400 ${
                      photoFile
                        ? 'cursor-default'
                        : 'cursor-crosshair focus:ring-2'
                    }`}
                  >
                    <img
                      src={currentPhotoUrl}
                      alt={t('photo.currentAlt')}
                      className="h-full w-full select-none object-cover"
                      draggable={false}
                      style={{
                        objectPosition: `${
                          photoFile ? savedPhotoPositionX : photoPositionX
                        }% ${
                          photoFile ? savedPhotoPositionY : photoPositionY
                        }%`,
                      }}
                    />

                    {!photoFile && (
                      <div
                        className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-500 shadow-lg"
                        style={{
                          left: `${photoPositionX}%`,

                          top: `${photoPositionY}%`,
                        }}
                      >
                        <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
                      </div>
                    )}
                  </div>

                  {!photoFile && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs font-semibold text-slate-600">
                        {formatFocusPosition()}
                      </p>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={resetPhotoFocus}
                          disabled={photoBusy}
                          className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {newChallengeT('cover.resetFocus')}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSavePhotoPosition()}
                          disabled={photoBusy}
                          className="rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          {photoPositionSaving
                            ? t('photo.focusSaving')
                            : t('photo.focusSave')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 flex min-h-40 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center">
                  <div>
                    <p className="font-bold text-slate-600">
                      {hasPhotoImage
                        ? detailT('photo.failed')
                        : t('photo.missing')}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      {hasPhotoImage
                        ? detailT('photo.failedDescription')
                        : t('photo.missingHint')}
                    </p>
                  </div>
                </div>
              )}

              {/* 새 대표사진 선택 */}
              <div className="mt-5">
                <label
                  htmlFor="mission-photo"
                  className="text-sm font-bold text-slate-700"
                >
                  {hasPhotoImage ? t('photo.chooseNew') : t('photo.choose')}
                </label>

                <input
                  id="mission-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                  disabled={photoBusy}
                  className="mt-3 block w-full text-sm text-slate-700 file:mr-4 file:rounded-xl file:border-0 file:bg-sky-50 file:px-4 file:py-2 file:font-bold file:text-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>

              {/* 변경될 대표사진 미리보기 */}
              {photoPreviewUrl && (
                <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50 p-4">
                  <p className="text-xs font-bold text-sky-700">
                    {t('photo.newPreview')}
                  </p>

                  <p className="mt-2 text-xs font-semibold text-sky-700">
                    {newMissionT('photo.focusHint')}
                  </p>

                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={newMissionT('photo.focusAriaLabel')}
                    onClick={!photoBusy ? handlePhotoFocusClick : undefined}
                    onKeyDown={(event) => {
                      if (
                        !photoBusy &&
                        (event.key === 'Enter' || event.key === ' ')
                      ) {
                        event.preventDefault()

                        resetPhotoFocus()
                      }
                    }}
                    className="relative mt-3 aspect-video w-full cursor-crosshair overflow-hidden rounded-2xl border border-sky-200 bg-white outline-none ring-sky-400 focus:ring-2"
                  >
                    <img
                      src={photoPreviewUrl}
                      alt={newMissionT('photo.previewAlt')}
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
                      <p className="break-all text-xs text-slate-500">
                        {photoFile?.name}
                      </p>

                      <p className="mt-1 text-xs font-semibold text-slate-600">
                        {formatFocusPosition()}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={resetPhotoFocus}
                      disabled={photoSaving}
                      className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-bold text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {newChallengeT('cover.resetFocus')}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleCancelPhotoSelection}
                    disabled={photoSaving}
                    className="mt-3 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {t('photo.cancelNew')}
                  </button>
                </div>
              )}

              {/* 대표사진 오류 메시지 */}
              {photoError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700"
                >
                  {allT(photoError)}
                </div>
              )}

              {/* 대표사진 저장 성공 메시지 */}
              {photoMessage && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700"
                >
                  {allT(photoMessage)}
                </div>
              )}

              {/* 대표사진 등록 / 교체 / 삭제 */}
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void handleSavePhoto()}
                  disabled={!photoFile || photoBusy}
                  className="rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {photoSaving
                    ? t('photo.saving')
                    : hasPhotoImage
                      ? t('photo.replace')
                      : t('photo.register')}
                </button>

                {hasPhotoImage && (
                  <button
                    type="button"
                    onClick={() => void handleDeletePhoto()}
                    disabled={photoBusy}
                    className="rounded-xl border border-red-300 bg-white px-4 py-2.5 text-sm font-bold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {photoDeleting ? t('photo.deleting') : t('photo.delete')}
                  </button>
                )}
              </div>

              <p className="mt-3 text-xs leading-5 text-slate-400">
                {t('photo.independentSave')}
              </p>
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
                        {newMissionT(option.description)}
                      </p>
                    </div>
                  </label>
                ))}
              </div>

              {/* 기존 QR 무효화 안내 */}
              {requiresQr(originalVerificationMode) &&
                verificationMode === 'LOCATION_ONLY' && (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                    <p className="text-sm font-bold text-red-700">
                      {t('verification.invalidateTitle')}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-red-600">
                      {t('verification.invalidateDescription')}
                    </p>
                  </div>
                )}

              {/* 새로운 QR 발급 안내 */}
              {originalVerificationMode === 'LOCATION_ONLY' && qrRequired && (
                <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50 p-4">
                  <p className="text-sm font-bold text-violet-700">
                    {t('verification.issueTitle')}
                  </p>

                  <p className="mt-1 text-xs leading-5 text-violet-600">
                    {t('verification.issueDescription')}
                  </p>
                </div>
              )}
            </div>

            {/* 인증 반경 */}
            <div className="mt-7 border-t border-slate-100 pt-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {newMissionT('verification.radiusTitle')}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {newMissionT('verification.radiusRange', {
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
                    aria-label={newMissionT('verification.radiusTitle')}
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
                aria-label={newMissionT('verification.radiusTitle')}
                onChange={(event) =>
                  handleRadiusChange(Number(event.target.value))
                }
                className="mt-4 w-full"
              />
            </div>

            {/* QR 설치 위치 */}
            {qrRequired && (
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
                  value={
                    foreignLocale
                      ? (activeDraft?.qrLocationNote ?? '')
                      : qrLocationNote
                  }
                  onChange={(event) =>
                    foreignLocale
                      ? editTranslation('qrLocationNote', event.target.value)
                      : setQrLocationNote(event.target.value)
                  }
                  disabled={saving || (!!foreignLocale && translationDisabled)}
                  maxLength={foreignLocale ? 2000 : 300}
                  rows={3}
                  placeholder={
                    foreignLocale
                      ? copy.missing
                      : newMissionT('verification.qrLocationPlaceholder')
                  }
                  className="mt-2 w-full resize-none rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500"
                  required={!foreignLocale}
                />

                <p className="mt-2 text-xs text-slate-400">
                  {t('verification.keepQr')}
                </p>
              </div>
            )}

            {/* Mission 정렬 순서 */}
            <div className="mt-7 border-t border-slate-100 pt-6">
              <label
                htmlFor="sort-order"
                className="text-sm font-bold text-slate-800"
              >
                {t('sort.title')}
              </label>

              <input
                id="sort-order"
                type="number"
                min={0}
                value={sortOrder}
                onChange={(event) =>
                  setSortOrder(Math.max(0, Number(event.target.value)))
                }
                className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500"
              />

              <p className="mt-2 text-xs text-slate-400">
                {t('sort.description')}
              </p>
            </div>

            {translationDirty && (
              <p className="mt-4 text-sm text-amber-700">{copy.unsaved}</p>
            )}
            {foreignLocale && (
              <div className="mt-6 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={() => void saveTranslation()}
                  disabled={translationDisabled || !activeDirty || photoBusy}
                  className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white disabled:bg-slate-300"
                >
                  {translationSaving ? t('actions.saving') : copy.save}
                </button>
                {translationSaved && (
                  <p role="status" className="mt-2 text-sm text-emerald-700">
                    {copy.saved}
                  </p>
                )}
              </div>
            )}
            {commonQrError && (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {copy.qr}
              </p>
            )}
            {/* Mission 수정 오류 */}
            {error && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700"
              >
                {allT(error)}
              </div>
            )}

            {/* 취소 및 Mission 수정 저장 */}
            <div className="mt-8 flex justify-end gap-3">
              <Link
                href={`/institution/challenges/${challengeId}`}
                onClick={(event) => {
                  if (
                    translationSaving ||
                    (translationDirty && !window.confirm(copy.leave))
                  )
                    event.preventDefault()
                }}
                className="rounded-xl border border-slate-300 px-5 py-3 font-bold text-slate-700 transition hover:bg-slate-50"
              >
                {newChallengeT('actions.cancel')}
              </Link>

              <button
                type="submit"
                disabled={
                  saving || photoBusy || translationSaving || translationDirty
                }
                className="rounded-xl bg-sky-600 px-6 py-3 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {saving
                  ? t('actions.saving')
                  : foreignLocale
                    ? copy.common
                    : t('actions.save')}
              </button>
            </div>
          </div>

          {/* 오른쪽: Mission 위치 지도 */}
          <div className="lg:sticky lg:top-24">
            <div className="mb-3">
              <h2 className="text-xl font-bold text-slate-900">
                {newMissionT('map.title')}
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
                      {t('map.coordinates')}
                    </p>

                    <p className="mt-1 text-sm font-semibold text-slate-700">
                      {mapT('latitude', {
                        value: latitude.toFixed(6),
                      })}
                    </p>

                    <p className="mt-1 text-sm font-semibold text-slate-700">
                      {mapT('longitude', {
                        value: longitude.toFixed(6),
                      })}
                    </p>

                    <p className="mt-3 text-lg font-bold text-sky-700">
                      {newMissionT('map.centerRadius', {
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
