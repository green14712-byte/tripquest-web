'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from 'next-intl'

import { API_BASE_URL } from '../lib/api'

type TranslationLocale = 'en' | 'ja' | 'zh-CN'

type TranslationSource = 'MANUAL' | 'AUTO'

type BadgeField = 'name' | 'description'

type TranslationField = {
  value: string | null
  source: TranslationSource | null
  sourceHash: string | null
}

type BadgeTranslation = {
  locale: TranslationLocale
  name: TranslationField
  description: TranslationField
}

type BadgeOriginal = {
  name: string | null
  description: string | null
}

type BadgeTranslationResponse = {
  challengeId: number
  badgeVersionId?: number
  version?: number
  original: BadgeOriginal
  translations: BadgeTranslation[]
  autoTranslationConfigured: boolean
}

type BadgeDraft = {
  name: string
  description: string
}

type ManualTranslationInput = {
  name?: string | null
  description?: string | null
}

type AutoTranslationResult = {
  locale: TranslationLocale
  translatedCount: number
  failedCount: number
}

type Operation = 'save' | 'auto' | 'all' | null

type Props = {
  challengeId: number

  /*
   * badgeVersionId 미지정:
   * 현재 Challenge 배지 설정 번역
   *
   * badgeVersionId 지정:
   * 특정 BadgeVersion의 독립적인 번역
   */
  badgeVersionId?: number

  editable?: boolean
  disabled?: boolean

  onDirtyChange?: (dirty: boolean) => void
  onBusyChange?: (busy: boolean) => void
  onReadyChange?: (ready: boolean) => void
  onRequiresReloadChange?: (required: boolean) => void
}

const LANGUAGES = ['en', 'ja', 'zh-CN'] as const

const FIELDS = ['name', 'description'] as const

const MAX_LENGTHS: Record<BadgeField, number> = {
  name: 300,
  description: 10000,
}

const LANGUAGE_LABELS: Record<TranslationLocale, string> = {
  en: 'English',
  ja: '日本語',
  'zh-CN': '简体中文',
}

const COPY = {
  ko: {
    currentBadge: '현재 완료 배지 번역',
    versionBadge: '배지 버전 번역',
    currentIntroduction: '현재 설정 중인 배지의 이름과 설명을 번역합니다.',
    versionIntroduction: '이 배지 버전의 한국어 원본을 기준으로 번역합니다.',
    protection:
      '번역을 변경해도 배지 디자인, 한국어 원본 및 지급 기록은 변경되지 않습니다.',
    original: '한국어 원본',
    name: '배지 이름',
    description: '배지 설명',
    translation: '번역',
    manual: '직접 번역',
    auto: '자동 번역',
    untranslated: '미번역',
    save: '직접 번역 저장',
    translateSelected: '선택 언어 자동 번역',
    translateAll: '전체 언어 자동 번역',
    reset: '변경 취소',
    reload: '다시 불러오기',
    loading: '배지 번역 정보를 불러오는 중입니다.',
    loadFailed: '배지 번역 정보를 불러오지 못했습니다.',
    saveFailed: '배지 번역을 저장하지 못했습니다.',
    saveSuccess: '배지 번역이 저장되었습니다.',
    autoSuccess: '배지 자동 번역이 완료되었습니다.',
    autoPartial: '일부 항목을 번역하지 못했습니다.',
    autoFailed: '배지 자동 번역을 완료하지 못했습니다.',
    upToDate: '추가로 번역할 항목이 없습니다.',
    notConfigured: '자동 번역 API가 설정되지 않았습니다.',
    unsaved: '저장하지 않은 변경 내용이 있습니다.',
    saveFirst: '직접 작성한 번역을 먼저 저장하거나 취소해주세요.',
    discardConfirm: '저장하지 않은 변경 내용을 취소하시겠습니까?',
    autoConfirm:
      '선택한 언어의 미번역 항목과 갱신이 필요한 자동 번역을 처리하시겠습니까?',
    allConfirm: '영어, 일본어, 중국어의 미번역 항목을 자동 번역하시겠습니까?',
    policy: '기관이 직접 작성한 번역은 자동 번역으로 덮어쓰지 않습니다.',
    emptyOriginal: '한국어 원본이 설정되지 않았습니다.',
    emptyTranslation: '번역 내용을 입력해주세요.',
    fallback: '번역이 없는 경우 한국어 원본을 표시합니다.',
    locked: '현재 상태에서는 번역을 수정할 수 없습니다.',
    saving: '저장 중...',
    translating: '자동 번역 중...',
    uncertain:
      '서버의 처리 결과를 확인하지 못했습니다. 번역이 이미 저장되었을 수 있으므로 다시 조회해주세요. 이전 요청이 아직 진행 중일 수 있습니다.',
    translatedFields: '번역 완료 항목',
    failedFields: '번역 실패 항목',
    unsavedField: '저장되지 않음',
    accessDenied: '해당 배지의 번역을 관리할 권한이 없습니다.',
    invalidLength: '번역 내용의 최대 길이를 확인해주세요.',
  },

  en: {
    currentBadge: 'Current Badge Translation',
    versionBadge: 'Badge Version Translation',
    currentIntroduction:
      'Translate the name and description of the current badge settings.',
    versionIntroduction:
      'Translate this badge version using its original Korean content.',
    protection:
      'Translation changes do not modify the badge design, Korean original or award history.',
    original: 'Korean original',
    name: 'Badge name',
    description: 'Badge description',
    translation: 'Translation',
    manual: 'Manual',
    auto: 'Automatic',
    untranslated: 'Not translated',
    save: 'Save manual translation',
    translateSelected: 'Translate selected language',
    translateAll: 'Translate all languages',
    reset: 'Discard changes',
    reload: 'Reload',
    loading: 'Loading badge translations...',
    loadFailed: 'Failed to load badge translations.',
    saveFailed: 'Failed to save badge translations.',
    saveSuccess: 'Badge translations have been saved.',
    autoSuccess: 'Automatic badge translation completed.',
    autoPartial: 'Some fields could not be translated.',
    autoFailed: 'Automatic badge translation failed.',
    upToDate: 'There are no additional fields to translate.',
    notConfigured: 'Automatic translation is not configured.',
    unsaved: 'You have unsaved changes.',
    saveFirst: 'Save or discard manual changes first.',
    discardConfirm: 'Discard your unsaved changes?',
    autoConfirm:
      'Translate missing fields and update outdated automatic translations for the selected language?',
    allConfirm:
      'Automatically translate missing fields into English, Japanese and Simplified Chinese?',
    policy: 'Automatic translation does not overwrite manual translations.',
    emptyOriginal: 'The Korean original has not been configured.',
    emptyTranslation: 'Enter a translation.',
    fallback: 'The Korean original is displayed when no translation exists.',
    locked: 'Translations cannot be edited in the current state.',
    saving: 'Saving...',
    translating: 'Translating...',
    uncertain:
      'The server result could not be verified. Some translations may already have been saved. Reload the data. The previous request may still be running.',
    translatedFields: 'Translated fields',
    failedFields: 'Failed fields',
    unsavedField: 'Unsaved',
    accessDenied: 'You do not have permission to manage this badge.',
    invalidLength: 'Check the maximum translation length.',
  },

  ja: {
    currentBadge: '現在のバッジ設定の翻訳',
    versionBadge: 'バッジバージョンの翻訳',
    currentIntroduction: '現在設定されているバッジの名前と説明を翻訳します。',
    versionIntroduction: 'このバッジバージョンの韓国語原文を基準に翻訳します。',
    protection:
      '翻訳を変更しても、バッジのデザイン、韓国語原文、獲得履歴は変更されません。',
    original: '韓国語原文',
    name: 'バッジ名',
    description: 'バッジの説明',
    translation: '翻訳',
    manual: '手動翻訳',
    auto: '自動翻訳',
    untranslated: '未翻訳',
    save: '手動翻訳を保存',
    translateSelected: '選択した言語を自動翻訳',
    translateAll: 'すべての言語を自動翻訳',
    reset: '変更を取り消す',
    reload: '再読み込み',
    loading: 'バッジの翻訳情報を読み込み中です。',
    loadFailed: 'バッジの翻訳情報を読み込めませんでした。',
    saveFailed: 'バッジの翻訳を保存できませんでした。',
    saveSuccess: 'バッジの翻訳を保存しました。',
    autoSuccess: 'バッジの自動翻訳が完了しました。',
    autoPartial: '一部の項目を翻訳できませんでした。',
    autoFailed: 'バッジの自動翻訳に失敗しました。',
    upToDate: '追加で翻訳する項目はありません。',
    notConfigured: '自動翻訳APIが設定されていません。',
    unsaved: '未保存の変更があります。',
    saveFirst: '手動翻訳を保存するか、変更を取り消してください。',
    discardConfirm: '未保存の変更を取り消しますか？',
    autoConfirm:
      '選択した言語の未翻訳項目と更新が必要な自動翻訳を処理しますか？',
    allConfirm: '未翻訳項目を英語、日本語、簡体字中国語に自動翻訳しますか？',
    policy: '自動翻訳は手動翻訳を上書きしません。',
    emptyOriginal: '韓国語原文が設定されていません。',
    emptyTranslation: '翻訳内容を入力してください。',
    fallback: '翻訳がない場合は韓国語原文を表示します。',
    locked: '現在の状態では翻訳を編集できません。',
    saving: '保存中...',
    translating: '自動翻訳中...',
    uncertain:
      'サーバーの処理結果を確認できませんでした。翻訳が保存されている可能性があります。再読み込みしてください。前のリクエストが処理中の可能性があります。',
    translatedFields: '翻訳完了項目',
    failedFields: '翻訳失敗項目',
    unsavedField: '未保存',
    accessDenied: 'このバッジの翻訳を管理する権限がありません。',
    invalidLength: '翻訳内容の最大文字数を確認してください。',
  },

  'zh-CN': {
    currentBadge: '当前徽章设置翻译',
    versionBadge: '徽章版本翻译',
    currentIntroduction: '翻译当前徽章设置的名称和说明。',
    versionIntroduction: '根据此徽章版本的韩语原文进行翻译。',
    protection: '修改翻译不会改变徽章设计、韩语原文或获得记录。',
    original: '韩语原文',
    name: '徽章名称',
    description: '徽章说明',
    translation: '翻译',
    manual: '人工翻译',
    auto: '自动翻译',
    untranslated: '未翻译',
    save: '保存人工翻译',
    translateSelected: '自动翻译所选语言',
    translateAll: '自动翻译全部语言',
    reset: '取消修改',
    reload: '重新加载',
    loading: '正在加载徽章翻译信息。',
    loadFailed: '无法加载徽章翻译信息。',
    saveFailed: '无法保存徽章翻译。',
    saveSuccess: '徽章翻译已保存。',
    autoSuccess: '徽章自动翻译已完成。',
    autoPartial: '部分内容翻译失败。',
    autoFailed: '徽章自动翻译失败。',
    upToDate: '没有需要额外翻译的内容。',
    notConfigured: '尚未配置自动翻译API。',
    unsaved: '存在未保存的修改。',
    saveFirst: '请先保存人工翻译或取消修改。',
    discardConfirm: '是否取消未保存的修改？',
    autoConfirm: '是否翻译所选语言中未翻译及需要更新的内容？',
    allConfirm: '是否将未翻译内容自动翻译为英语、日语和简体中文？',
    policy: '自动翻译不会覆盖人工翻译。',
    emptyOriginal: '尚未设置韩语原文。',
    emptyTranslation: '请输入翻译内容。',
    fallback: '没有翻译时将显示韩语原文。',
    locked: '当前状态无法编辑翻译。',
    saving: '正在保存...',
    translating: '正在自动翻译...',
    uncertain:
      '无法确认服务器处理结果，部分翻译可能已经保存。请重新加载数据，之前的请求可能仍在运行。',
    translatedFields: '翻译完成项目',
    failedFields: '翻译失败项目',
    unsavedField: '未保存',
    accessDenied: '您没有管理此徽章翻译的权限。',
    invalidLength: '请检查翻译内容的最大长度。',
  },
} as const

type MessageKey = keyof typeof COPY.ko

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isTranslationLocale(value: unknown): value is TranslationLocale {
  return value === 'en' || value === 'ja' || value === 'zh-CN'
}

function parseField(value: unknown): TranslationField {
  if (
    !isObject(value) ||
    !isNullableString(value.value) ||
    !isNullableString(value.sourceHash) ||
    (value.source !== null &&
      value.source !== 'MANUAL' &&
      value.source !== 'AUTO')
  ) {
    throw new Error('Invalid badge translation field')
  }

  return {
    value: value.value,
    source: value.source,
    sourceHash: value.sourceHash,
  }
}

function parseTranslation(value: unknown): BadgeTranslation {
  if (!isObject(value) || !isTranslationLocale(value.locale)) {
    throw new Error('Invalid badge translation')
  }

  return {
    locale: value.locale,
    name: parseField(value.name),
    description: parseField(value.description),
  }
}

function validateTarget(
  value: Record<string, unknown>,
  challengeId: number,
  badgeVersionId?: number,
) {
  if (value.challengeId !== challengeId) {
    throw new Error('Unexpected challenge ID')
  }

  if (badgeVersionId !== undefined) {
    if (value.badgeVersionId !== badgeVersionId) {
      throw new Error('Unexpected badge version ID')
    }
  } else if (
    value.badgeVersionId !== undefined &&
    value.badgeVersionId !== null
  ) {
    throw new Error('Unexpected badge version')
  }
}

function parseResponse(
  value: unknown,
  challengeId: number,
  badgeVersionId?: number,
): BadgeTranslationResponse {
  if (
    !isObject(value) ||
    !isObject(value.original) ||
    !Array.isArray(value.translations) ||
    typeof value.autoTranslationConfigured !== 'boolean'
  ) {
    throw new Error('Invalid badge translations response')
  }

  validateTarget(value, challengeId, badgeVersionId)

  if (
    !isNullableString(value.original.name) ||
    !isNullableString(value.original.description)
  ) {
    throw new Error('Invalid badge original')
  }

  let version: number | undefined

  if (badgeVersionId !== undefined) {
    if (
      !isPositiveInteger(value.version) ||
      typeof value.original.name !== 'string'
    ) {
      throw new Error('Invalid badge version information')
    }

    version = value.version
  }

  const translations: BadgeTranslation[] =
    value.translations.map(parseTranslation)

  const translationLocales = new Set(
    translations.map((translation) => translation.locale),
  )

  if (
    translations.length !== LANGUAGES.length ||
    translationLocales.size !== LANGUAGES.length ||
    !LANGUAGES.every((language) => translationLocales.has(language))
  ) {
    throw new Error('Invalid badge translation languages')
  }

  return {
    challengeId,

    ...(badgeVersionId !== undefined
      ? {
          badgeVersionId,
          version,
        }
      : {}),

    original: {
      name: value.original.name,
      description: value.original.description,
    },

    translations,

    autoTranslationConfigured: value.autoTranslationConfigured,
  }
}

function parseManualResult(
  value: unknown,
  challengeId: number,
  badgeVersionId: number | undefined,
  expectedLocale: TranslationLocale,
) {
  if (!isObject(value)) {
    throw new Error('Invalid manual translation response')
  }

  validateTarget(value, challengeId, badgeVersionId)

  const translation = parseTranslation(value.translation)

  if (translation.locale !== expectedLocale) {
    throw new Error('Unexpected translation locale')
  }

  return translation
}

function parseAutoResult(
  value: unknown,
  challengeId: number,
  badgeVersionId?: number,
): AutoTranslationResult {
  if (
    !isObject(value) ||
    !isTranslationLocale(value.locale) ||
    !isNonNegativeInteger(value.translatedCount) ||
    !isNonNegativeInteger(value.failedCount) ||
    value.translatedCount + value.failedCount > FIELDS.length
  ) {
    throw new Error('Invalid automatic translation response')
  }

  validateTarget(value, challengeId, badgeVersionId)

  if (value.translation !== null) {
    const translation = parseTranslation(value.translation)

    if (translation.locale !== value.locale) {
      throw new Error('Unexpected automatic translation locale')
    }
  }

  return {
    locale: value.locale,
    translatedCount: value.translatedCount,
    failedCount: value.failedCount,
  }
}

function parseAllAutoResults(
  value: unknown,
  challengeId: number,
  badgeVersionId?: number,
): AutoTranslationResult[] {
  if (!isObject(value) || !Array.isArray(value.results)) {
    throw new Error('Invalid all-language translation response')
  }

  validateTarget(value, challengeId, badgeVersionId)

  const results = value.results.map((result: unknown) =>
    parseAutoResult(result, challengeId, badgeVersionId),
  )

  const locales = new Set(results.map((result) => result.locale))

  if (
    results.length !== LANGUAGES.length ||
    locales.size !== LANGUAGES.length ||
    !LANGUAGES.every((language) => locales.has(language))
  ) {
    throw new Error('Invalid automatic translation languages')
  }

  return results
}

function createDraft(
  translation: BadgeTranslation | null | undefined,
): BadgeDraft {
  return {
    name: translation?.name.value ?? '',
    description: translation?.description.value ?? '',
  }
}

function getTranslation(
  data: BadgeTranslationResponse | null,
  locale: TranslationLocale,
) {
  return (
    data?.translations.find((translation) => translation.locale === locale) ??
    null
  )
}

function normalizeText(value: string): string | null {
  return value.trim() || null
}

class RequestError extends Error {
  constructor(public readonly status: number) {
    super(`Badge translation request failed: ${status}`)
    this.name = 'RequestError'
  }
}

/*
 * 배지 관리 대상이 변경될 경우 기존 편집 상태를
 * 새로운 배지에 잘못 적용하지 않도록 분리한다.
 */
export default function BadgeTranslations(props: Props) {
  const targetKey =
    props.badgeVersionId === undefined
      ? `challenge-${props.challengeId}`
      : `version-${props.challengeId}-${props.badgeVersionId}`

  return <BadgeTranslationsEditor key={targetKey} {...props} />
}

function BadgeTranslationsEditor({
  challengeId,
  badgeVersionId,
  editable = true,
  disabled = false,
  onDirtyChange,
  onBusyChange,
  onReadyChange,
  onRequiresReloadChange,
}: Props) {
  const router = useRouter()

  const uiLocale = useLocale()

  const t = COPY[uiLocale as keyof typeof COPY] ?? COPY.ko

  const [selectedLocale, setSelectedLocale] = useState<TranslationLocale>('en')

  const selectedLocaleRef = useRef<TranslationLocale>('en')

  const [data, setData] = useState<BadgeTranslationResponse | null>(null)

  const [draft, setDraft] = useState<BadgeDraft>({
    name: '',
    description: '',
  })

  const [loading, setLoading] = useState(true)

  const [operation, setOperation] = useState<Operation>(null)

  const [message, setMessage] = useState<MessageKey | null>(null)

  const [error, setError] = useState<MessageKey | null>(null)

  const [requiresReload, setRequiresReload] = useState(false)

  const [reloadKey, setReloadKey] = useState(0)

  const [autoResults, setAutoResults] = useState<
    AutoTranslationResult[] | null
  >(null)

  const mountedRef = useRef(false)

  const requestLock = useRef(false)

  const operationController = useRef<AbortController | null>(null)

  const baseUrl =
    badgeVersionId === undefined
      ? `${API_BASE_URL}/challenges/${challengeId}/badge-translations`
      : `${API_BASE_URL}/challenges/badge-versions/${badgeVersionId}/translations`

  const validTarget =
    isPositiveInteger(challengeId) &&
    (badgeVersionId === undefined || isPositiveInteger(badgeVersionId))

  const currentTranslation = getTranslation(data, selectedLocale)

  const savedDraft = createDraft(currentTranslation)

  const dirty =
    data !== null &&
    (draft.name !== savedDraft.name ||
      draft.description !== savedDraft.description)

  const busy = loading || operation !== null

  const ready = data !== null && !busy && !requiresReload

  const canEdit = editable && !disabled && ready

  const hasOriginal =
    Boolean(data?.original.name?.trim()) ||
    Boolean(data?.original.description?.trim())

  const canAutoTranslate =
    canEdit && !dirty && hasOriginal && data?.autoTranslationConfigured === true

  const buttonClass =
    'rounded-xl px-4 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50'

  /*
   * 부모 페이지에 현재 편집 상태를 전달한다.
   */
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])

  useEffect(() => {
    onReadyChange?.(ready)
  }, [ready, onReadyChange])

  useEffect(() => {
    onRequiresReloadChange?.(requiresReload)
  }, [requiresReload, onRequiresReloadChange])

  /*
   * 페이지 종료 시 이전 요청의 결과가
   * 새로운 화면에 반영되지 않도록 한다.
   */
  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
      operationController.current?.abort()
    }
  }, [])

  /*
   * 저장하지 않은 번역 또는 번역 작업이 있을 때
   * 브라우저 새로고침 및 종료를 경고한다.
   */
  useEffect(() => {
    if (!dirty && operation === null) {
      return
    }

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [dirty, operation])

  /*
   * 기관 계정 JWT를 사용하는 공통 요청 함수.
   */
  async function requestJson(
    url: string,
    options: RequestInit,
    signal: AbortSignal,
  ): Promise<unknown> {
    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')
      throw new RequestError(401)
    }

    const headers = new Headers(options.headers)

    headers.set('Authorization', `Bearer ${accessToken}`)

    const response = await fetch(url, {
      ...options,

      headers,

      cache: 'no-store',

      signal,
    })

    if (signal.aborted) {
      throw new Error('Request aborted')
    }

    if (response.status === 401) {
      sessionStorage.removeItem('accessToken')
      sessionStorage.removeItem('user')

      router.replace('/login')

      throw new RequestError(401)
    }

    if (!response.ok) {
      throw new RequestError(response.status)
    }

    return response.json()
  }

  /*
   * 현재 배지 또는 특정 지급 버전의 번역을 조회한다.
   */
  useEffect(() => {
    const controller = new AbortController()

    async function loadTranslations() {
      setLoading(true)
      setError(null)
      setMessage(null)
      setAutoResults(null)
      setData(null)

      if (!validTarget) {
        setError('loadFailed')
        setLoading(false)
        return
      }

      try {
        const accessToken = sessionStorage.getItem('accessToken')

        if (!accessToken) {
          router.replace('/login')
          return
        }

        const response = await fetch(baseUrl, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',

          signal: controller.signal,
        })

        if (controller.signal.aborted) {
          return
        }

        if (response.status === 401) {
          sessionStorage.removeItem('accessToken')
          sessionStorage.removeItem('user')

          router.replace('/login')

          return
        }

        if (!response.ok) {
          throw new RequestError(response.status)
        }

        const body: unknown = await response.json()

        const parsed = parseResponse(body, challengeId, badgeVersionId)

        if (controller.signal.aborted || !mountedRef.current) {
          return
        }

        setData(parsed)

        setDraft(createDraft(getTranslation(parsed, selectedLocaleRef.current)))

        setRequiresReload(false)
      } catch (err) {
        if (controller.signal.aborted) {
          return
        }

        if (
          err instanceof RequestError &&
          (err.status === 403 || err.status === 404)
        ) {
          setError('accessDenied')
        } else {
          setError('loadFailed')
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadTranslations()

    return () => {
      controller.abort()
    }
  }, [baseUrl, badgeVersionId, challengeId, reloadKey, router, validTarget])

  /*
   * 다른 번역 언어로 이동한다.
   *
   * 현재 언어에 저장하지 않은 번역이 있는 경우
   * 임의로 내용을 버리지 않는다.
   */
  function handleSelectLocale(nextLocale: TranslationLocale) {
    if (
      busy ||
      disabled ||
      requiresReload ||
      requestLock.current ||
      nextLocale === selectedLocale
    ) {
      return
    }

    if (dirty && !window.confirm(t.discardConfirm)) {
      return
    }

    selectedLocaleRef.current = nextLocale

    setSelectedLocale(nextLocale)

    setDraft(createDraft(getTranslation(data, nextLocale)))

    setMessage(null)
    setError(null)
    setAutoResults(null)
  }

  /*
   * 현재 언어의 직접 번역 입력값 변경.
   */
  function handleFieldChange(field: BadgeField, value: string) {
    if (!canEdit || requestLock.current) {
      return
    }

    setDraft((previous) => ({
      ...previous,

      [field]: value,
    }))

    setMessage(null)
    setError(null)
    setAutoResults(null)
  }

  /*
   * 저장하지 않은 변경 내용을 취소한다.
   */
  function handleReset() {
    if (!canEdit || !dirty || requestLock.current) {
      return
    }

    if (!window.confirm(t.discardConfirm)) {
      return
    }

    setDraft(createDraft(currentTranslation))

    setMessage(null)
    setError(null)
    setAutoResults(null)
  }

  /*
   * 실제 DB에 저장된 번역을 다시 조회한다.
   */
  function handleReload() {
    if (busy || disabled || requestLock.current) {
      return
    }

    if (dirty && !window.confirm(t.discardConfirm)) {
      return
    }

    setReloadKey((previous) => previous + 1)
  }

  /*
   * 요청 실행 및 중복 요청 방지.
   *
   * 동일 컴포넌트에서 자동 번역과 직접 번역이
   * 동시에 실행되지 않도록 한다.
   */
  async function runOperation(
    nextOperation: Exclude<Operation, null>,
    action: (signal: AbortSignal) => Promise<void>,
  ) {
    if (!canEdit || requestLock.current) {
      return
    }

    requestLock.current = true

    setOperation(nextOperation)
    setError(null)
    setMessage(null)
    setAutoResults(null)

    const controller = new AbortController()

    operationController.current = controller

    try {
      await action(controller.signal)
    } catch (err) {
      if (controller.signal.aborted || !mountedRef.current) {
        return
      }

      /*
       * 요청 실패 시 실제 저장 여부를 단정하지 않는다.
       *
       * 네트워크 단절 또는 응답 검증 실패 후
       * 기존 데이터로 계속 저장하는 것을 제한한다.
       */
      setRequiresReload(true)

      if (
        err instanceof RequestError &&
        (err.status === 403 || err.status === 404)
      ) {
        setError('accessDenied')
      } else if (
        err instanceof RequestError &&
        (err.status === 400 || err.status === 409)
      ) {
        setError(nextOperation === 'save' ? 'saveFailed' : 'autoFailed')
      } else {
        setError('uncertain')
      }
    } finally {
      if (operationController.current === controller) {
        operationController.current = null
      }

      requestLock.current = false

      if (mountedRef.current) {
        setOperation(null)
      }
    }
  }

  /*
   * 저장 성공 후 최신 배지 번역 정보를 다시 조회한다.
   */
  async function refreshData(signal: AbortSignal) {
    const body = await requestJson(
      baseUrl,
      {
        method: 'GET',
      },
      signal,
    )

    const parsed = parseResponse(body, challengeId, badgeVersionId)

    if (signal.aborted || !mountedRef.current) {
      return
    }

    setData(parsed)

    setDraft(createDraft(getTranslation(parsed, selectedLocaleRef.current)))

    setRequiresReload(false)
  }

  /*
   * 직접 번역 저장.
   *
   * 실제 변경된 필드만 PATCH로 전달한다.
   *
   * 변경하지 않은 AUTO 번역을
   * MANUAL로 바꾸지 않는다.
   *
   * 빈 문자열은 null로 전달하여
   * 해당 필드의 번역을 제거한다.
   */
  async function handleSave() {
    if (!canEdit || !dirty || !data || requestLock.current) {
      return
    }

    const payload: ManualTranslationInput = {}

    for (const field of FIELDS) {
      if (draft[field].length > MAX_LENGTHS[field]) {
        setError('invalidLength')
        return
      }

      const nextValue = normalizeText(draft[field])

      const previousValue = normalizeText(savedDraft[field])

      if (nextValue === previousValue) {
        continue
      }

      /*
       * 한국어 원본이 없는 필드에는
       * 새로운 직접 번역을 등록하지 않는다.
       *
       * 기존 번역을 제거하는 것은 허용한다.
       */
      if (nextValue !== null && !data.original[field]?.trim()) {
        setError('emptyOriginal')
        return
      }

      payload[field] = nextValue
    }

    /*
     * 공백 변경만 있는 경우
     * 불필요한 PATCH 요청을 보내지 않는다.
     */
    if (Object.keys(payload).length === 0) {
      setDraft(createDraft(currentTranslation))
      return
    }

    const locale = selectedLocale

    await runOperation('save', async (signal) => {
      const body = await requestJson(
        `${baseUrl}/${locale}`,

        {
          method: 'PATCH',

          headers: {
            'Content-Type': 'application/json',
          },

          body: JSON.stringify(payload),
        },

        signal,
      )

      parseManualResult(body, challengeId, badgeVersionId, locale)

      await refreshData(signal)

      if (signal.aborted || !mountedRef.current) {
        return
      }

      setMessage('saveSuccess')
    })
  }

  /*
   * 자동 번역 결과 표시.
   */
  function showAutoResults(results: AutoTranslationResult[]) {
    const translatedCount = results.reduce(
      (sum, result) => sum + result.translatedCount,
      0,
    )

    const failedCount = results.reduce(
      (sum, result) => sum + result.failedCount,
      0,
    )

    setAutoResults(results)

    if (failedCount > 0) {
      setMessage(translatedCount > 0 ? 'autoPartial' : 'autoFailed')

      return
    }

    setMessage(translatedCount > 0 ? 'autoSuccess' : 'upToDate')
  }

  /*
   * 선택한 언어 자동 번역.
   */
  async function handleAutoTranslate() {
    if (!canAutoTranslate || requestLock.current) {
      return
    }

    if (!window.confirm(t.autoConfirm)) {
      return
    }

    const locale = selectedLocale

    await runOperation('auto', async (signal) => {
      const body = await requestJson(
        `${baseUrl}/${locale}/auto`,

        {
          method: 'POST',
        },

        signal,
      )

      const result = parseAutoResult(body, challengeId, badgeVersionId)

      if (result.locale !== locale) {
        throw new Error('Unexpected automatic translation locale')
      }

      await refreshData(signal)

      if (signal.aborted || !mountedRef.current) {
        return
      }

      showAutoResults([result])
    })
  }

  /*
   * 영어 / 일본어 / 중국어 전체 자동 번역.
   */
  async function handleTranslateAll() {
    if (!canAutoTranslate || requestLock.current) {
      return
    }

    if (!window.confirm(t.allConfirm)) {
      return
    }

    await runOperation('all', async (signal) => {
      const body = await requestJson(
        `${baseUrl}/auto`,

        {
          method: 'POST',
        },

        signal,
      )

      const results = parseAllAutoResults(body, challengeId, badgeVersionId)

      await refreshData(signal)

      if (signal.aborted || !mountedRef.current) {
        return
      }

      showAutoResults(results)
    })
  }

  function getSourceLabel(source: TranslationSource | null) {
    switch (source) {
      case 'MANUAL':
        return t.manual

      case 'AUTO':
        return t.auto

      default:
        return t.untranslated
    }
  }

  function getSourceClass(source: TranslationSource | null) {
    switch (source) {
      case 'MANUAL':
        return 'bg-violet-100 text-violet-700'

      case 'AUTO':
        return 'bg-sky-100 text-sky-700'

      default:
        return 'bg-slate-100 text-slate-500'
    }
  }

  /*
   * 초기 조회 중.
   */
  if (loading) {
    return (
      <div
        role="status"
        className="mt-5 flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-10 text-sm font-semibold text-slate-500"
      >
        <span
          aria-hidden="true"
          className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-sky-200 border-t-sky-600"
        />

        {t.loading}
      </div>
    )
  }

  /*
   * 초기 조회 실패.
   */
  if (!data) {
    return (
      <div
        role="alert"
        className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-5"
      >
        <p className="text-sm font-semibold text-red-700">
          {t[error ?? 'loadFailed']}
        </p>

        <button
          type="button"
          onClick={handleReload}
          disabled={disabled || busy}
          className={`${buttonClass} mt-4 border border-red-200 bg-white text-red-700 hover:bg-red-100`}
        >
          {t.reload}
        </button>
      </div>
    )
  }

  const translatedCount =
    autoResults?.reduce((sum, result) => sum + result.translatedCount, 0) ?? 0

  const failedCount =
    autoResults?.reduce((sum, result) => sum + result.failedCount, 0) ?? 0

  const messageIsWarning = message === 'autoPartial' || message === 'autoFailed'

  return (
    <div
      aria-busy={busy}
      className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
    >
      {/* 배지 번역 관리 제목 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-slate-900">
            {badgeVersionId === undefined
              ? t.currentBadge
              : `${t.versionBadge} V${data.version}`}
          </h3>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            {badgeVersionId === undefined
              ? t.currentIntroduction
              : t.versionIntroduction}
          </p>
        </div>

        {badgeVersionId !== undefined && (
          <span className="shrink-0 rounded-full bg-sky-100 px-3 py-1.5 text-xs font-black text-sky-700">
            V{data.version}
          </span>
        )}
      </div>

      {/* 원본 및 디자인 보호 안내 */}
      <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50 px-4 py-3">
        <p className="text-xs leading-6 text-sky-700">{t.protection}</p>
      </div>

      {/* 수정 제한 상태 */}
      {!editable && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-sm font-semibold text-amber-700">{t.locked}</p>
        </div>
      )}

      {/* 한국어 원본 */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-xs font-black tracking-wider text-slate-500">
          {t.original}
        </p>

        <div className="mt-4">
          <p className="text-xs font-bold text-slate-500">{t.name}</p>

          <p className="mt-2 wrap-break-word text-lg font-bold text-slate-700">
            {data.original.name || t.emptyOriginal}
          </p>
        </div>

        <div className="mt-4 border-t border-slate-200 pt-4">
          <p className="text-xs font-bold text-slate-500">{t.description}</p>

          <p className="mt-2 whitespace-pre-wrap wrap-break-word text-sm leading-6 text-slate-700">
            {data.original.description || t.emptyOriginal}
          </p>
        </div>
      </div>

      {/* 번역 언어 선택 */}
      <div className="mt-6 grid grid-cols-3 gap-2">
        {LANGUAGES.map((language) => {
          const selected = selectedLocale === language

          const translation = getTranslation(data, language)

          const translatedFields = FIELDS.filter((field) =>
            Boolean(translation?.[field].value?.trim()),
          ).length

          return (
            <button
              key={language}
              type="button"
              aria-pressed={selected}
              onClick={() => handleSelectLocale(language)}
              disabled={disabled || busy || requiresReload}
              className={`min-w-0 rounded-xl border px-2 py-3 text-center transition disabled:cursor-not-allowed disabled:opacity-60 ${
                selected
                  ? 'border-sky-500 bg-sky-50 text-sky-700 ring-2 ring-sky-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300'
              }`}
            >
              <span className="block text-sm font-bold">
                {LANGUAGE_LABELS[language]}
              </span>

              <span className="mt-1 block text-xs font-semibold text-slate-500">
                {translatedFields} / {FIELDS.length}
              </span>
            </button>
          )
        })}
      </div>

      {/* 직접 번역 입력 영역 */}
      <div className="mt-6 space-y-5">
        {FIELDS.map((field) => {
          const savedField = currentTranslation?.[field]

          const fieldDirty = draft[field] !== savedDraft[field]

          const originalExists = Boolean(data.original[field]?.trim())

          const inputDisabled =
            !canEdit ||
            (!originalExists && draft[field] === '' && savedDraft[field] === '')

          const inputId = `badge-${badgeVersionId ?? `challenge-${challengeId}`}-${selectedLocale}-${field}`

          return (
            <div key={field}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={inputId}
                  className="text-sm font-bold text-slate-800"
                >
                  {t[field]} · {t.translation}
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  {fieldDirty && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                      {t.unsavedField}
                    </span>
                  )}

                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${getSourceClass(
                      savedField?.source ?? null,
                    )}`}
                  >
                    {getSourceLabel(savedField?.source ?? null)}
                  </span>
                </div>
              </div>

              {field === 'name' ? (
                <input
                  id={inputId}
                  type="text"
                  value={draft.name}
                  maxLength={MAX_LENGTHS.name}
                  onChange={(event) =>
                    handleFieldChange('name', event.target.value)
                  }
                  disabled={inputDisabled}
                  placeholder={t.emptyTranslation}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              ) : (
                <textarea
                  id={inputId}
                  rows={5}
                  value={draft.description}
                  maxLength={MAX_LENGTHS.description}
                  onChange={(event) =>
                    handleFieldChange('description', event.target.value)
                  }
                  disabled={inputDisabled}
                  placeholder={t.emptyTranslation}
                  className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              )}

              <div className="mt-2 flex items-start justify-between gap-3">
                <p className="text-xs leading-5 text-slate-500">
                  {!originalExists ? t.emptyOriginal : t.fallback}
                </p>

                <span className="shrink-0 text-xs font-semibold text-slate-400">
                  {draft[field].length.toLocaleString()}
                  {' / '}
                  {MAX_LENGTHS[field].toLocaleString()}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {/* 저장하지 않은 번역 안내 */}
      {dirty && (
        <div
          role="status"
          className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3"
        >
          <p className="text-xs font-bold text-amber-700">{t.unsaved}</p>

          <p className="mt-1 text-xs leading-5 text-amber-600">{t.saveFirst}</p>
        </div>
      )}

      {/* 직접 번역 저장 및 변경 취소 */}
      <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={!canEdit || !dirty}
          className={`${buttonClass} bg-sky-600 text-white hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500`}
        >
          {operation === 'save' ? t.saving : t.save}
        </button>

        <button
          type="button"
          onClick={handleReset}
          disabled={!canEdit || !dirty}
          className={`${buttonClass} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
        >
          {t.reset}
        </button>
      </div>

      {/* 자동 번역 */}
      <div className="mt-6 border-t border-slate-100 pt-5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void handleAutoTranslate()}
            disabled={!canAutoTranslate}
            className={`${buttonClass} border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100`}
          >
            {operation === 'auto' ? t.translating : t.translateSelected}
          </button>

          <button
            type="button"
            onClick={() => void handleTranslateAll()}
            disabled={!canAutoTranslate}
            className={`${buttonClass} border border-sky-200 bg-white text-sky-700 hover:bg-sky-50`}
          >
            {operation === 'all' ? t.translating : t.translateAll}
          </button>
        </div>

        <p className="mt-3 text-center text-xs leading-5 text-slate-500">
          {t.policy}
        </p>

        {!data.autoTranslationConfigured && (
          <p className="mt-2 text-center text-xs font-semibold text-amber-600">
            {t.notConfigured}
          </p>
        )}
      </div>

      {/* 번역 요청 진행 중 */}
      {operation !== null && (
        <div
          role="status"
          className="mt-5 flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3"
        >
          <span
            aria-hidden="true"
            className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sky-600 border-r-transparent"
          />

          <p className="text-sm font-semibold text-sky-700">
            {operation === 'save' ? t.saving : t.translating}
          </p>
        </div>
      )}

      {/* 저장 및 자동 번역 결과 */}
      {message && (
        <div
          role="status"
          className={`mt-5 rounded-xl border p-4 ${
            messageIsWarning
              ? 'border-amber-200 bg-amber-50'
              : 'border-emerald-200 bg-emerald-50'
          }`}
        >
          <p
            className={`text-sm font-bold ${
              messageIsWarning ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {t[message]}
          </p>

          {autoResults && (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-semibold text-slate-500">
                    {t.translatedFields}
                  </p>

                  <p className="mt-1 text-xl font-black text-emerald-700">
                    {translatedCount}
                  </p>
                </div>

                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-semibold text-slate-500">
                    {t.failedFields}
                  </p>

                  <p
                    className={`mt-1 text-xl font-black ${
                      failedCount > 0 ? 'text-red-600' : 'text-slate-700'
                    }`}
                  >
                    {failedCount}
                  </p>
                </div>
              </div>

              {autoResults.length > 1 && (
                <div className="mt-3 space-y-2">
                  {autoResults.map((result) => (
                    <div
                      key={result.locale}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-slate-700">
                        {LANGUAGE_LABELS[result.locale]}
                      </span>

                      <span className="font-semibold text-slate-500">
                        {t.translatedFields}: {result.translatedCount}
                        {' · '}
                        {t.failedFields}: {result.failedCount}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 요청 오류 */}
      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4"
        >
          <p className="text-sm font-semibold leading-6 text-red-700">
            {t[error]}
          </p>
        </div>
      )}

      {/* 실제 저장 여부 확인 필요 */}
      {requiresReload && (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-xs font-semibold leading-6 text-amber-700">
            {t.uncertain}
          </p>
        </div>
      )}

      {/* 최신 번역 다시 조회 */}
      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={handleReload}
          disabled={disabled || busy}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t.reload}
        </button>
      </div>
    </div>
  )
}
