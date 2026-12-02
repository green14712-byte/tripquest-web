'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ChangeEvent,
  FormEvent,
  MouseEvent as ReactMouseEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useTranslations, useFormatter, useLocale } from 'next-intl'
import { API_BASE_URL } from '../../../../lib/api'
import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../../../../lib/api-error'

const TRANSLATION_FIELDS = ['title', 'description', 'region'] as const
const BADGE_TRANSLATION_FIELDS = ['name', 'description'] as const
type BadgeTranslationField = (typeof BADGE_TRANSLATION_FIELDS)[number]
type BadgeTranslationDraft = Record<BadgeTranslationField, string>
const BADGE_TRANSLATION_LIMITS = { name: 300, description: 10000 } as const

const FOREIGN_LOCALES = ['en', 'ja', 'zh-CN'] as const

type ForeignLocale = (typeof FOREIGN_LOCALES)[number]
type TranslationField = (typeof TRANSLATION_FIELDS)[number]
type TranslationDraft = Record<TranslationField, string>

const TRANSLATION_LIMITS: Record<TranslationField, number> = {
  title: 300,
  description: 10000,
  region: 300,
}

const TRANSLATION_COPY = {
  ko: {
    hint: '한국어 원본을 수정합니다. 운영 기간, 이동 방식, 사진과 배지 설정은 모든 언어에 공통 적용됩니다.',
    foreign: '선택한 언어의 번역만 수정합니다. 공통 설정은 별도로 저장합니다.',
    save: '번역 저장',
    common: '공통 설정 저장',
    loading: '번역을 불러오는 중입니다.',
    failed: '번역 조회 또는 저장에 실패했습니다. 다시 불러와 확인해주세요.',
    saved: '번역이 저장되었습니다.',
    retry: '다시 불러오기',
    missing: '미번역 (비워두면 원본 표시)',
    unsaved:
      '저장하지 않은 번역이 있습니다. 해당 언어로 돌아가 저장하거나 취소해주세요.',
    leave: '저장하지 않은 번역이 있습니다. 변경 내용을 취소하시겠습니까?',
    reset: '번역 수정 취소',
    badgeOriginal:
      '배지 이름과 설명은 선택한 언어로 수정합니다. 디자인은 공통 설정입니다.',
  },
  en: {
    hint: 'Edit the Korean original. Dates, route mode, photos and badge settings apply to all languages.',
    foreign:
      'Edit only the selected language. Save shared settings separately.',
    save: 'Save translation',
    common: 'Save shared settings',
    loading: 'Loading translations...',
    failed: 'Could not load or save translations. Reload to verify.',
    saved: 'Translation saved.',
    retry: 'Reload',
    missing: 'Not translated (original shown when empty)',
    unsaved:
      'You have unsaved translations. Return to their language to save or discard them.',
    leave: 'Discard unsaved translations?',
    reset: 'Discard translation changes',
    badgeOriginal:
      'Edit badge text in the selected language. The design is shared.',
  },
  ja: {
    hint: '韓国語の原文を編集します。期間、移動方法、写真、バッジ設定は全言語共通です。',
    foreign:
      '選択した言語の翻訳のみ編集します。共通設定は別途保存してください。',
    save: '翻訳を保存',
    common: '共通設定を保存',
    loading: '翻訳を読み込み中です。',
    failed:
      '翻訳の取得または保存に失敗しました。再読み込みして確認してください。',
    saved: '翻訳を保存しました。',
    retry: '再読み込み',
    missing: '未翻訳（空欄の場合は原文を表示）',
    unsaved:
      '未保存の翻訳があります。該当言語に戻って保存または取り消してください。',
    leave: '未保存の翻訳を取り消しますか？',
    reset: '翻訳の変更を取り消す',
    badgeOriginal:
      'バッジ名と説明は選択した言語で編集します。デザインは共通設定です。',
  },
  'zh-CN': {
    hint: '编辑韩语原文。运营时间、出行方式、照片和徽章设置适用于所有语言。',
    foreign: '仅编辑当前语言的翻译，共用设置请单独保存。',
    save: '保存翻译',
    common: '保存共用设置',
    loading: '正在加载翻译。',
    failed: '无法加载或保存翻译，请重新加载确认。',
    saved: '翻译已保存。',
    retry: '重新加载',
    missing: '未翻译（留空时显示原文）',
    unsaved: '存在未保存的翻译，请返回对应语言保存或取消。',
    leave: '是否放弃未保存的翻译？',
    reset: '取消翻译修改',
    badgeOriginal: '使用所选语言编辑徽章名称和说明，设计为共用设置。',
  },
} as const

const BADGE_TRANSLATION_COPY = {
  ko: {
    original: '한국어 원본',
    save: '배지 번역 저장',
    common: '공통 배지 설정 저장',
    originalRequired: '한국어 원본을 먼저 저장해주세요.',
    draftPreview: '편집 중인 번역 미리보기',
    separate:
      '현재 배지 설정의 번역입니다. 이미 지급된 버전은 다국어 콘텐츠 관리에서 별도로 수정합니다.',
    manage: '지급 버전 번역 관리',
  },
  en: {
    original: 'Korean original',
    save: 'Save badge translation',
    common: 'Save shared badge settings',
    originalRequired: 'Save the Korean original first.',
    draftPreview: 'Translation editing preview',
    separate:
      'These translations apply to the current badge settings. Edit issued versions separately in multilingual content management.',
    manage: 'Manage issued version translations',
  },
  ja: {
    original: '韓国語原文',
    save: 'バッジの翻訳を保存',
    common: '共通バッジ設定を保存',
    originalRequired: '先に韓国語原文を保存してください。',
    draftPreview: '編集中の翻訳プレビュー',
    separate:
      '現在のバッジ設定の翻訳です。発行済みバージョンは多言語コンテンツ管理で個別に編集してください。',
    manage: '発行済みバージョンの翻訳管理',
  },
  'zh-CN': {
    original: '韩语原文',
    save: '保存徽章翻译',
    common: '保存共用徽章设置',
    originalRequired: '请先保存韩语原文。',
    draftPreview: '编辑中的翻译预览',
    separate: '此处翻译当前徽章设置，已发放版本请在多语言内容管理中单独编辑。',
    manage: '管理已发放版本的翻译',
  },
} as const

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseTranslationDraft(
  value: unknown,
  lang: ForeignLocale,
): TranslationDraft {
  if (!isObject(value) || value.locale !== lang)
    throw new Error('Invalid translation language')
  const draft = {} as TranslationDraft
  for (const field of TRANSLATION_FIELDS) {
    const item = value[field]
    if (
      !isObject(item) ||
      (item.value !== null && typeof item.value !== 'string')
    ) {
      throw new Error('Invalid translation field')
    }
    draft[field] = item.value ?? ''
  }
  return draft
}

function parseBadgeTranslationDraft(
  value: unknown,
  lang: ForeignLocale,
): BadgeTranslationDraft {
  if (!isObject(value) || value.locale !== lang)
    throw new Error('Invalid translation language')
  const draft = {} as BadgeTranslationDraft
  for (const field of BADGE_TRANSLATION_FIELDS) {
    const item = value[field]
    if (
      !isObject(item) ||
      (item.value !== null && typeof item.value !== 'string')
    ) {
      throw new Error('Invalid translation field')
    }
    draft[field] = item.value ?? ''
  }
  return draft
}

const MAX_COVER_IMAGE_SIZE = 10 * 1024 * 1024
const MAX_BADGE_IMAGE_SIZE = 10 * 1024 * 1024

const ALLOWED_COVER_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

const ALLOWED_BADGE_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

type ChallengeStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED' | 'ARCHIVED'

type ChallengeRouteMode = 'WALKING' | 'CYCLING' | 'DRIVING'

type BadgeCenterType = 'IMAGE' | 'ICON'

type BadgeShape =
  | 'CIRCLE'
  | 'TRIANGLE'
  | 'DIAMOND'
  | 'PENTAGON'
  | 'HEXAGON'
  | 'SHIELD'

type Challenge = {
  id: number
  title: string
  description: string | null
  region: string | null
  status: ChallengeStatus
  startAt: string | null
  endAt: string | null

  routeMode: ChallengeRouteMode

  difficulty: number | null
  badgeBorderColor: string | null
  badgeCenterType: BadgeCenterType | null
  badgeIcon: string | null
  badgeName: string | null
  badgeDescription: string | null

  badgeImageScale: number
  badgeImagePositionX: number
  badgeImagePositionY: number

  hasBadgeCenterImage: boolean
  badgeCenterImageUrl: string | null

  currentBadgeVersionId: number | null

  hasCoverImage: boolean
  coverImageUrl: string | null

  coverPositionX: number
  coverPositionY: number

  institutionId: number
  createdAt: string
  updatedAt: string
}

type ManagementMission = {
  id: number
  status: 'ACTIVE' | 'INACTIVE'
}

type ChallengeDetailResponse = {
  challenge: Challenge
  missions: ManagementMission[]
}

const BADGE_ICON_OPTIONS = [
  {
    value: 'PALACE',
    label: 'iconPalace',
    icon: '🏯',
  },
  {
    value: 'BICYCLE',
    label: 'iconBicycle',
    icon: '🚲',
  },
  {
    value: 'MOUNTAIN',
    label: 'iconMountain',
    icon: '⛰️',
  },
  {
    value: 'SEA',
    label: 'iconSea',
    icon: '🌊',
  },
  {
    value: 'LANDMARK',
    label: 'iconLandmark',
    icon: '📍',
  },
  {
    value: 'STAR',
    label: 'iconStar',
    icon: '⭐',
  },
] as const

type LocalizedErrorState =
  | string
  | {
      fallbackKey: string
      apiData: unknown
      keepFallback?: boolean
    }

class LocalizedApiError extends Error {
  constructor(
    public readonly key: string,
    public readonly apiData?: unknown,
  ) {
    super(key)
    this.name = 'LocalizedApiError'
  }
}

function localizedApiError(data: unknown, key: string, statusCode: number) {
  console.warn('Challenge edit API error:', {
    statusCode,
    code: getApiErrorCode(data),
    message: getApiErrorMessage(data),
  })
  return new LocalizedApiError(key, data)
}

function getLocalizedErrorKey(
  error: unknown,
  fallback: string,
): LocalizedErrorState {
  if (error instanceof LocalizedApiError) {
    return { fallbackKey: error.key, apiData: error.apiData }
  }
  console.error('Challenge edit error:', error)
  return fallback
}

export default function EditInstitutionChallengePage() {
  const params = useParams()
  const id = Array.isArray(params.id) ? params.id[0] : params.id
  return <EditInstitutionChallengeContent key={id} />
}

function EditInstitutionChallengeContent() {
  const t = useTranslations('EditChallenge')
  const apiErrorT = useTranslations('ApiErrors')

  function renderError(error: LocalizedErrorState): string {
    if (typeof error === 'string') return error ? t(error) : ''
    const fallback = t(error.fallbackKey)
    if (error.keepFallback) {
      const detail = translateApiError(error.apiData, apiErrorT, '')
      return detail ? `${fallback} ${detail}` : fallback
    }
    return translateApiError(error.apiData, apiErrorT, fallback)
  }

  const newT = useTranslations('NewChallenge')
  const detailT = useTranslations('InstitutionChallengeDetail')
  const publicT = useTranslations('ChallengeDetail')
  const badgeT = useTranslations('BadgeCabinet')
  const format = useFormatter()
  const locale = useLocale()
  const foreignLocale: ForeignLocale | null =
    locale === 'en' || locale === 'ja' || locale === 'zh-CN' ? locale : null
  const copy = TRANSLATION_COPY[foreignLocale ?? 'ko']
  const badgeCopy = BADGE_TRANSLATION_COPY[foreignLocale ?? 'ko']

  function formatPercent(value: number, digits = 0) {
    return format.number(value / 100, {
      style: 'percent',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
  }

  function formatImageSize(size: number) {
    return format.number(size / (1024 * 1024), {
      style: 'unit',
      unit: 'megabyte',
      unitDisplay: 'short',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  }
  const router = useRouter()

  const params = useParams()

  const challengeId = Array.isArray(params.id) ? params.id[0] : params.id

  const [challenge, setChallenge] = useState<Challenge | null>(null)

  const [title, setTitle] = useState('')

  const [description, setDescription] = useState('')

  const [region, setRegion] = useState('')

  const [startAt, setStartAt] = useState('')

  const [endAt, setEndAt] = useState('')

  const [routeMode, setRouteMode] = useState<ChallengeRouteMode>('WALKING')

  /*
   * 완료 배지 관련 상태
   */
  const [activeMissionCount, setActiveMissionCount] = useState(0)

  const [difficulty, setDifficulty] = useState<number | null>(null)

  const [badgeBorderColor, setBadgeBorderColor] = useState('#0EA5E9')

  const [badgeCenterType, setBadgeCenterType] =
    useState<BadgeCenterType>('ICON')

  const [badgeIcon, setBadgeIcon] = useState('PALACE')

  const [badgeName, setBadgeName] = useState('')

  const [badgeDescription, setBadgeDescription] = useState('')

  const [badgeImageScale, setBadgeImageScale] = useState(100)

  const [badgeImagePositionX, setBadgeImagePositionX] = useState(50)

  const [badgeImagePositionY, setBadgeImagePositionY] = useState(50)

  const [selectedBadgeImage, setSelectedBadgeImage] = useState<File | null>(
    null,
  )

  const [badgePreviewUrl, setBadgePreviewUrl] = useState<string | null>(null)

  const [badgeSaving, setBadgeSaving] = useState(false)

  const [badgeImageSaving, setBadgeImageSaving] = useState(false)

  const [badgeImageDeleting, setBadgeImageDeleting] = useState(false)

  const [badgeError, setBadgeError] = useState<LocalizedErrorState>('')

  const [badgeMessage, setBadgeMessage] = useState('')

  /*
   * 대표사진
   */
  const [selectedCoverImage, setSelectedCoverImage] = useState<File | null>(
    null,
  )

  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null)

  /*
   * 대표사진 초점 위치
   */
  const [coverPositionX, setCoverPositionX] = useState(50)

  const [coverPositionY, setCoverPositionY] = useState(50)

  const [loading, setLoading] = useState(true)

  const [saving, setSaving] = useState(false)

  const [coverSaving, setCoverSaving] = useState(false)

  const [coverDeleting, setCoverDeleting] = useState(false)

  const [coverPositionSaving, setCoverPositionSaving] = useState(false)

  const [error, setError] = useState<LocalizedErrorState>('')

  const [saveError, setSaveError] = useState<LocalizedErrorState>('')

  const [coverError, setCoverError] = useState<LocalizedErrorState>('')

  const [coverMessage, setCoverMessage] = useState('')

  const [savedTranslations, setSavedTranslations] = useState<
    Partial<Record<ForeignLocale, TranslationDraft>>
  >({})
  const [translationDrafts, setTranslationDrafts] = useState<
    Partial<Record<ForeignLocale, TranslationDraft>>
  >({})
  const [translationLoading, setTranslationLoading] = useState(true)
  const [translationSaving, setTranslationSaving] = useState(false)
  const [translationError, setTranslationError] = useState(false)
  const [translationSavedLocale, setTranslationSavedLocale] =
    useState<ForeignLocale | null>(null)
  const [translationReloadKey, setTranslationReloadKey] = useState(0)
  const [translationChallengeId, setTranslationChallengeId] = useState<
    string | undefined
  >()
  const translationLock = useRef(false)
  const activeDraft = foreignLocale
    ? translationDrafts[foreignLocale]
    : undefined
  const activeSaved = foreignLocale
    ? savedTranslations[foreignLocale]
    : undefined
  const translationDirty = FOREIGN_LOCALES.some((lang) =>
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
  const [savedBadgeTranslations, setSavedBadgeTranslations] = useState<
    Partial<Record<ForeignLocale, BadgeTranslationDraft>>
  >({})
  const [badgeTranslationDrafts, setBadgeTranslationDrafts] = useState<
    Partial<Record<ForeignLocale, BadgeTranslationDraft>>
  >({})
  const [badgeTranslationLoading, setBadgeTranslationLoading] = useState(true)
  const [badgeTranslationSaving, setBadgeTranslationSaving] = useState(false)
  const [badgeTranslationError, setBadgeTranslationError] = useState(false)
  const [badgeTranslationSavedLocale, setBadgeTranslationSavedLocale] =
    useState<ForeignLocale | null>(null)
  const [badgeTranslationReloadKey, setBadgeTranslationReloadKey] = useState(0)
  const [badgeTranslationChallengeId, setBadgeTranslationChallengeId] =
    useState<string | undefined>()
  const badgeTranslationLock = useRef(false)
  const activeBadgeDraft = foreignLocale
    ? badgeTranslationDrafts[foreignLocale]
    : undefined
  const activeBadgeSaved = foreignLocale
    ? savedBadgeTranslations[foreignLocale]
    : undefined
  const badgeTranslationDirty = FOREIGN_LOCALES.some((lang) =>
    BADGE_TRANSLATION_FIELDS.some(
      (field) =>
        (badgeTranslationDrafts[lang]?.[field] ?? '').trim() !==
        (savedBadgeTranslations[lang]?.[field] ?? '').trim(),
    ),
  )
  const activeBadgeDirty =
    !!activeBadgeDraft &&
    !!activeBadgeSaved &&
    BADGE_TRANSLATION_FIELDS.some(
      (field) =>
        activeBadgeDraft[field].trim() !== activeBadgeSaved[field].trim(),
    )
  const anyCommonBusy =
    saving ||
    coverSaving ||
    coverDeleting ||
    coverPositionSaving ||
    badgeSaving ||
    badgeImageSaving ||
    badgeImageDeleting
  const badgeOriginalDirty =
    !!challenge &&
    (badgeName.trim() !== (challenge.badgeName ?? '').trim() ||
      badgeDescription.trim() !== (challenge.badgeDescription ?? '').trim())
  const translationDisabled =
    translationLoading ||
    translationSaving ||
    translationError ||
    translationChallengeId !== challengeId ||
    !activeDraft ||
    badgeTranslationSaving ||
    anyCommonBusy

  function editTranslation(field: TranslationField, value: string) {
    if (!foreignLocale || translationDisabled) return
    const lang = foreignLocale
    setTranslationDrafts((previous) => {
      const draft = previous[lang]
      return draft
        ? { ...previous, [lang]: { ...draft, [field]: value } }
        : previous
    })
    setTranslationSavedLocale(null)
  }

  useEffect(() => {
    if (!translationDirty && !translationSaving) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [translationDirty, translationSaving])

  useEffect(() => {
    if (!challengeId) return
    const controller = new AbortController()
    async function loadTranslations() {
      setTranslationLoading(true)
      setTranslationError(false)
      setTranslationSavedLocale(null)
      try {
        const token = sessionStorage.getItem('accessToken')
        if (!token) {
          router.replace('/login')
          return
        }
        const response = await fetch(
          `${API_BASE_URL}/challenges/${challengeId}/translations`,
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
        const data: unknown = await response.json()
        if (controller.signal.aborted) return
        if (
          !isObject(data) ||
          data.challengeId !== Number(challengeId) ||
          !Array.isArray(data.translations)
        ) {
          throw new Error('Invalid translation response')
        }
        const records: unknown[] = data.translations
        const next: Partial<Record<ForeignLocale, TranslationDraft>> = {}
        for (const lang of FOREIGN_LOCALES) {
          const matches = records.filter(
            (item) => isObject(item) && item.locale === lang,
          )
          if (matches.length !== 1)
            throw new Error('Invalid translation records')
          next[lang] = parseTranslationDraft(matches[0], lang)
        }
        setSavedTranslations(next)
        setTranslationDrafts(next)
        setTranslationChallengeId(challengeId)
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn('Challenge translation load failed', err)
          setTranslationError(true)
        }
      } finally {
        if (!controller.signal.aborted) setTranslationLoading(false)
      }
    }
    void loadTranslations()
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeId, router, translationReloadKey])

  async function saveTranslation() {
    if (
      !challenge ||
      !challengeId ||
      !foreignLocale ||
      !activeDraft ||
      !activeSaved ||
      !activeDirty ||
      translationDisabled ||
      translationLock.current ||
      badgeTranslationLock.current ||
      !['DRAFT', 'ACTIVE', 'PAUSED'].includes(challenge.status)
    )
      return
    const lang = foreignLocale
    const body: Partial<Record<TranslationField, string | null>> = {}
    for (const field of TRANSLATION_FIELDS) {
      const value = activeDraft[field].trim()
      if (value !== activeSaved[field].trim()) body[field] = value || null
    }
    const token = getAccessToken()
    if (!token) return
    translationLock.current = true
    setTranslationSaving(true)
    setTranslationSavedLocale(null)
    try {
      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}/translations/${encodeURIComponent(lang)}`,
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
      const data: unknown = await response.json()
      if (!isObject(data) || data.challengeId !== Number(challengeId))
        throw new Error('Invalid saved translation')
      const saved = parseTranslationDraft(data.translation, lang)
      setSavedTranslations((previous) => ({ ...previous, [lang]: saved }))
      setTranslationDrafts((previous) => ({ ...previous, [lang]: saved }))
      setTranslationSavedLocale(lang)
    } catch (err) {
      console.warn('Challenge translation save failed', err)
      setTranslationError(true)
    } finally {
      translationLock.current = false
      setTranslationSaving(false)
    }
  }

  function reloadTranslations() {
    if (
      translationSaving ||
      translationLoading ||
      badgeTranslationSaving ||
      anyCommonBusy
    )
      return
    if (translationDirty && !window.confirm(copy.leave)) return
    setTranslationReloadKey((previous) => previous + 1)
  }

  function discardTranslation() {
    if (!foreignLocale || !activeSaved || translationDisabled) return
    if (!window.confirm(copy.leave)) return
    setTranslationDrafts((previous) => ({
      ...previous,
      [foreignLocale]: { ...activeSaved },
    }))
    setTranslationSavedLocale(null)
  }

  const badgeTranslationDisabled =
    badgeTranslationLoading ||
    badgeTranslationSaving ||
    badgeTranslationError ||
    badgeTranslationChallengeId !== challengeId ||
    !activeBadgeDraft ||
    translationSaving ||
    badgeOriginalDirty ||
    anyCommonBusy

  function editBadgeTranslation(field: BadgeTranslationField, value: string) {
    if (!foreignLocale || badgeTranslationDisabled) return
    const lang = foreignLocale
    setBadgeTranslationDrafts((previous) => {
      const draft = previous[lang]
      return draft
        ? { ...previous, [lang]: { ...draft, [field]: value } }
        : previous
    })
    setBadgeTranslationSavedLocale(null)
  }

  useEffect(() => {
    if (
      !badgeTranslationDirty &&
      !badgeTranslationSaving &&
      !badgeOriginalDirty
    )
      return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [badgeTranslationDirty, badgeTranslationSaving, badgeOriginalDirty])

  useEffect(() => {
    if (!challengeId) return
    const controller = new AbortController()
    async function loadBadgeTranslations() {
      setBadgeTranslationLoading(true)
      setBadgeTranslationError(false)
      setBadgeTranslationSavedLocale(null)
      try {
        const token = sessionStorage.getItem('accessToken')
        if (!token) {
          router.replace('/login')
          return
        }
        const response = await fetch(
          `${API_BASE_URL}/challenges/${challengeId}/badge-translations`,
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
        const data: unknown = await response.json()
        if (controller.signal.aborted) return
        if (
          !isObject(data) ||
          data.challengeId !== Number(challengeId) ||
          !Array.isArray(data.translations)
        ) {
          throw new Error('Invalid translation response')
        }
        const records: unknown[] = data.translations
        const next: Partial<Record<ForeignLocale, BadgeTranslationDraft>> = {}
        for (const lang of FOREIGN_LOCALES) {
          const matches = records.filter(
            (item) => isObject(item) && item.locale === lang,
          )
          if (matches.length !== 1)
            throw new Error('Invalid translation records')
          next[lang] = parseBadgeTranslationDraft(matches[0], lang)
        }
        setSavedBadgeTranslations(next)
        setBadgeTranslationDrafts(next)
        setBadgeTranslationChallengeId(challengeId)
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn('Badge translation load failed', err)
          setBadgeTranslationError(true)
        }
      } finally {
        if (!controller.signal.aborted) setBadgeTranslationLoading(false)
      }
    }
    void loadBadgeTranslations()
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeId, router, badgeTranslationReloadKey])

  async function saveBadgeTranslation() {
    if (
      !challenge ||
      !challengeId ||
      !foreignLocale ||
      !activeBadgeDraft ||
      !activeBadgeSaved ||
      !activeBadgeDirty ||
      badgeTranslationDisabled ||
      badgeTranslationLock.current ||
      translationLock.current ||
      !['DRAFT', 'ACTIVE', 'PAUSED'].includes(challenge.status)
    )
      return
    const lang = foreignLocale
    const body: Partial<Record<BadgeTranslationField, string | null>> = {}
    for (const field of BADGE_TRANSLATION_FIELDS) {
      const value = activeBadgeDraft[field].trim()
      if (value !== activeBadgeSaved[field].trim()) body[field] = value || null
    }
    for (const field of BADGE_TRANSLATION_FIELDS) {
      const value = body[field]
      const original =
        field === 'name' ? challenge.badgeName : challenge.badgeDescription
      if (value && !original?.trim()) return
    }
    const token = getAccessToken()
    if (!token) return
    badgeTranslationLock.current = true
    setBadgeTranslationSaving(true)
    setBadgeTranslationSavedLocale(null)
    try {
      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}/badge-translations/${encodeURIComponent(lang)}`,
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
      const data: unknown = await response.json()
      if (!isObject(data) || data.challengeId !== Number(challengeId))
        throw new Error('Invalid saved translation')
      const saved = parseBadgeTranslationDraft(data.translation, lang)
      setSavedBadgeTranslations((previous) => ({ ...previous, [lang]: saved }))
      setBadgeTranslationDrafts((previous) => ({ ...previous, [lang]: saved }))
      setBadgeTranslationSavedLocale(lang)
    } catch (err) {
      console.warn('Badge translation save failed', err)
      setBadgeTranslationError(true)
    } finally {
      badgeTranslationLock.current = false
      setBadgeTranslationSaving(false)
    }
  }

  function reloadBadgeTranslations() {
    if (
      badgeTranslationSaving ||
      badgeTranslationLoading ||
      translationSaving ||
      anyCommonBusy
    )
      return
    if (badgeTranslationDirty && !window.confirm(copy.leave)) return
    setBadgeTranslationReloadKey((previous) => previous + 1)
  }

  function discardBadgeTranslation() {
    if (
      !foreignLocale ||
      !activeBadgeSaved ||
      badgeTranslationSaving ||
      badgeTranslationLoading ||
      anyCommonBusy ||
      translationSaving
    )
      return
    if (!window.confirm(copy.leave)) return
    setBadgeTranslationDrafts((previous) => ({
      ...previous,
      [foreignLocale]: { ...activeBadgeSaved },
    }))
    setBadgeTranslationSavedLocale(null)
  }

  function guardLeave(event: ReactMouseEvent<HTMLAnchorElement>) {
    if (
      translationSaving ||
      badgeTranslationSaving ||
      anyCommonBusy ||
      ((translationDirty || badgeTranslationDirty || badgeOriginalDirty) &&
        !window.confirm(copy.leave))
    ) {
      event.preventDefault()
    }
  }

  useEffect(() => {
    async function loadChallenge() {
      if (!challengeId) {
        setError('invalidChallenge')

        setLoading(false)
        return
      }

      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken) {
        router.replace('/login')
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
          throw localizedApiError(data, 'loadFailed', response.status)
        }

        const detailData = data as ChallengeDetailResponse

        const challengeData = detailData.challenge

        setChallenge(challengeData)

        setActiveMissionCount(
          (detailData.missions ?? []).filter(
            (mission) => mission.status === 'ACTIVE',
          ).length,
        )

        setTitle(challengeData.title)

        setDescription(challengeData.description ?? '')

        setRegion(challengeData.region ?? '')

        setStartAt(toDateTimeLocal(challengeData.startAt))

        setEndAt(toDateTimeLocal(challengeData.endAt))

        setRouteMode(challengeData.routeMode ?? 'WALKING')

        setDifficulty(challengeData.difficulty ?? null)

        setBadgeBorderColor(challengeData.badgeBorderColor ?? '#0EA5E9')

        setBadgeCenterType(challengeData.badgeCenterType ?? 'ICON')

        setBadgeIcon(challengeData.badgeIcon ?? 'PALACE')

        setBadgeName(challengeData.badgeName ?? '')

        setBadgeDescription(challengeData.badgeDescription ?? '')

        setBadgeImageScale(challengeData.badgeImageScale ?? 100)

        setBadgeImagePositionX(challengeData.badgeImagePositionX ?? 50)

        setBadgeImagePositionY(challengeData.badgeImagePositionY ?? 50)

        setCoverPositionX(challengeData.coverPositionX ?? 50)

        setCoverPositionY(challengeData.coverPositionY ?? 50)
      } catch (err) {
        setError(getLocalizedErrorKey(err, 'loadError'))
      } finally {
        setLoading(false)
      }
    }

    loadChallenge()
  }, [challengeId, router])

  /*
   * 선택한 로컬 대표사진 미리보기 URL 정리
   */
  useEffect(() => {
    return () => {
      if (coverPreviewUrl) {
        URL.revokeObjectURL(coverPreviewUrl)
      }
    }
  }, [coverPreviewUrl])

  /*
   * 선택한 로컬 배지 이미지 미리보기 URL 정리
   */
  useEffect(() => {
    return () => {
      if (badgePreviewUrl) {
        URL.revokeObjectURL(badgePreviewUrl)
      }
    }
  }, [badgePreviewUrl])

  function handleUnauthorized() {
    sessionStorage.removeItem('accessToken')

    sessionStorage.removeItem('user')

    router.replace('/login')
  }

  function getAccessToken() {
    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')
      return null
    }

    return accessToken
  }

  /*
   * 사진 미리보기 클릭 위치를
   * 0 ~ 100 범위의 초점 좌표로 변환한다.
   */
  function handleCoverFocusClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (!challenge) {
      return
    }

    const coverEditable =
      challenge.status === 'DRAFT' ||
      challenge.status === 'ACTIVE' ||
      challenge.status === 'PAUSED'

    if (!coverEditable) {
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

    setCoverPositionX(Number(nextX.toFixed(2)))

    setCoverPositionY(Number(nextY.toFixed(2)))

    setCoverError('')

    setCoverMessage('')
  }

  function resetCoverFocus() {
    setCoverPositionX(50)

    setCoverPositionY(50)

    setCoverError('')

    setCoverMessage('')
  }

  function handleCoverImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    setCoverError('')
    setCoverMessage('')

    if (!file) {
      return
    }

    /*
     * 프론트 1차 검사.
     *
     * 실제 MIME / 파일 시그니처 검사는
     * 서버에서 다시 수행한다.
     */
    if (!ALLOWED_COVER_IMAGE_TYPES.has(file.type)) {
      event.target.value = ''

      setSelectedCoverImage(null)
      setCoverPreviewUrl(null)

      setCoverError('coverInvalidImage')

      return
    }

    if (file.size <= 0) {
      event.target.value = ''

      setSelectedCoverImage(null)
      setCoverPreviewUrl(null)

      setCoverError('emptyImage')

      return
    }

    if (file.size > MAX_COVER_IMAGE_SIZE) {
      event.target.value = ''

      setSelectedCoverImage(null)
      setCoverPreviewUrl(null)

      setCoverError('coverTooLarge')

      return
    }

    if (coverPreviewUrl) {
      URL.revokeObjectURL(coverPreviewUrl)
    }

    const previewUrl = URL.createObjectURL(file)

    setSelectedCoverImage(file)

    setCoverPreviewUrl(previewUrl)

    /*
     * 새 사진을 선택하면
     * 초점을 중앙으로 초기화한다.
     */
    setCoverPositionX(50)

    setCoverPositionY(50)
  }

  function handleCancelCoverSelection() {
    if (coverPreviewUrl) {
      URL.revokeObjectURL(coverPreviewUrl)
    }

    setSelectedCoverImage(null)

    setCoverPreviewUrl(null)

    /*
     * 새 사진 선택을 취소하면
     * 기존 저장된 사진의 초점으로 되돌린다.
     */
    setCoverPositionX(challenge?.coverPositionX ?? 50)

    setCoverPositionY(challenge?.coverPositionY ?? 50)

    setCoverError('')

    setCoverMessage('')

    const input = document.getElementById(
      'coverImage',
    ) as HTMLInputElement | null

    if (input) {
      input.value = ''
    }
  }

  /*
   * 대표사진 초점 위치만 저장한다.
   */
  async function handleSaveCoverPosition() {
    if (
      anyCommonBusy ||
      translationSaving ||
      badgeTranslationSaving ||
      badgeTranslationLock.current
    )
      return
    if (!challenge || !challengeId) {
      return
    }

    if (!challenge.hasCoverImage) {
      setCoverError('coverMissingFocus')

      return
    }

    if (selectedCoverImage) {
      setCoverError('coverSelectSave')

      return
    }

    const coverEditable =
      challenge.status === 'DRAFT' ||
      challenge.status === 'ACTIVE' ||
      challenge.status === 'PAUSED'

    if (!coverEditable) {
      setCoverError('coverFocusLocked')

      return
    }

    const accessToken = getAccessToken()

    if (!accessToken) {
      return
    }

    setCoverPositionSaving(true)

    setCoverError('')

    setCoverMessage('')

    try {
      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}`,
        {
          method: 'PATCH',

          headers: {
            'Content-Type': 'application/json',

            Authorization: `Bearer ${accessToken}`,
          },

          body: JSON.stringify({
            coverPositionX,
            coverPositionY,
          }),
        },
      )

      if (response.status === 401) {
        handleUnauthorized()
        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw localizedApiError(data, 'coverFocusFailed', response.status)
      }

      if (data?.challenge) {
        setChallenge(data.challenge)

        setCoverPositionX(data.challenge.coverPositionX ?? 50)

        setCoverPositionY(data.challenge.coverPositionY ?? 50)
      }

      setCoverMessage('coverFocusSaved')
    } catch (err) {
      setCoverError(getLocalizedErrorKey(err, 'coverFocusError'))
    } finally {
      setCoverPositionSaving(false)
    }
  }

  /*
   * 새 대표사진 등록 또는 기존 사진 교체
   */
  async function handleSaveCoverImage() {
    if (
      anyCommonBusy ||
      translationSaving ||
      badgeTranslationSaving ||
      badgeTranslationLock.current
    )
      return
    if (!challenge || !challengeId || !selectedCoverImage) {
      setCoverError('coverSelectRequired')

      return
    }

    const coverEditable =
      challenge.status === 'DRAFT' ||
      challenge.status === 'ACTIVE' ||
      challenge.status === 'PAUSED'

    if (!coverEditable) {
      setCoverError('coverLocked')

      return
    }

    const accessToken = getAccessToken()

    if (!accessToken) {
      return
    }

    setCoverSaving(true)

    setCoverError('')

    setCoverMessage('')

    let coverUploaded = false

    try {
      const formData = new FormData()

      formData.append('coverImage', selectedCoverImage)

      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}/cover`,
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
        throw localizedApiError(data, 'coverSaveFailed', response.status)
      }

      coverUploaded = true

      /*
       * 사진 저장 자체는 이미 성공했다.
       */
      if (data?.challenge) {
        setChallenge(data.challenge)
      }

      if (coverPreviewUrl) {
        URL.revokeObjectURL(coverPreviewUrl)
      }

      setSelectedCoverImage(null)

      setCoverPreviewUrl(null)

      const input = document.getElementById(
        'coverImage',
      ) as HTMLInputElement | null

      if (input) {
        input.value = ''
      }

      /*
       * 새 대표사진 초점도 이어서 저장한다.
       */
      setCoverMessage('coverSaved')

      const positionResponse = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}`,
        {
          method: 'PATCH',

          headers: {
            'Content-Type': 'application/json',

            Authorization: `Bearer ${accessToken}`,
          },

          body: JSON.stringify({
            coverPositionX,
            coverPositionY,
          }),
        },
      )

      if (positionResponse.status === 401) {
        handleUnauthorized()
        return
      }

      const positionData = await positionResponse.json().catch(() => null)

      if (!positionResponse.ok) {
        setCoverMessage('coverSaved')
        console.warn('Cover focus save failed:', {
          statusCode: positionResponse.status,
          code: getApiErrorCode(positionData),
          message: getApiErrorMessage(positionData),
        })
        setCoverError({
          fallbackKey: 'coverPartialFailure',
          apiData: positionData,
          keepFallback: true,
        })

        return
      }

      if (positionData?.challenge) {
        setChallenge(positionData.challenge)

        setCoverPositionX(positionData.challenge.coverPositionX ?? 50)

        setCoverPositionY(positionData.challenge.coverPositionY ?? 50)
      }

      setCoverMessage(
        challenge.hasCoverImage ? 'coverReplaced' : 'coverRegistered',
      )
    } catch (err) {
      if (coverUploaded) {
        setCoverMessage('coverSaved')
        setCoverError(getLocalizedErrorKey(err, 'coverPartialFailure'))
      } else {
        setCoverError(getLocalizedErrorKey(err, 'coverSaveError'))
      }
    } finally {
      setCoverSaving(false)
    }
  }

  /*
   * 현재 등록된 대표사진 삭제
   */
  async function handleDeleteCoverImage() {
    if (
      anyCommonBusy ||
      translationSaving ||
      badgeTranslationSaving ||
      badgeTranslationLock.current
    )
      return
    if (!challenge || !challengeId) {
      return
    }

    if (!challenge.hasCoverImage) {
      setCoverError('coverNothingToDelete')

      return
    }

    const coverEditable =
      challenge.status === 'DRAFT' ||
      challenge.status === 'ACTIVE' ||
      challenge.status === 'PAUSED'

    if (!coverEditable) {
      setCoverError('coverDeleteLocked')

      return
    }

    const confirmed = window.confirm(t('confirmCoverDelete'))

    if (!confirmed) {
      return
    }

    const accessToken = getAccessToken()

    if (!accessToken) {
      return
    }

    setCoverDeleting(true)

    setCoverError('')

    setCoverMessage('')

    try {
      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}/cover`,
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
        throw localizedApiError(data, 'coverDeleteFailed', response.status)
      }

      if (data?.challenge) {
        setChallenge(data.challenge)
      }

      if (coverPreviewUrl) {
        URL.revokeObjectURL(coverPreviewUrl)
      }

      setSelectedCoverImage(null)

      setCoverPreviewUrl(null)

      setCoverPositionX(50)

      setCoverPositionY(50)

      const input = document.getElementById(
        'coverImage',
      ) as HTMLInputElement | null

      if (input) {
        input.value = ''
      }

      setCoverMessage('coverDeleted')
    } catch (err) {
      setCoverError(getLocalizedErrorKey(err, 'coverDeleteError'))
    } finally {
      setCoverDeleting(false)
    }
  }

  /*
   * 완료 배지 이미지 선택
   */
  function handleBadgeImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    setBadgeError('')
    setBadgeMessage('')

    if (!file) {
      return
    }

    if (!ALLOWED_BADGE_IMAGE_TYPES.has(file.type)) {
      event.target.value = ''

      setSelectedBadgeImage(null)

      setBadgePreviewUrl(null)

      setBadgeError('badgeInvalidImage')

      return
    }

    if (file.size <= 0) {
      event.target.value = ''

      setSelectedBadgeImage(null)

      setBadgePreviewUrl(null)

      setBadgeError('emptyImage')

      return
    }

    if (file.size > MAX_BADGE_IMAGE_SIZE) {
      event.target.value = ''

      setSelectedBadgeImage(null)

      setBadgePreviewUrl(null)

      setBadgeError('badgeTooLarge')

      return
    }

    if (badgePreviewUrl) {
      URL.revokeObjectURL(badgePreviewUrl)
    }

    setSelectedBadgeImage(file)

    setBadgePreviewUrl(URL.createObjectURL(file))

    setBadgeCenterType('IMAGE')

    /*
     * 새 이미지를 선택하면
     * 우선 기본 크기/중앙 위치에서 조정할 수 있게 한다.
     */
    setBadgeImageScale(100)

    setBadgeImagePositionX(50)

    setBadgeImagePositionY(50)
  }

  /*
   * 선택 중인 배지 이미지 취소
   */
  function handleCancelBadgeImageSelection() {
    if (badgePreviewUrl) {
      URL.revokeObjectURL(badgePreviewUrl)
    }

    setSelectedBadgeImage(null)

    setBadgePreviewUrl(null)

    setBadgeError('')

    setBadgeMessage('')

    /*
     * 선택을 취소하면
     * 현재 DB에 저장된 조정값으로 되돌린다.
     */
    setBadgeImageScale(challenge?.badgeImageScale ?? 100)

    setBadgeImagePositionX(challenge?.badgeImagePositionX ?? 50)

    setBadgeImagePositionY(challenge?.badgeImagePositionY ?? 50)

    const input = document.getElementById(
      'badgeImage',
    ) as HTMLInputElement | null

    if (input) {
      input.value = ''
    }
  }

  /*
   * 배지 이미지 크기와 위치를 기본값으로 되돌린다.
   */
  function resetBadgeImageTransform() {
    setBadgeImageScale(100)

    setBadgeImagePositionX(50)

    setBadgeImagePositionY(50)

    setBadgeError('')

    setBadgeMessage('')
  }

  /*
   * 난이도 / 색상 / 중앙 유형 / 이름 / 설명 /
   * 이미지 크기 / 이미지 위치 저장
   */
  async function handleSaveBadgeSettings() {
    if (
      anyCommonBusy ||
      translationSaving ||
      badgeTranslationSaving ||
      badgeTranslationLock.current
    )
      return
    if (!challenge || !challengeId) {
      return
    }

    if (challenge.status === 'ACTIVE') {
      setBadgeError('badgeActiveLocked')

      return
    }

    if (challenge.status === 'ENDED' || challenge.status === 'ARCHIVED') {
      setBadgeError('badgeClosedLocked')

      return
    }

    if (difficulty === null) {
      setBadgeError('difficultyRequired')

      return
    }

    if (!/^#[0-9A-Fa-f]{6}$/.test(badgeBorderColor)) {
      setBadgeError('colorInvalid')

      return
    }

    if (badgeTranslationDirty || (foreignLocale && badgeOriginalDirty)) return

    if (!foreignLocale && !badgeName.trim()) {
      setBadgeError('badgeNameRequired')

      return
    }

    if (!foreignLocale && !badgeDescription.trim()) {
      setBadgeError('badgeDescriptionRequired')

      return
    }

    if (badgeCenterType === 'ICON' && !badgeIcon) {
      setBadgeError('iconRequired')

      return
    }

    if (badgeImageScale < 40 || badgeImageScale > 100) {
      setBadgeError('scaleInvalid')

      return
    }

    if (badgeImagePositionX < 0 || badgeImagePositionX > 100) {
      setBadgeError('positionXInvalid')

      return
    }

    if (badgeImagePositionY < 0 || badgeImagePositionY > 100) {
      setBadgeError('positionYInvalid')

      return
    }

    const accessToken = getAccessToken()

    if (!accessToken) {
      return
    }

    setBadgeSaving(true)

    setBadgeError('')

    setBadgeMessage('')

    try {
      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}`,
        {
          method: 'PATCH',

          headers: {
            'Content-Type': 'application/json',

            Authorization: `Bearer ${accessToken}`,
          },

          body: JSON.stringify({
            difficulty,
            badgeBorderColor,
            badgeCenterType,
            badgeIcon: badgeCenterType === 'ICON' ? badgeIcon : null,
            ...(!foreignLocale
              ? {
                  badgeName: badgeName.trim(),
                  badgeDescription: badgeDescription.trim(),
                }
              : {}),

            badgeImageScale,
            badgeImagePositionX,
            badgeImagePositionY,
          }),
        },
      )

      if (response.status === 401) {
        handleUnauthorized()
        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw localizedApiError(data, 'badgeSaveFailed', response.status)
      }

      if (data?.challenge) {
        setChallenge(data.challenge)

        setDifficulty(data.challenge.difficulty ?? null)

        setBadgeBorderColor(data.challenge.badgeBorderColor ?? '#0EA5E9')

        setBadgeCenterType(data.challenge.badgeCenterType ?? 'ICON')

        setBadgeIcon(data.challenge.badgeIcon ?? 'PALACE')

        setBadgeName(data.challenge.badgeName ?? '')

        setBadgeDescription(data.challenge.badgeDescription ?? '')

        setBadgeImageScale(data.challenge.badgeImageScale ?? 100)

        setBadgeImagePositionX(data.challenge.badgeImagePositionX ?? 50)

        setBadgeImagePositionY(data.challenge.badgeImagePositionY ?? 50)
      }

      if (!foreignLocale)
        setBadgeTranslationReloadKey((previous) => previous + 1)
      setBadgeMessage('badgeSaved')
    } catch (err) {
      setBadgeError(getLocalizedErrorKey(err, 'badgeSaveError'))
    } finally {
      setBadgeSaving(false)
    }
  }

  /*
   * 배지 중앙 이미지 업로드 / 교체
   */
  async function handleSaveBadgeImage() {
    if (
      anyCommonBusy ||
      translationSaving ||
      badgeTranslationSaving ||
      badgeTranslationLock.current
    )
      return
    if (!challenge || !challengeId || !selectedBadgeImage) {
      setBadgeError('badgeImageRequired')

      return
    }

    if (challenge.status === 'ACTIVE') {
      setBadgeError('badgeImageActiveLocked')

      return
    }

    if (challenge.status === 'ENDED' || challenge.status === 'ARCHIVED') {
      setBadgeError('badgeClosedLocked')

      return
    }

    const accessToken = getAccessToken()

    if (!accessToken) {
      return
    }

    setBadgeImageSaving(true)

    setBadgeError('')

    setBadgeMessage('')

    try {
      const formData = new FormData()

      formData.append('badgeImage', selectedBadgeImage)

      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}/badge-image`,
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
        throw localizedApiError(data, 'badgeImageSaveFailed', response.status)
      }

      if (data?.challenge) {
        setChallenge(data.challenge)
      }

      if (badgePreviewUrl) {
        URL.revokeObjectURL(badgePreviewUrl)
      }

      setSelectedBadgeImage(null)

      setBadgePreviewUrl(null)

      const input = document.getElementById(
        'badgeImage',
      ) as HTMLInputElement | null

      if (input) {
        input.value = ''
      }

      setBadgeCenterType('IMAGE')

      setBadgeMessage(
        challenge.hasBadgeCenterImage
          ? 'badgeImageReplaced'
          : 'badgeImageRegistered',
      )
    } catch (err) {
      setBadgeError(getLocalizedErrorKey(err, 'badgeImageSaveError'))
    } finally {
      setBadgeImageSaving(false)
    }
  }

  /*
   * 현재 배지 중앙 이미지 제거
   */
  async function handleDeleteBadgeImage() {
    if (
      anyCommonBusy ||
      translationSaving ||
      badgeTranslationSaving ||
      badgeTranslationLock.current
    )
      return
    if (!challenge || !challengeId) {
      return
    }

    if (!challenge.hasBadgeCenterImage) {
      setBadgeError('badgeImageNothingToDelete')

      return
    }

    if (challenge.status === 'ACTIVE') {
      setBadgeError('badgeImageDeleteLocked')

      return
    }

    if (challenge.status === 'ENDED' || challenge.status === 'ARCHIVED') {
      setBadgeError('badgeClosedLocked')

      return
    }

    const confirmed = window.confirm(t('confirmBadgeDelete'))

    if (!confirmed) {
      return
    }

    const accessToken = getAccessToken()

    if (!accessToken) {
      return
    }

    setBadgeImageDeleting(true)

    setBadgeError('')

    setBadgeMessage('')

    try {
      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}/badge-image`,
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
        throw localizedApiError(data, 'badgeImageDeleteFailed', response.status)
      }

      if (data?.challenge) {
        setChallenge(data.challenge)
      }

      if (badgePreviewUrl) {
        URL.revokeObjectURL(badgePreviewUrl)
      }

      setSelectedBadgeImage(null)

      setBadgePreviewUrl(null)

      const input = document.getElementById(
        'badgeImage',
      ) as HTMLInputElement | null

      if (input) {
        input.value = ''
      }

      setBadgeMessage('badgeImageDeleted')
    } catch (err) {
      setBadgeError(getLocalizedErrorKey(err, 'badgeImageDeleteError'))
    } finally {
      setBadgeImageDeleting(false)
    }
  }

  /*
   * 기본 정보 저장
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!challenge || !challengeId) {
      return
    }

    const challengeEditable =
      challenge.status === 'DRAFT' ||
      challenge.status === 'ACTIVE' ||
      challenge.status === 'PAUSED'

    if (!challengeEditable) {
      setSaveError('challengeLocked')

      return
    }

    if (
      translationDirty ||
      badgeTranslationDirty ||
      badgeOriginalDirty ||
      translationSaving ||
      badgeTranslationSaving ||
      anyCommonBusy ||
      translationLock.current ||
      badgeTranslationLock.current
    )
      return

    const trimmedTitle = title.trim()

    if (!foreignLocale && trimmedTitle.length < 2) {
      setSaveError('titleTooShort')

      return
    }

    const datesEditable =
      challenge.status === 'DRAFT' || challenge.status === 'PAUSED'

    if (
      datesEditable &&
      startAt &&
      endAt &&
      new Date(startAt) >= new Date(endAt)
    ) {
      setSaveError('invalidPeriod')

      return
    }

    if (
      challenge.status === 'PAUSED' &&
      endAt &&
      new Date(endAt) <= new Date()
    ) {
      setSaveError('endMustBeFuture')

      return
    }

    const accessToken = getAccessToken()

    if (!accessToken) {
      return
    }

    setSaving(true)

    setSaveError('')

    try {
      const body: {
        title?: string
        description?: string | null
        region?: string | null
        routeMode: ChallengeRouteMode
        startAt?: string | null
        endAt?: string | null
      } = {
        ...(!foreignLocale
          ? {
              title: trimmedTitle,
              description: description.trim() || null,
              region: region.trim() || null,
            }
          : {}),
        routeMode,
      }

      /*
       * DRAFT와 PAUSED에서만
       * 운영기간을 서버로 전송한다.
       */
      if (datesEditable) {
        body.startAt = startAt ? new Date(startAt).toISOString() : null

        body.endAt = endAt ? new Date(endAt).toISOString() : null
      }

      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}`,
        {
          method: 'PATCH',

          headers: {
            'Content-Type': 'application/json',

            Authorization: `Bearer ${accessToken}`,
          },

          body: JSON.stringify(body),
        },
      )

      if (response.status === 401) {
        handleUnauthorized()
        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw localizedApiError(data, 'saveFailed', response.status)
      }

      router.push(`/institution/challenges/${challengeId}`)
    } catch (err) {
      setSaveError(getLocalizedErrorKey(err, 'saveError'))
    } finally {
      setSaving(false)
    }
  }

  function getStatusLabel(status: ChallengeStatus) {
    switch (status) {
      case 'DRAFT':
        return detailT('statuses.DRAFT')

      case 'ACTIVE':
        return detailT('statuses.OPEN')

      case 'PAUSED':
        return detailT('statuses.PAUSED')

      case 'ENDED':
        return detailT('statuses.ENDED')

      case 'ARCHIVED':
        return detailT('statuses.ARCHIVED')

      default:
        return status
    }
  }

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

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <p className="font-semibold text-slate-500">{detailT('loading')}</p>
      </main>
    )
  }

  if (error || !challenge) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="w-full max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            {t('accessDenied')}
          </h1>

          <p className="mt-3 text-red-600">
            {renderError(error || 'invalidChallenge')}
          </p>

          <Link
            href="/institution/challenges"
            className="mt-6 inline-block font-bold text-sky-600"
          >
            {`← ${detailT('backList')}`}
          </Link>
        </div>
      </main>
    )
  }

  const challengeEditable =
    challenge.status === 'DRAFT' ||
    challenge.status === 'ACTIVE' ||
    challenge.status === 'PAUSED'

  const datesEditable =
    challenge.status === 'DRAFT' || challenge.status === 'PAUSED'

  const coverEditable =
    challenge.status === 'DRAFT' ||
    challenge.status === 'ACTIVE' ||
    challenge.status === 'PAUSED'

  const coverBusy = anyCommonBusy || translationSaving || badgeTranslationSaving

  const displayedCoverImageUrl = coverPreviewUrl ?? challenge.coverImageUrl

  /*
   * 완료 배지는 DRAFT / PAUSED에서만 수정한다.
   */
  const badgeEditable =
    challenge.status === 'DRAFT' || challenge.status === 'PAUSED'

  const badgeBusy = anyCommonBusy || translationSaving || badgeTranslationSaving

  const previewBadgeName =
    foreignLocale &&
    !badgeOriginalDirty &&
    !badgeTranslationLoading &&
    !badgeTranslationError &&
    badgeName.trim()
      ? activeBadgeDraft?.name.trim() || badgeName.trim()
      : badgeName.trim()
  const previewBadgeDescription =
    foreignLocale &&
    !badgeOriginalDirty &&
    !badgeTranslationLoading &&
    !badgeTranslationError &&
    badgeDescription.trim()
      ? activeBadgeDraft?.description.trim() || badgeDescription.trim()
      : badgeDescription.trim()
  const badgeShape = getBadgeShape(activeMissionCount)

  const displayedBadgeImageUrl =
    badgePreviewUrl ?? challenge.badgeCenterImageUrl

  const selectedBadgeIcon =
    BADGE_ICON_OPTIONS.find((option) => option.value === badgeIcon)?.icon ??
    '⭐'

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-12">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          href={`/institution/challenges/${challenge.id}`}
          onClick={guardLeave}
          className="text-sm font-bold text-slate-500 transition hover:text-slate-800"
        >
          {t('backDetail')}
        </Link>

        <div className="mt-6">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-bold tracking-widest text-sky-600">
              EDIT CHALLENGE
            </p>

            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${getStatusStyle(
                challenge.status,
              )}`}
            >
              {getStatusLabel(challenge.status)}
            </span>
          </div>

          <h1 className="mt-3 text-3xl font-bold text-slate-900">
            {t('title')}
          </h1>

          <p className="mt-2 leading-7 text-slate-600">{t('description')}</p>
        </div>

        {challenge.status === 'ACTIVE' && (
          <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <p className="font-bold text-emerald-700">{t('activeTitle')}</p>

            <p className="mt-2 text-sm leading-6 text-emerald-700">
              {t('activeNotice')}
            </p>
          </div>
        )}

        {challenge.status === 'PAUSED' && (
          <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="font-bold text-amber-800">{t('pausedTitle')}</p>

            <p className="mt-2 text-sm leading-6 text-amber-700">
              {t('pausedNotice')}
            </p>
          </div>
        )}

        {(challenge.status === 'ENDED' || challenge.status === 'ARCHIVED') && (
          <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-5">
            <p className="font-bold text-red-700">{t('closedTitle')}</p>

            <p className="mt-2 text-sm leading-6 text-red-700">
              {t('closedNotice')}
            </p>
          </div>
        )}

        {/* 대표사진 관리 */}
        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold tracking-widest text-sky-600">
                COVER IMAGE
              </p>

              <h2 className="mt-2 text-xl font-bold text-slate-900">
                {newT('cover.title')}
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate-500">
                {t('coverDescription')}
              </p>
            </div>

            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-500">
              {challenge.hasCoverImage ? t('registered') : t('unregistered')}
            </span>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
            <div
              className={`relative aspect-16/7 w-full overflow-hidden ${
                displayedCoverImageUrl && coverEditable
                  ? 'cursor-crosshair'
                  : ''
              }`}
              onClick={
                displayedCoverImageUrl && coverEditable
                  ? handleCoverFocusClick
                  : undefined
              }
              title={
                displayedCoverImageUrl && coverEditable
                  ? newT('cover.focusClickTitle')
                  : undefined
              }
            >
              {displayedCoverImageUrl ? (
                <>
                  <img
                    src={displayedCoverImageUrl}
                    alt={publicT('coverAlt', {
                      name: foreignLocale
                        ? activeSaved?.title || challenge.title
                        : challenge.title,
                    })}
                    className="h-full w-full select-none object-cover"
                    style={{
                      objectPosition: `${coverPositionX}% ${coverPositionY}%`,
                    }}
                    draggable={false}
                  />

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

                  {coverEditable && (
                    <div className="pointer-events-none absolute right-4 top-4 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
                      {newT('cover.clickToFocus')}
                    </div>
                  )}
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-linear-to-br from-sky-50 to-slate-100 px-6 text-center">
                  <span className="text-5xl">🏞️</span>

                  <p className="mt-4 font-bold text-slate-500">
                    {t('coverEmpty')}
                  </p>

                  <p className="mt-1 text-sm text-slate-400">
                    {t('coverEmptyHint')}
                  </p>
                </div>
              )}

              {coverPreviewUrl && (
                <div className="pointer-events-none absolute left-4 top-4 rounded-full bg-sky-600 px-3 py-1 text-xs font-bold text-white shadow">
                  {t('coverNewPreview')}
                </div>
              )}
            </div>

            {displayedCoverImageUrl && (
              <div className="border-t border-slate-200 bg-white px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      {newT('cover.focusTitle')}
                    </p>

                    <p className="mt-1 max-w-lg text-xs leading-5 text-slate-500">
                      {t('coverFocusDescription')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={resetCoverFocus}
                    disabled={!coverEditable || coverBusy}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    {newT('cover.resetFocus')}
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="rounded-lg bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700">
                    {newT('cover.positionX', {
                      value: formatPercent(coverPositionX, 1),
                    })}
                  </span>

                  <span className="rounded-lg bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700">
                    {newT('cover.positionY', {
                      value: formatPercent(coverPositionY, 1),
                    })}
                  </span>
                </div>

                {selectedCoverImage ? (
                  <p className="mt-3 text-xs font-semibold leading-5 text-sky-600">
                    {t('coverFocusSaveHint')}
                  </p>
                ) : (
                  challenge.hasCoverImage && (
                    <button
                      type="button"
                      onClick={handleSaveCoverPosition}
                      disabled={!coverEditable || coverBusy}
                      className="mt-4 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {coverPositionSaving
                        ? t('coverFocusSaving')
                        : t('coverFocusSave')}
                    </button>
                  )
                )}
              </div>
            )}

            {selectedCoverImage && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-700">
                    {selectedCoverImage.name}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    {formatImageSize(selectedCoverImage.size)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCancelCoverSelection}
                  disabled={coverBusy}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {newT('cover.cancelSelection')}
                </button>
              </div>
            )}
          </div>

          <div className="mt-5">
            <input
              id="coverImage"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleCoverImageChange}
              disabled={!coverEditable || coverBusy}
              className="hidden"
            />

            <div className="flex flex-wrap gap-3">
              <label
                htmlFor="coverImage"
                className={`rounded-xl border px-5 py-3 text-sm font-bold transition ${
                  coverEditable && !coverBusy
                    ? 'cursor-pointer border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                }`}
              >
                {challenge.hasCoverImage
                  ? newT('cover.changeImage')
                  : t('coverSelect')}
              </label>

              {selectedCoverImage && (
                <button
                  type="button"
                  onClick={handleSaveCoverImage}
                  disabled={!coverEditable || coverBusy}
                  className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {coverSaving
                    ? t('coverSaving')
                    : challenge.hasCoverImage
                      ? t('coverReplace')
                      : t('coverRegister')}
                </button>
              )}

              {challenge.hasCoverImage && !selectedCoverImage && (
                <button
                  type="button"
                  onClick={handleDeleteCoverImage}
                  disabled={!coverEditable || coverBusy}
                  className="rounded-xl border border-red-200 bg-white px-5 py-3 text-sm font-bold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                >
                  {coverDeleting ? t('coverDeleting') : t('coverDelete')}
                </button>
              )}
            </div>

            <p className="mt-3 text-xs leading-5 text-slate-500">
              {newT('cover.fileLimit')}
            </p>

            {challenge.status === 'ACTIVE' && (
              <p className="mt-2 text-xs font-semibold text-emerald-600">
                {t('coverActiveHint')}
              </p>
            )}
          </div>

          {coverMessage && (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-sm font-semibold text-emerald-700">
                {t(coverMessage)}
              </p>
            </div>
          )}

          {coverError && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-semibold text-red-700">
                {renderError(coverError)}
              </p>
            </div>
          )}
        </section>

        {/* 완료 배지 설정 */}
        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold tracking-widest text-violet-600">
                COMPLETION BADGE
              </p>

              <h2 className="mt-2 text-xl font-bold text-slate-900">
                {t('badgeTitle')}
              </h2>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                {t('badgeIntro')}
              </p>
              {foreignLocale && (
                <p className="mt-2 text-xs text-slate-500">
                  {copy.badgeOriginal} {badgeCopy.separate}
                </p>
              )}
            </div>

            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                badgeEditable
                  ? 'bg-violet-50 text-violet-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {badgeEditable ? t('badgeEditable') : t('badgeLocked')}
            </span>
          </div>

          {challenge.status === 'ACTIVE' && (
            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-bold text-amber-800">
                {t('badgeActiveTitle')}
              </p>

              <p className="mt-1 text-xs leading-5 text-amber-700">
                {t('badgeActiveNotice')}
              </p>
            </div>
          )}

          <div className="mt-6 grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="lg:sticky lg:top-6 lg:self-start">
              <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
                <p className="text-xs font-bold tracking-widest text-slate-400">
                  LIVE PREVIEW
                </p>

                <div className="mt-5 flex justify-center">
                  <BadgePreview
                    shape={badgeShape}
                    borderColor={badgeBorderColor}
                    centerType={badgeCenterType}
                    icon={selectedBadgeIcon}
                    imageUrl={displayedBadgeImageUrl}
                    imageScale={badgeImageScale}
                    imagePositionX={badgeImagePositionX}
                    imagePositionY={badgeImagePositionY}
                  />
                </div>

                <div className="mt-5 text-center">
                  <p className="font-black text-slate-900">
                    {previewBadgeName || t('badgeName')}
                  </p>
                  {foreignLocale &&
                    badgeName.trim() &&
                    previewBadgeName !== badgeName.trim() && (
                      <p className="mt-1 wrap-break-word text-sm font-medium text-slate-700">
                        {badgeName.trim()}
                      </p>
                    )}
                  {foreignLocale && (
                    <p className="mt-2 text-xs text-slate-500">
                      {badgeCopy.draftPreview}
                    </p>
                  )}

                  <p className="mt-2 text-lg tracking-wider text-amber-500">
                    {difficulty ? '★'.repeat(difficulty) : t('difficultyUnset')}
                  </p>

                  <p className="mt-3 text-xs leading-5 text-slate-500">
                    {previewBadgeDescription || t('badgeDefaultDescription')}
                  </p>
                </div>
              </div>

              {badgeCenterType === 'IMAGE' && displayedBadgeImageUrl && (
                <div className="mt-4 rounded-2xl border border-violet-100 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        {t('transformTitle')}
                      </p>

                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        {t('transformDescription')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={resetBadgeImageTransform}
                      disabled={!badgeEditable || badgeBusy}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      {t('resetTransform')}
                    </button>
                  </div>

                  <div className="mt-5">
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="badgeImageScale"
                        className="text-xs font-bold text-slate-700"
                      >
                        {t('imageScale')}
                      </label>

                      <span className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700">
                        {formatPercent(badgeImageScale)}
                      </span>
                    </div>

                    <input
                      id="badgeImageScale"
                      type="range"
                      min="40"
                      max="100"
                      step="1"
                      value={badgeImageScale}
                      onChange={(event) =>
                        setBadgeImageScale(Number(event.target.value))
                      }
                      disabled={!badgeEditable || badgeBusy}
                      className="mt-3 w-full accent-violet-600 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div className="mt-5">
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="badgeImagePositionX"
                        className="text-xs font-bold text-slate-700"
                      >
                        {t('imageX')}
                      </label>

                      <span className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700">
                        {formatPercent(badgeImagePositionX)}
                      </span>
                    </div>

                    <input
                      id="badgeImagePositionX"
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={badgeImagePositionX}
                      onChange={(event) =>
                        setBadgeImagePositionX(Number(event.target.value))
                      }
                      disabled={!badgeEditable || badgeBusy}
                      className="mt-3 w-full accent-violet-600 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div className="mt-5">
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="badgeImagePositionY"
                        className="text-xs font-bold text-slate-700"
                      >
                        {t('imageY')}
                      </label>

                      <span className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700">
                        {formatPercent(badgeImagePositionY)}
                      </span>
                    </div>

                    <input
                      id="badgeImagePositionY"
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={badgeImagePositionY}
                      onChange={(event) =>
                        setBadgeImagePositionY(Number(event.target.value))
                      }
                      disabled={!badgeEditable || badgeBusy}
                      className="mt-3 w-full accent-violet-600 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              )}

              <div className="mt-4 rounded-2xl border border-violet-100 bg-violet-50 p-4">
                <p className="text-xs font-bold text-violet-700">
                  {t('activeMissions')}
                </p>

                <p className="mt-1 text-2xl font-black text-violet-900">
                  {t('missionCount', { count: activeMissionCount })}
                </p>

                <p className="mt-2 text-xs leading-5 text-violet-700">
                  {t('automaticShape', {
                    shape: badgeT(`shapes.${badgeShape}`),
                  })}
                </p>
              </div>
            </div>

            <div>
              {/* 난이도 */}
              <div>
                <p className="text-sm font-bold text-slate-800">
                  {t('difficulty')}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {t('difficultyHint')}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((value) => {
                    const selected = difficulty === value

                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setDifficulty(value)}
                        disabled={!badgeEditable || badgeBusy}
                        className={`rounded-xl border px-4 py-2 text-sm font-black transition ${
                          selected
                            ? 'border-amber-400 bg-amber-50 text-amber-600'
                            : 'border-slate-200 bg-white text-slate-400 hover:border-amber-300'
                        } disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
                      >
                        {'★'.repeat(value)}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* 배지 이름 및 설명: 원본과 외국어 번역을 분리 */}
              {foreignLocale &&
                (badgeTranslationLoading ||
                  badgeTranslationError ||
                  badgeOriginalDirty) && (
                  <div className="mt-6 rounded-xl bg-sky-50 p-3 text-xs leading-5 text-sky-700">
                    {badgeTranslationLoading && (
                      <p role="status">{copy.loading}</p>
                    )}
                    {badgeTranslationError && (
                      <div role="alert">
                        <p>{copy.failed}</p>
                        <button
                          type="button"
                          onClick={reloadBadgeTranslations}
                          disabled={badgeBusy || badgeTranslationLoading}
                          className="mt-2 rounded-lg border bg-white px-3 py-2 font-bold disabled:opacity-50"
                        >
                          {copy.retry}
                        </button>
                      </div>
                    )}
                    {badgeOriginalDirty && <p>{badgeCopy.originalRequired}</p>}
                  </div>
                )}
              {BADGE_TRANSLATION_FIELDS.map((field) => {
                const isName = field === 'name'
                const original = isName ? badgeName : badgeDescription
                const persistedOriginal = isName
                  ? challenge.badgeName
                  : challenge.badgeDescription
                const value = foreignLocale
                  ? (activeBadgeDraft?.[field] ?? '')
                  : original
                const limit = foreignLocale
                  ? BADGE_TRANSLATION_LIMITS[field]
                  : isName
                    ? 100
                    : 500
                const disabled = foreignLocale
                  ? !challengeEditable ||
                    badgeTranslationDisabled ||
                    (!persistedOriginal?.trim() && !value)
                  : !badgeEditable || badgeBusy || badgeTranslationDirty
                const inputId = isName ? 'badgeName' : 'badgeDescription'
                const label = t(inputId)
                const change = (value: string) => {
                  if (foreignLocale) editBadgeTranslation(field, value)
                  else if (isName) setBadgeName(value)
                  else setBadgeDescription(value)
                }
                const inputClass =
                  'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:bg-slate-100'
                return (
                  <div key={field} className="mt-6">
                    <label
                      htmlFor={inputId}
                      className="text-sm font-bold text-slate-800"
                    >
                      {label}
                    </label>
                    {isName ? (
                      <input
                        id={inputId}
                        type="text"
                        value={value}
                        maxLength={limit}
                        disabled={disabled}
                        onChange={(event) => change(event.target.value)}
                        placeholder={
                          foreignLocale
                            ? copy.missing
                            : t('badgeNamePlaceholder')
                        }
                        className={inputClass}
                      />
                    ) : (
                      <textarea
                        id={inputId}
                        rows={4}
                        value={value}
                        maxLength={limit}
                        disabled={disabled}
                        onChange={(event) => change(event.target.value)}
                        placeholder={
                          foreignLocale
                            ? copy.missing
                            : t('badgeDescriptionPlaceholder')
                        }
                        className={`${inputClass} resize-y`}
                      />
                    )}
                    <p className="mt-1 text-right text-xs text-slate-400">
                      {format.number(value.length)} / {format.number(limit)}
                    </p>
                    {foreignLocale && (
                      <div className="mt-2 rounded-lg bg-slate-50 p-3">
                        <p className="text-xs font-semibold text-slate-500">
                          {badgeCopy.original}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap wrap-break-word text-sm font-medium text-slate-700">
                          {persistedOriginal || '—'}
                        </p>
                        {!persistedOriginal?.trim() && (
                          <p className="mt-1 text-xs text-amber-700">
                            {badgeCopy.originalRequired}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
              {badgeTranslationDirty && (
                <p className="mt-3 text-sm text-amber-700">{copy.unsaved}</p>
              )}
              {foreignLocale && (
                <div className="mt-5 border-b border-slate-100 pb-5">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void saveBadgeTranslation()}
                      disabled={
                        !challengeEditable ||
                        badgeTranslationDisabled ||
                        !activeBadgeDirty
                      }
                      className="rounded-xl bg-violet-600 px-4 py-3 text-sm font-bold text-white disabled:bg-slate-300"
                    >
                      {badgeTranslationSaving ? t('saving') : badgeCopy.save}
                    </button>
                    <button
                      type="button"
                      onClick={discardBadgeTranslation}
                      disabled={
                        badgeTranslationSaving ||
                        badgeTranslationLoading ||
                        badgeBusy ||
                        !activeBadgeDirty
                      }
                      className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-700 disabled:opacity-50"
                    >
                      {copy.reset}
                    </button>
                  </div>
                  {badgeTranslationSavedLocale === foreignLocale && (
                    <p role="status" className="mt-2 text-sm text-emerald-700">
                      {copy.saved}
                    </p>
                  )}
                  <Link
                    href={`/institution/challenges/${challenge.id}/translations`}
                    onClick={guardLeave}
                    className="mt-3 inline-block text-sm font-bold text-sky-700 hover:underline"
                  >
                    {badgeCopy.manage}
                  </Link>
                </div>
              )}

              {/* 테두리 색상 */}
              <div className="mt-6">
                <p className="text-sm font-bold text-slate-800">
                  {t('borderColor')}
                </p>

                <div className="mt-3 flex items-center gap-3">
                  <input
                    type="color"
                    value={badgeBorderColor}
                    onChange={(event) =>
                      setBadgeBorderColor(event.target.value)
                    }
                    disabled={!badgeEditable || badgeBusy}
                    className="h-12 w-16 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 disabled:cursor-not-allowed"
                  />

                  <input
                    type="text"
                    value={badgeBorderColor}
                    onChange={(event) =>
                      setBadgeBorderColor(event.target.value.toUpperCase())
                    }
                    disabled={!badgeEditable || badgeBusy}
                    maxLength={7}
                    className="w-32 rounded-xl border border-slate-300 bg-white px-4 py-3 font-mono text-sm font-bold text-slate-700 outline-none focus:border-violet-500 disabled:cursor-not-allowed disabled:bg-slate-100"
                  />
                </div>
              </div>

              {/* 중앙 디자인 선택 */}
              <div className="mt-6">
                <p className="text-sm font-bold text-slate-800">
                  {t('centerDesign')}
                </p>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setBadgeCenterType('ICON')}
                    disabled={!badgeEditable || badgeBusy}
                    className={`rounded-2xl border p-4 text-left transition ${
                      badgeCenterType === 'ICON'
                        ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-100'
                        : 'border-slate-200 bg-white hover:border-violet-300'
                    } disabled:cursor-not-allowed disabled:bg-slate-100`}
                  >
                    <p className="font-bold text-slate-900">
                      {t('defaultIcon')}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      {t('defaultIconDescription')}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBadgeCenterType('IMAGE')}
                    disabled={!badgeEditable || badgeBusy}
                    className={`rounded-2xl border p-4 text-left transition ${
                      badgeCenterType === 'IMAGE'
                        ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-100'
                        : 'border-slate-200 bg-white hover:border-violet-300'
                    } disabled:cursor-not-allowed disabled:bg-slate-100`}
                  >
                    <p className="font-bold text-slate-900">
                      {t('customImage')}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      {t('customImageDescription')}
                    </p>
                  </button>
                </div>
              </div>

              {/* 기본 아이콘 선택 */}
              {badgeCenterType === 'ICON' && (
                <div className="mt-5">
                  <p className="text-sm font-bold text-slate-800">
                    {t('selectIcon')}
                  </p>

                  <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
                    {BADGE_ICON_OPTIONS.map((option) => {
                      const selected = badgeIcon === option.value

                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setBadgeIcon(option.value)}
                          disabled={!badgeEditable || badgeBusy}
                          title={t(option.label)}
                          className={`rounded-2xl border p-3 text-center transition ${
                            selected
                              ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-100'
                              : 'border-slate-200 bg-white hover:border-violet-300'
                          } disabled:cursor-not-allowed disabled:bg-slate-100`}
                        >
                          <span className="text-2xl">{option.icon}</span>

                          <p className="mt-1 text-[11px] font-bold text-slate-600">
                            {t(option.label)}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* 직접 이미지 */}
              {badgeCenterType === 'IMAGE' && (
                <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        {t('centerImage')}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {newT('cover.fileLimit')}
                      </p>
                    </div>

                    <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-500">
                      {challenge.hasBadgeCenterImage
                        ? t('registered')
                        : t('unregistered')}
                    </span>
                  </div>

                  {displayedBadgeImageUrl && (
                    <div className="mt-4 flex justify-center">
                      <img
                        src={displayedBadgeImageUrl}
                        alt={t('centerImageAlt')}
                        className="h-28 w-28 rounded-2xl border border-slate-200 bg-white object-cover"
                      />
                    </div>
                  )}

                  {selectedBadgeImage && (
                    <div className="mt-4 rounded-xl bg-white p-3">
                      <p className="truncate text-sm font-bold text-slate-700">
                        {selectedBadgeImage.name}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        {formatImageSize(selectedBadgeImage.size)}
                      </p>
                    </div>
                  )}

                  <input
                    id="badgeImage"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleBadgeImageChange}
                    disabled={!badgeEditable || badgeBusy}
                    className="hidden"
                  />

                  <div className="mt-4 flex flex-wrap gap-2">
                    <label
                      htmlFor="badgeImage"
                      className={`rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
                        badgeEditable && !badgeBusy
                          ? 'cursor-pointer border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                      }`}
                    >
                      {challenge.hasBadgeCenterImage
                        ? t('chooseAnotherImage')
                        : t('chooseImage')}
                    </label>

                    {selectedBadgeImage && (
                      <>
                        <button
                          type="button"
                          onClick={handleSaveBadgeImage}
                          disabled={!badgeEditable || badgeBusy}
                          className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          {badgeImageSaving
                            ? t('imageSaving')
                            : challenge.hasBadgeCenterImage
                              ? t('imageReplace')
                              : t('imageRegister')}
                        </button>

                        <button
                          type="button"
                          onClick={handleCancelBadgeImageSelection}
                          disabled={badgeBusy}
                          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed"
                        >
                          {newT('cover.cancelSelection')}
                        </button>
                      </>
                    )}

                    {challenge.hasBadgeCenterImage && !selectedBadgeImage && (
                      <button
                        type="button"
                        onClick={handleDeleteBadgeImage}
                        disabled={!badgeEditable || badgeBusy}
                        className="rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        {badgeImageDeleting
                          ? t('imageDeleting')
                          : t('imageDelete')}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {badgeMessage && (
                <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm font-semibold text-emerald-700">
                    {t(badgeMessage)}
                  </p>
                </div>
              )}

              {badgeError && (
                <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
                  <p className="text-sm font-semibold text-red-700">
                    {renderError(badgeError)}
                  </p>
                </div>
              )}

              <div className="mt-6 flex justify-end border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={handleSaveBadgeSettings}
                  disabled={
                    !badgeEditable ||
                    badgeBusy ||
                    badgeTranslationDirty ||
                    (!!foreignLocale && badgeOriginalDirty)
                  }
                  className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {badgeSaving
                    ? t('badgeSaving')
                    : foreignLocale
                      ? badgeCopy.common
                      : t('badgeSave')}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 기본정보 수정 */}
        <form
          onSubmit={handleSubmit}
          onKeyDown={(event) => {
            if (
              foreignLocale &&
              event.key === 'Enter' &&
              event.target instanceof HTMLInputElement &&
              ['title', 'region'].includes(event.target.id)
            )
              event.preventDefault()
          }}
          className="mt-8 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm"
        >
          <div className="mb-5 rounded-xl bg-sky-50 p-4 text-sm leading-6 text-sky-700">
            {foreignLocale ? copy.foreign : copy.hint}
            {foreignLocale && translationLoading && (
              <p role="status">{copy.loading}</p>
            )}
            {foreignLocale && translationError && (
              <div role="alert" className="mt-2 text-red-700">
                <p>{copy.failed}</p>
                <button
                  type="button"
                  onClick={reloadTranslations}
                  disabled={
                    translationLoading || translationSaving || anyCommonBusy
                  }
                  className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold disabled:opacity-50"
                >
                  {copy.retry}
                </button>
              </div>
            )}
          </div>
          <div>
            <label htmlFor="title" className="text-sm font-bold text-slate-800">
              {newT('fields.title')}
            </label>

            <input
              id="title"
              type="text"
              value={foreignLocale ? (activeDraft?.title ?? '') : title}
              onChange={(event) =>
                foreignLocale
                  ? editTranslation('title', event.target.value)
                  : setTitle(event.target.value)
              }
              disabled={
                !challengeEditable ||
                anyCommonBusy ||
                translationSaving ||
                badgeTranslationSaving ||
                (!!foreignLocale && translationDisabled)
              }
              maxLength={foreignLocale ? TRANSLATION_LIMITS.title : 100}
              required={!foreignLocale}
              placeholder={foreignLocale ? copy.missing : undefined}
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />

            <p className="mt-1 text-right text-xs text-slate-400">
              {format.number(
                foreignLocale ? (activeDraft?.title.length ?? 0) : title.length,
              )}{' '}
              / {format.number(foreignLocale ? TRANSLATION_LIMITS.title : 100)}
            </p>
          </div>

          <div className="mt-6">
            <label
              htmlFor="description"
              className="text-sm font-bold text-slate-800"
            >
              {newT('fields.description')}
            </label>

            <textarea
              id="description"
              value={
                foreignLocale ? (activeDraft?.description ?? '') : description
              }
              onChange={(event) =>
                foreignLocale
                  ? editTranslation('description', event.target.value)
                  : setDescription(event.target.value)
              }
              disabled={
                !challengeEditable ||
                anyCommonBusy ||
                translationSaving ||
                badgeTranslationSaving ||
                (!!foreignLocale && translationDisabled)
              }
              maxLength={foreignLocale ? TRANSLATION_LIMITS.description : 2000}
              rows={7}
              placeholder={foreignLocale ? copy.missing : undefined}
              className="mt-2 w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />

            <p className="mt-1 text-right text-xs text-slate-400">
              {format.number(
                foreignLocale
                  ? (activeDraft?.description.length ?? 0)
                  : description.length,
              )}{' '}
              /{' '}
              {format.number(
                foreignLocale ? TRANSLATION_LIMITS.description : 2000,
              )}
            </p>
          </div>

          <div className="mt-6">
            <label
              htmlFor="region"
              className="text-sm font-bold text-slate-800"
            >
              {newT('fields.region')}
            </label>

            <input
              id="region"
              type="text"
              value={foreignLocale ? (activeDraft?.region ?? '') : region}
              onChange={(event) =>
                foreignLocale
                  ? editTranslation('region', event.target.value)
                  : setRegion(event.target.value)
              }
              disabled={
                !challengeEditable ||
                anyCommonBusy ||
                translationSaving ||
                badgeTranslationSaving ||
                (!!foreignLocale && translationDisabled)
              }
              maxLength={foreignLocale ? TRANSLATION_LIMITS.region : 100}
              placeholder={
                foreignLocale ? copy.missing : t('regionPlaceholder')
              }
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          {translationDirty && (
            <p className="mt-4 text-sm text-amber-700">{copy.unsaved}</p>
          )}
          {foreignLocale && (
            <div className="mt-5 border-b border-slate-100 pb-5">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void saveTranslation()}
                  disabled={
                    !challengeEditable || translationDisabled || !activeDirty
                  }
                  className="rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white disabled:bg-slate-300"
                >
                  {translationSaving ? t('saving') : copy.save}
                </button>
                <button
                  type="button"
                  onClick={discardTranslation}
                  disabled={translationDisabled || !activeDirty}
                  className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700 disabled:opacity-50"
                >
                  {copy.reset}
                </button>
              </div>
              {translationSavedLocale === foreignLocale && (
                <p role="status" className="mt-2 text-sm text-emerald-700">
                  {copy.saved}
                </p>
              )}
            </div>
          )}

          <div className="mt-6">
            <div>
              <p className="text-sm font-bold text-slate-800">
                {t('routeTitle')}
              </p>

              <p className="mt-1 text-xs leading-5 text-slate-500">
                {t('routeDescription')}
              </p>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {(
                [
                  {
                    value: 'WALKING',
                    label: publicT('walking'),
                    icon: '🚶',
                    description: t('walkingDescription'),
                  },
                  {
                    value: 'CYCLING',
                    label: publicT('cycling'),
                    icon: '🚲',
                    description: t('cyclingDescription'),
                  },
                  {
                    value: 'DRIVING',
                    label: publicT('driving'),
                    icon: '🚗',
                    description: t('drivingDescription'),
                  },
                ] satisfies Array<{
                  value: ChallengeRouteMode
                  label: string
                  icon: string
                  description: string
                }>
              ).map((option) => {
                const selected = routeMode === option.value

                return (
                  <label
                    key={option.value}
                    className={`rounded-2xl border p-4 transition ${
                      !challengeEditable ||
                      anyCommonBusy ||
                      translationSaving ||
                      badgeTranslationSaving
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-70'
                        : selected
                          ? 'cursor-pointer border-sky-500 bg-sky-50 ring-2 ring-sky-100'
                          : 'cursor-pointer border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="routeMode"
                      value={option.value}
                      checked={selected}
                      onChange={() => setRouteMode(option.value)}
                      disabled={
                        !challengeEditable ||
                        anyCommonBusy ||
                        translationSaving ||
                        badgeTranslationSaving
                      }
                      className="sr-only"
                    />

                    <div className="flex items-center gap-3">
                      <span className="text-2xl" aria-hidden="true">
                        {option.icon}
                      </span>

                      <div>
                        <p
                          className={`text-sm font-bold ${
                            selected ? 'text-sky-700' : 'text-slate-800'
                          }`}
                        >
                          {option.label}
                        </p>

                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          {option.description}
                        </p>
                      </div>
                    </div>
                  </label>
                )
              })}
            </div>

            {challenge.status === 'ACTIVE' && (
              <p className="mt-3 text-xs font-semibold text-emerald-600">
                {t('routeActiveHint')}
              </p>
            )}
          </div>

          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-800">
                {newT('fields.period')}
              </p>

              {challenge.status === 'ACTIVE' && (
                <span className="text-xs font-bold text-amber-600">
                  {t('periodLocked')}
                </span>
              )}

              {challenge.status === 'PAUSED' && (
                <span className="text-xs font-bold text-amber-700">
                  {t('periodPaused')}
                </span>
              )}
            </div>

            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="startAt"
                  className="text-xs font-bold text-slate-600"
                >
                  {detailT('startAt')}
                </label>

                <input
                  id="startAt"
                  type="datetime-local"
                  value={startAt}
                  onChange={(event) => setStartAt(event.target.value)}
                  disabled={
                    !datesEditable ||
                    anyCommonBusy ||
                    translationSaving ||
                    badgeTranslationSaving
                  }
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="endAt"
                  className="text-xs font-bold text-slate-600"
                >
                  {detailT('endAt')}
                </label>

                <input
                  id="endAt"
                  type="datetime-local"
                  value={endAt}
                  onChange={(event) => setEndAt(event.target.value)}
                  disabled={
                    !datesEditable ||
                    anyCommonBusy ||
                    translationSaving ||
                    badgeTranslationSaving
                  }
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
            </div>

            {datesEditable && (
              <p className="mt-3 text-xs leading-5 text-slate-500">
                {t('periodHint')}
              </p>
            )}
          </div>

          {saveError && (
            <div className="mt-6 rounded-xl bg-red-50 p-4">
              <p className="text-sm font-semibold text-red-700">
                {renderError(saveError)}
              </p>
            </div>
          )}

          <div className="mt-8 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-6">
            <Link
              href={`/institution/challenges/${challenge.id}`}
              onClick={guardLeave}
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-bold text-slate-700 transition hover:bg-slate-50"
            >
              {newT('actions.cancel')}
            </Link>

            <button
              type="submit"
              disabled={
                !challengeEditable ||
                anyCommonBusy ||
                translationSaving ||
                badgeTranslationSaving ||
                badgeTranslationDirty ||
                badgeOriginalDirty ||
                translationDirty
              }
              className={`rounded-xl px-6 py-3 font-bold transition ${
                !challengeEditable ||
                anyCommonBusy ||
                translationSaving ||
                badgeTranslationSaving ||
                badgeTranslationDirty ||
                badgeOriginalDirty ||
                translationDirty
                  ? 'cursor-not-allowed bg-slate-200 text-slate-500'
                  : 'bg-sky-600 text-white hover:bg-sky-700'
              }`}
            >
              {saving ? t('saving') : foreignLocale ? copy.common : t('save')}
            </button>
          </div>
        </form>
      </div>
    </main>
  )
}

/*
 * ACTIVE Mission 수에 따른 자동 배지 형태
 */
function getBadgeShape(activeMissionCount: number): BadgeShape {
  if (activeMissionCount <= 2) {
    return 'CIRCLE'
  }

  if (activeMissionCount === 3) {
    return 'TRIANGLE'
  }

  if (activeMissionCount === 4) {
    return 'DIAMOND'
  }

  if (activeMissionCount === 5) {
    return 'PENTAGON'
  }

  if (activeMissionCount === 6) {
    return 'HEXAGON'
  }

  return 'SHIELD'
}

/*
 * SVG 기반 완료 배지 실시간 미리보기
 */
function BadgePreview({
  shape,
  borderColor,
  centerType,
  icon,
  imageUrl,
  imageScale,
  imagePositionX,
  imagePositionY,
}: {
  shape: BadgeShape
  borderColor: string
  centerType: BadgeCenterType
  icon: string
  imageUrl: string | null
  imageScale: number
  imagePositionX: number
  imagePositionY: number
}) {
  const t = useTranslations('EditChallenge')
  const badgeT = useTranslations('BadgeCabinet')

  const path = getBadgeSvgPath(shape)

  const baseImageSize = 176

  const scaledImageSize = baseImageSize * (imageScale / 100)

  const movableSpace = baseImageSize - scaledImageSize

  const imageX = 12 + movableSpace * (imagePositionX / 100)

  const imageY = 12 + movableSpace * (imagePositionY / 100)

  return (
    <div className="relative h-52 w-52">
      <svg
        viewBox="0 0 200 200"
        className="h-full w-full drop-shadow-lg"
        role="img"
        aria-label={t('badgePreviewAlt', { shape: badgeT(`shapes.${shape}`) })}
      >
        <defs>
          <clipPath id="badge-preview-clip">
            <path d={path} />
          </clipPath>
        </defs>

        <path d={path} fill="#FFFFFF" />

        {centerType === 'IMAGE' && imageUrl && (
          <image
            href={imageUrl}
            x={imageX}
            y={imageY}
            width={scaledImageSize}
            height={scaledImageSize}
            preserveAspectRatio="xMidYMid slice"
            clipPath="url(#badge-preview-clip)"
          />
        )}

        <path
          d={path}
          fill="none"
          stroke={borderColor}
          strokeWidth="12"
          strokeLinejoin="round"
        />
      </svg>

      {centerType === 'ICON' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="text-6xl" aria-hidden="true">
            {icon}
          </span>
        </div>
      )}

      {centerType === 'IMAGE' && !imageUrl && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="text-6xl" aria-hidden="true">
            🖼️
          </span>
        </div>
      )}
    </div>
  )
}

/*
 * 각 배지 형태의 SVG 경로
 */
function getBadgeSvgPath(shape: BadgeShape) {
  switch (shape) {
    case 'CIRCLE':
      return 'M100 18 A82 82 0 1 1 99.99 18 Z'

    case 'TRIANGLE':
      return 'M100 18 L178 160 L22 160 Z'

    case 'DIAMOND':
      return 'M100 15 L180 100 L100 185 L20 100 Z'

    case 'PENTAGON':
      return 'M100 15 L181 74 L150 170 L50 170 L19 74 Z'

    case 'HEXAGON':
      return 'M55 22 L145 22 L188 100 L145 178 L55 178 L12 100 Z'

    case 'SHIELD':
      return 'M100 14 L174 40 L166 113 C160 151 135 174 100 188 C65 174 40 151 34 113 L26 40 Z'
  }
}

function toDateTimeLocal(value: string | null) {
  if (!value) {
    return ''
  }

  const date = new Date(value)

  const timezoneOffset = date.getTimezoneOffset()

  const localDate = new Date(date.getTime() - timezoneOffset * 60 * 1000)

  return localDate.toISOString().slice(0, 16)
}
