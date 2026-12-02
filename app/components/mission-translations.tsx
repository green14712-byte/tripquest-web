'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from 'next-intl'

import { API_BASE_URL } from '../lib/api'

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
  { value: 'zh-CN', label: '简体中文' },
] as const

const FIELDS = ['title', 'description', 'address', 'qrLocationNote'] as const

type TranslationLocale = (typeof LANGUAGES)[number]['value']

type TranslationField = (typeof FIELDS)[number]

type TranslationSource = 'MANUAL' | 'AUTO' | null

type TranslationFieldValue = {
  value: string | null
  source: TranslationSource
  sourceHash: string | null
}

type Translation = {
  locale: TranslationLocale
} & Record<TranslationField, TranslationFieldValue>

type OriginalContent = {
  title: string
  description: string | null
  address: string | null
  qrLocationNote: string | null
}

type TranslationResponse = {
  missionId: number
  challengeId: number
  original: OriginalContent
  translations: Translation[]
  autoTranslationConfigured: boolean
}

type AutoTranslationResult = {
  translatedCount: number
  failedCount: number
}

type Draft = Record<TranslationField, string>

type ActionType = 'save' | 'auto' | 'autoAll' | 'reload' | null

type Props = {
  missionId: number
  challengeId: number
  editable?: boolean
  disabled?: boolean
  onDirtyChange?: (dirty: boolean) => void
  onBusyChange?: (busy: boolean) => void
}

const MAX_LENGTHS: Record<TranslationField, number> = {
  title: 300,
  description: 10000,
  address: 1000,
  qrLocationNote: 2000,
}

const EMPTY_DRAFT: Draft = {
  title: '',
  description: '',
  address: '',
  qrLocationNote: '',
}

const COPY = {
  ko: {
    introduction:
      '미션의 외국어 제목, 설명, 주소 및 QR 설치 위치 안내를 관리합니다.',
    original: '한국어 원본',
    originalHint: '서버에 저장된 미션 원본을 기준으로 번역합니다.',
    title: '미션 제목',
    description: '미션 설명',
    address: '장소 / 주소',
    qrLocationNote: 'QR 설치 위치 안내',
    manual: '직접 번역',
    auto: '자동 번역',
    missing: '미입력',
    modified: '저장되지 않은 수정',
    notRequired: '번역 대상 없음',
    placeholder: '직접 입력하거나 자동 번역을 실행하세요.',
    save: '직접 번역 저장',
    saveAuto: '자동 번역 후 저장',
    generateAll: '전체 언어 자동 번역',
    reset: '수정 취소',
    reload: '다시 불러오기',
    loading: '미션 번역 데이터를 불러오는 중입니다.',
    saving: '저장 중...',
    translating: '자동 번역 중...',
    reloading: '불러오는 중...',
    saved: '직접 번역이 저장되었습니다.',
    completed: '자동 번역 및 저장이 완료되었습니다.',
    upToDate: '선택한 언어의 모든 번역이 최신 상태입니다.',
    allUpToDate: '모든 언어의 번역이 최신 상태입니다.',
    noChanges: '변경된 내용이 없습니다.',
    failure: '번역 처리에 실패했습니다. 다시 시도해주세요.',
    partial:
      '일부 항목의 자동 번역에 실패했습니다. 실패한 항목은 다시 자동 번역할 수 있습니다.',
    autoFailed:
      '자동 번역 요청을 완료하지 못했습니다. 다시 불러오기 후 확인해주세요.',
    savedAutoFailed:
      '직접 번역은 저장되었지만 자동 번역 요청을 완료하지 못했습니다. 다시 불러오기 후 확인해주세요.',
    refreshFailed:
      '저장 요청은 성공했지만 최신 번역을 불러오지 못했습니다. 다시 불러오기를 눌러 확인해주세요.',
    notConfigured:
      '자동 번역 API가 설정되지 않았습니다. 직접 번역은 사용할 수 있습니다.',
    locked: '종료되거나 보관된 챌린지의 미션 번역은 수정할 수 없습니다.',
    unsaved: '수정한 번역을 저장하거나 취소한 후 진행해주세요.',
    confirmReset: '저장하지 않은 변경 내용을 취소하시겠습니까?',
    confirmAuto:
      '직접 수정한 번역을 보존하고 나머지 항목을 자동 번역하여 저장하시겠습니까?',
    priority:
      '직접 입력한 번역을 우선 사용합니다. 기존 번역을 지우고 저장하면 해당 항목을 다시 자동 번역할 수 있습니다.',
    empty: '등록된 원본 없음',
    count: '새롭게 번역된 항목',
    failedCount: '번역 실패 항목',
    savedStatus: '저장된 내용',
    unsavedStatus: '저장하지 않은 변경 내용이 있습니다.',
    autoHint:
      '현재 선택한 언어에서 번역이 필요한 항목만 자동 번역하고 저장합니다.',
    allHint:
      '이 미션의 영어, 일본어, 중국어 번역을 자동으로 생성하고 저장합니다.',
  },

  en: {
    introduction:
      'Manage translated mission titles, descriptions, addresses and QR code location instructions.',
    original: 'Korean original',
    originalHint:
      'Translations use the original mission content saved on the server.',
    title: 'Mission title',
    description: 'Mission description',
    address: 'Location / Address',
    qrLocationNote: 'QR code location instructions',
    manual: 'Manual',
    auto: 'Automatic',
    missing: 'Not translated',
    modified: 'Unsaved changes',
    notRequired: 'Not required',
    placeholder: 'Enter a translation or use automatic translation.',
    save: 'Save manual translation',
    saveAuto: 'Auto-translate and save',
    generateAll: 'Translate all languages',
    reset: 'Discard changes',
    reload: 'Reload',
    loading: 'Loading mission translations...',
    saving: 'Saving...',
    translating: 'Translating...',
    reloading: 'Reloading...',
    saved: 'Manual translation saved.',
    completed: 'Automatic translation completed and saved.',
    upToDate: 'All translations for the selected language are up to date.',
    allUpToDate: 'Translations for all languages are up to date.',
    noChanges: 'There are no changes.',
    failure: 'Translation failed. Please try again.',
    partial:
      'Some fields could not be translated. You can retry the failed fields.',
    autoFailed:
      'The automatic translation request could not be completed. Reload to verify the result.',
    savedAutoFailed:
      'Manual changes were saved, but the automatic translation request could not be completed. Reload to verify.',
    refreshFailed:
      'The save request succeeded, but the latest translations could not be loaded. Please reload to verify.',
    notConfigured:
      'Automatic translation is not configured. Manual translation is available.',
    locked:
      'Mission translations of ended or archived challenges cannot be edited.',
    unsaved: 'Save or discard your changes before continuing.',
    confirmReset: 'Discard unsaved changes?',
    confirmAuto:
      'Keep your manual changes and automatically translate and save the remaining fields?',
    priority:
      'Manual translations take priority. Clear and save an existing translation to enable automatic translation again.',
    empty: 'No original content',
    count: 'Newly translated fields',
    failedCount: 'Failed fields',
    savedStatus: 'Saved content',
    unsavedStatus: 'You have unsaved changes.',
    autoHint:
      'Automatically translate and save fields that need translation in the selected language.',
    allHint:
      'Automatically translate and save this mission in English, Japanese and Simplified Chinese.',
  },

  ja: {
    introduction:
      'ミッション名、説明、住所、QRコードの設置場所案内の翻訳を管理します。',
    original: '韓国語の原文',
    originalHint: 'サーバーに保存されたミッションの原文を使用して翻訳します。',
    title: 'ミッション名',
    description: 'ミッションの説明',
    address: '場所 / 住所',
    qrLocationNote: 'QRコードの設置場所案内',
    manual: '手動翻訳',
    auto: '自動翻訳',
    missing: '未翻訳',
    modified: '未保存の変更',
    notRequired: '翻訳対象なし',
    placeholder: '翻訳を入力するか、自動翻訳を実行してください。',
    save: '手動翻訳を保存',
    saveAuto: '自動翻訳して保存',
    generateAll: 'すべての言語を自動翻訳',
    reset: '変更を取り消す',
    reload: '再読み込み',
    loading: 'ミッションの翻訳データを読み込み中です。',
    saving: '保存中...',
    translating: '自動翻訳中...',
    reloading: '読み込み中...',
    saved: '手動翻訳を保存しました。',
    completed: '自動翻訳と保存が完了しました。',
    upToDate: '選択した言語の翻訳はすべて最新の状態です。',
    allUpToDate: 'すべての言語の翻訳は最新の状態です。',
    noChanges: '変更はありません。',
    failure: '翻訳処理に失敗しました。もう一度お試しください。',
    partial: '一部の項目を翻訳できませんでした。再度自動翻訳できます。',
    autoFailed:
      '自動翻訳リクエストを完了できませんでした。再読み込みして確認してください。',
    savedAutoFailed:
      '手動翻訳は保存されましたが、自動翻訳リクエストを完了できませんでした。再読み込みして確認してください。',
    refreshFailed:
      '保存リクエストは成功しましたが、最新の翻訳を取得できませんでした。再読み込みして確認してください。',
    notConfigured: '自動翻訳APIが設定されていません。手動翻訳は利用できます。',
    locked:
      '終了またはアーカイブされたチャレンジのミッション翻訳は編集できません。',
    unsaved: '変更を保存または取り消してから続行してください。',
    confirmReset: '未保存の変更を取り消しますか？',
    confirmAuto: '手動翻訳を保存し、残りの項目を自動翻訳して保存しますか？',
    priority:
      '手動翻訳が優先されます。既存の翻訳を削除して保存すると、再度自動翻訳できます。',
    empty: '原文なし',
    count: '新しく翻訳された項目',
    failedCount: '翻訳に失敗した項目',
    savedStatus: '保存済みの内容',
    unsavedStatus: '未保存の変更があります。',
    autoHint: '選択した言語で翻訳が必要な項目を自動翻訳して保存します。',
    allHint: 'このミッションを英語、日本語、中国語に自動翻訳して保存します。',
  },

  'zh-CN': {
    introduction: '管理任务名称、说明、地址和二维码设置位置的多语言翻译。',
    original: '韩语原文',
    originalHint: '根据服务器上已保存的任务原文进行翻译。',
    title: '任务名称',
    description: '任务说明',
    address: '地点 / 地址',
    qrLocationNote: '二维码设置位置说明',
    manual: '人工翻译',
    auto: '自动翻译',
    missing: '未翻译',
    modified: '未保存的修改',
    notRequired: '无需翻译',
    placeholder: '请输入翻译或使用自动翻译。',
    save: '保存人工翻译',
    saveAuto: '自动翻译并保存',
    generateAll: '自动翻译所有语言',
    reset: '取消修改',
    reload: '重新加载',
    loading: '正在加载任务翻译数据。',
    saving: '正在保存...',
    translating: '正在自动翻译...',
    reloading: '正在重新加载...',
    saved: '人工翻译已保存。',
    completed: '自动翻译及保存已完成。',
    upToDate: '当前语言的所有翻译均已是最新状态。',
    allUpToDate: '所有语言的翻译均已是最新状态。',
    noChanges: '没有需要保存的修改。',
    failure: '翻译处理失败，请重试。',
    partial: '部分内容翻译失败，可以重新执行自动翻译。',
    autoFailed: '自动翻译请求未能完成，请重新加载后确认。',
    savedAutoFailed:
      '人工翻译已保存，但自动翻译请求未能完成，请重新加载后确认。',
    refreshFailed: '保存请求已成功，但无法加载最新翻译。请重新加载进行确认。',
    notConfigured: '尚未配置自动翻译API，但仍可使用人工翻译。',
    locked: '已结束或归档的挑战无法修改任务翻译。',
    unsaved: '请先保存或取消修改。',
    confirmReset: '是否取消未保存的修改？',
    confirmAuto: '是否保留人工修改，并自动翻译和保存其余内容？',
    priority: '优先使用人工翻译。清空并保存已有翻译后，可以再次进行自动翻译。',
    empty: '暂无原文',
    count: '新翻译的项目',
    failedCount: '翻译失败的项目',
    savedStatus: '已保存的内容',
    unsavedStatus: '存在未保存的修改。',
    autoHint: '自动翻译并保存当前语言中需要翻译的内容。',
    allHint: '自动翻译并保存此任务的英语、日语和简体中文内容。',
  },
} as const

/*
 * 지구본 아이콘
 */
function GlobeIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />

      <path d="M2 12h20" />

      <ellipse cx="12" cy="12" rx="4.5" ry="10" />
    </svg>
  )
}

/*
 * 저장 완료 아이콘
 */
function CheckIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />

      <path d="m8 12 3 3 5-6" />
    </svg>
  )
}

/*
 * 새로고침 아이콘
 */
function ReloadIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M20 11a8 8 0 1 0-2.4 5.7" />

      <path d="M20 4v7h-7" />
    </svg>
  )
}

function LoadingIcon() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  )
}

/*
 * 빈 번역 필드
 */
function emptyField(): TranslationFieldValue {
  return {
    value: null,
    source: null,
    sourceHash: null,
  }
}

/*
 * 빈 언어별 번역 객체
 */
function emptyTranslation(locale: TranslationLocale): Translation {
  return {
    locale,

    title: emptyField(),

    description: emptyField(),

    address: emptyField(),

    qrLocationNote: emptyField(),
  }
}

/*
 * 서버에 저장된 번역을 입력란 형태로 변환
 */
function createDraft(translation?: Translation): Draft {
  return {
    title: translation?.title.value ?? '',

    description: translation?.description.value ?? '',

    address: translation?.address.value ?? '',

    qrLocationNote: translation?.qrLocationNote.value ?? '',
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

/*
 * Mission 번역 API 응답 검증
 *
 * 다른 Mission 또는 Challenge의 데이터가
 * 잘못 표시되지 않도록 ID도 함께 확인한다.
 */
function parseTranslationResponse(
  value: unknown,
  missionId: number,
  challengeId: number,
): TranslationResponse {
  if (
    !isObject(value) ||
    value.missionId !== missionId ||
    value.challengeId !== challengeId ||
    !isObject(value.original) ||
    !Array.isArray(value.translations) ||
    typeof value.autoTranslationConfigured !== 'boolean'
  ) {
    throw new Error('Invalid mission translation response')
  }

  const original = value.original

  const translationRecords: unknown[] = value.translations

  const autoTranslationConfigured = value.autoTranslationConfigured

  if (
    typeof original.title !== 'string' ||
    !isNullableString(original.description) ||
    !isNullableString(original.address) ||
    !isNullableString(original.qrLocationNote)
  ) {
    throw new Error('Invalid mission original content')
  }

  const originalContent: OriginalContent = {
    title: original.title,

    description: original.description,

    address: original.address,

    qrLocationNote: original.qrLocationNote,
  }

  const translations = LANGUAGES.map(({ value: locale }) => {
    const record = translationRecords.find(
      (item: unknown) => isObject(item) && item.locale === locale,
    )

    if (!isObject(record)) {
      throw new Error('Missing mission translation record')
    }

    const translation = emptyTranslation(locale)

    for (const field of FIELDS) {
      const item = record[field]

      if (!isObject(item)) {
        throw new Error('Invalid mission translation field')
      }

      if (!isNullableString(item.value)) {
        throw new Error('Invalid mission translation value')
      }

      if (
        item.source !== null &&
        item.source !== 'MANUAL' &&
        item.source !== 'AUTO'
      ) {
        throw new Error('Invalid mission translation source')
      }

      if (!isNullableString(item.sourceHash)) {
        throw new Error('Invalid mission translation hash')
      }

      translation[field] = {
        value: item.value,

        source: item.source,

        sourceHash: item.sourceHash,
      }
    }

    return translation
  })

  return {
    missionId,

    challengeId,

    original: originalContent,

    translations,

    autoTranslationConfigured,
  }
}

/*
 * 자동 번역 처리 결과 검증
 */
function parseAutoResult(
  value: unknown,
  missionId: number,
  challengeId: number,
  locale: TranslationLocale,
): AutoTranslationResult {
  if (
    !isObject(value) ||
    value.missionId !== missionId ||
    value.challengeId !== challengeId ||
    value.locale !== locale ||
    typeof value.translatedCount !== 'number' ||
    typeof value.failedCount !== 'number' ||
    !Number.isInteger(value.translatedCount) ||
    !Number.isInteger(value.failedCount) ||
    value.translatedCount < 0 ||
    value.failedCount < 0
  ) {
    throw new Error('Invalid mission auto translation result')
  }

  return {
    translatedCount: value.translatedCount,

    failedCount: value.failedCount,
  }
}

/*
 * Mission 번역 관리 컴포넌트
 *
 * Mission이 변경되면 내부 편집 상태를
 * 초기화하도록 key를 사용한다.
 */
export default function MissionTranslations(props: Props) {
  return (
    <MissionTranslationEditor
      key={`${props.challengeId}-${props.missionId}`}
      {...props}
    />
  )
}

function MissionTranslationEditor({
  missionId,
  challengeId,
  editable = true,
  disabled = false,
  onDirtyChange,
  onBusyChange,
}: Props) {
  const router = useRouter()

  const currentLocale = useLocale()

  const t = COPY[currentLocale as keyof typeof COPY] ?? COPY.ko

  const [locale, setLocale] = useState<TranslationLocale>('en')

  const [data, setData] = useState<TranslationResponse | null>(null)

  const [draft, setDraft] = useState<Draft>({
    ...EMPTY_DRAFT,
  })

  const [loading, setLoading] = useState(true)

  const [action, setAction] = useState<ActionType>(null)

  const [message, setMessage] = useState('')

  const [error, setError] = useState('')

  const [requiresReload, setRequiresReload] = useState(false)

  const requestLock = useRef(false)

  const mounted = useRef(false)

  const baseUrl = `${API_BASE_URL}/missions/${missionId}/translations`

  const selectedTranslation = data?.translations.find(
    (item) => item.locale === locale,
  )

  const savedDraft = createDraft(selectedTranslation)

  /*
   * 직접 변경된 항목만 저장한다.
   */
  const changedFields = FIELDS.filter(
    (field) => draft[field].trim() !== savedDraft[field].trim(),
  )

  const dirty = changedFields.length > 0

  const busy = action !== null

  const configured = data?.autoTranslationConfigured === true

  const controlsDisabled = loading || busy || disabled

  const canEdit =
    editable && !controlsDisabled && !requiresReload && data !== null

  /*
   * 부모 페이지에 미저장 변경 여부 전달
   *
   * 다른 Mission 카드 선택 및 닫기 시
   * 변경 내용 유실 방지에 사용한다.
   */
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  /*
   * 부모 페이지에 번역 작업 상태 전달
   *
   * 번역 중 Mission 변경 또는 전체 콘텐츠
   * 일괄 번역 실행을 제한하는 데 사용한다.
   */
  useEffect(() => {
    onBusyChange?.(loading || busy)
  }, [loading, busy, onBusyChange])

  /*
   * 컴포넌트 종료 시 부모 상태 정리
   */
  useEffect(() => {
    return () => {
      onDirtyChange?.(false)

      onBusyChange?.(false)
    }
  }, [onDirtyChange, onBusyChange])

  /*
   * 저장하지 않은 내용이 있는 경우
   * 브라우저 새로고침 및 종료 경고
   */
  useEffect(() => {
    if (!dirty) {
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
  }, [dirty])

  /*
   * 기관 인증이 필요한 API 요청
   */
  async function request(
    url: string,
    options: RequestInit = {},
  ): Promise<unknown> {
    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      throw new Error('Authentication required')
    }

    const headers = new Headers(options.headers)

    headers.set('Authorization', `Bearer ${accessToken}`)

    if (options.body) {
      headers.set('Content-Type', 'application/json')
    }

    const response = await fetch(url, {
      ...options,

      headers,

      cache: 'no-store',
    })

    if (response.status === 401) {
      sessionStorage.removeItem('accessToken')

      sessionStorage.removeItem('user')

      router.replace('/login')

      throw new Error('Authentication expired')
    }

    const result = await response.json().catch(() => null)

    if (!response.ok) {
      console.warn('Mission translation API error:', {
        status: response.status,
        missionId,
      })

      throw new Error(`Mission translation request failed: ${response.status}`)
    }

    return result
  }

  /*
   * 현재 Mission에 저장된 번역 조회
   */
  async function fetchTranslations(
    selectedLocale: TranslationLocale,
    signal?: AbortSignal,
  ) {
    const result = await request(baseUrl, {
      signal,
    })

    const parsed = parseTranslationResponse(result, missionId, challengeId)

    if (!mounted.current || signal?.aborted) {
      return
    }

    setData(parsed)

    setDraft(
      createDraft(
        parsed.translations.find((item) => item.locale === selectedLocale),
      ),
    )

    setRequiresReload(false)
  }

  /*
   * Mission 선택 시 번역 데이터 조회
   *
   * 모든 Mission의 번역을 미리 요청하지 않고
   * 선택한 Mission의 데이터만 조회한다.
   */
  useEffect(() => {
    mounted.current = true

    const controller = new AbortController()

    async function load() {
      setLoading(true)

      setData(null)

      setDraft({
        ...EMPTY_DRAFT,
      })

      setLocale('en')

      setRequiresReload(false)

      setMessage('')

      setError('')

      try {
        await fetchTranslations('en', controller.signal)
      } catch (err) {
        if (mounted.current && !controller.signal.aborted) {
          console.warn('Failed to load mission translations', err)

          setError(t.failure)
        }
      } finally {
        if (mounted.current && !controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void load()

    return () => {
      mounted.current = false

      controller.abort()
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missionId, challengeId])

  /*
   * 번역 대상 언어 변경
   */
  function handleSelectLocale(nextLocale: TranslationLocale) {
    if (controlsDisabled || requiresReload || nextLocale === locale) {
      return
    }

    if (dirty) {
      setError(t.unsaved)

      return
    }

    setLocale(nextLocale)

    setDraft(
      createDraft(
        data?.translations.find((item) => item.locale === nextLocale),
      ),
    )

    setMessage('')

    setError('')
  }

  /*
   * 직접 번역 입력
   */
  function handleChange(field: TranslationField, value: string) {
    if (!canEdit) {
      return
    }

    setDraft((previous) => ({
      ...previous,

      [field]: value,
    }))

    setError('')

    setMessage('')
  }

  /*
   * 저장하지 않은 수정 취소
   *
   * DB에 저장된 기존 번역은 삭제하지 않는다.
   */
  function handleReset() {
    if (controlsDisabled || requiresReload) {
      return
    }

    if (dirty && !window.confirm(t.confirmReset)) {
      return
    }

    setDraft(createDraft(selectedTranslation))

    setError('')

    setMessage('')
  }

  /*
   * 중복 번역 요청 방지
   */
  async function runAction(
    actionType: Exclude<ActionType, null>,
    callback: () => Promise<void>,
  ) {
    if (requestLock.current) {
      return
    }

    requestLock.current = true

    setAction(actionType)

    setMessage('')

    setError('')

    try {
      await callback()
    } catch (err) {
      console.warn('Mission translation action failed', err)

      if (mounted.current) {
        setError(t.failure)
      }
    } finally {
      requestLock.current = false

      if (mounted.current) {
        setAction(null)
      }
    }
  }

  /*
   * 변경한 번역 필드만 MANUAL로 저장
   *
   * 기존 AUTO 번역을 수정하지 않았다면
   * PATCH 요청에 포함하지 않는다.
   *
   * 빈 문자열로 변경한 항목은
   * null로 전송하여 기존 번역을 제거한다.
   */
  async function saveChangedFields() {
    const body: Partial<Record<TranslationField, string | null>> = {}

    for (const field of changedFields) {
      body[field] = draft[field].trim() || null
    }

    if (Object.keys(body).length === 0) {
      return false
    }

    await request(`${baseUrl}/${encodeURIComponent(locale)}`, {
      method: 'PATCH',

      body: JSON.stringify(body),
    })

    return true
  }

  /*
   * 저장 요청 이후 최신 번역 재조회
   *
   * 저장은 성공했으나 조회가 실패하면
   * 이전 데이터로 다시 저장하지 않도록 제한한다.
   */
  async function refreshAfterSave() {
    try {
      await fetchTranslations(locale)

      return true
    } catch (err) {
      console.warn('Mission translation saved but refresh failed', err)

      if (mounted.current) {
        setRequiresReload(true)

        setError(t.refreshFailed)
      }

      return false
    }
  }

  /*
   * 직접 번역 저장
   *
   * Google Translation API를 호출하지 않는다.
   */
  async function handleSave() {
    if (!canEdit) {
      return
    }

    if (!dirty) {
      setMessage(t.noChanges)

      return
    }

    await runAction('save', async () => {
      const saved = await saveChangedFields()

      if (!saved) {
        if (mounted.current) {
          setMessage(t.noChanges)
        }

        return
      }

      const refreshed = await refreshAfterSave()

      if (mounted.current && refreshed) {
        setMessage(t.saved)
      }
    })
  }

  /*
   * 자동 번역 처리 결과 메시지
   *
   * 전체 성공 / 최신 상태 / 일부 실패 /
   * 전체 실패를 구분한다.
   */
  function showAutoResult(
    result: AutoTranslationResult,
    allLanguages: boolean,
  ) {
    if (!mounted.current) {
      return
    }

    const { translatedCount, failedCount } = result

    /*
     * 번역 실패가 없는 경우
     */
    if (failedCount === 0) {
      if (translatedCount === 0) {
        setMessage(allLanguages ? t.allUpToDate : t.upToDate)

        return
      }

      setMessage(`${t.completed} ${t.count}: ${translatedCount}`)

      return
    }

    /*
     * 모든 번역 대상 항목이 실패한 경우
     */
    if (translatedCount === 0) {
      setError(`${t.failure} ${t.failedCount}: ${failedCount}`)

      return
    }

    /*
     * 일부 항목만 성공한 경우
     */
    setMessage(`${t.count}: ${translatedCount}`)

    setError(`${t.partial} ${t.failedCount}: ${failedCount}`)
  }

  /*
   * 자동 번역 후 저장
   *
   * 현재 선택한 언어를 대상으로 처리한다.
   *
   * 직접 수정한 번역이 있다면 먼저 보존한다.
   *
   * 나머지 미번역 또는 갱신이 필요한 AUTO
   * 항목을 Backend에서 번역하여 저장한다.
   */
  async function handleAutoTranslate() {
    if (!canEdit) {
      return
    }

    if (!configured) {
      setError(t.notConfigured)

      return
    }

    if (dirty && !window.confirm(t.confirmAuto)) {
      return
    }

    await runAction('auto', async () => {
      let manualSaved = false

      /*
       * 직접 수정한 번역 보존
       */
      if (dirty) {
        manualSaved = await saveChangedFields()

        if (manualSaved) {
          const refreshed = await refreshAfterSave()

          if (!refreshed) {
            return
          }
        }
      }

      /*
       * 선택 언어 자동 번역 요청
       */
      let result: AutoTranslationResult

      try {
        result = parseAutoResult(
          await request(`${baseUrl}/${encodeURIComponent(locale)}/auto`, {
            method: 'POST',
          }),

          missionId,

          challengeId,

          locale,
        )
      } catch (err) {
        console.warn('Mission automatic translation request failed', err)

        /*
         * 네트워크 오류 등으로 저장 여부가
         * 확실하지 않으면 재조회하도록 제한한다.
         */
        if (mounted.current) {
          setRequiresReload(true)

          setError(manualSaved ? t.savedAutoFailed : t.autoFailed)
        }

        return
      }

      /*
       * 자동 번역된 결과는 Backend에서
       * 이미 DB에 저장되었으므로 재조회만 한다.
       */
      const refreshed = await refreshAfterSave()

      if (!refreshed) {
        return
      }

      showAutoResult(result, false)

      if (manualSaved && mounted.current) {
        setMessage((previous) =>
          previous ? `${t.saved} ${previous}` : t.saved,
        )
      }
    })
  }

  /*
   * 현재 Mission의 전체 언어 자동 번역
   *
   * 영어 / 일본어 / 중국어
   *
   * 다른 Mission이나 Challenge의 번역에는
   * 영향을 주지 않는다.
   */
  async function handleGenerateAll() {
    if (!canEdit) {
      return
    }

    if (dirty) {
      setError(t.unsaved)

      return
    }

    if (!configured) {
      setError(t.notConfigured)

      return
    }

    await runAction('autoAll', async () => {
      let translatedCount = 0

      let failedCount = 0

      try {
        const result = await request(`${baseUrl}/auto`, {
          method: 'POST',
        })

        if (
          !isObject(result) ||
          result.missionId !== missionId ||
          result.challengeId !== challengeId ||
          !Array.isArray(result.results) ||
          result.results.length !== LANGUAGES.length
        ) {
          throw new Error('Invalid all language translation result')
        }

        const results: unknown[] = result.results

        /*
         * 각 언어의 결과가 정확히 존재하는지
         * 확인한 뒤 성공 및 실패 수를 합산한다.
         */
        for (const language of LANGUAGES) {
          const matches = results.filter(
            (item) => isObject(item) && item.locale === language.value,
          )

          if (matches.length !== 1) {
            throw new Error('Missing or duplicate translation result')
          }

          const parsed = parseAutoResult(
            matches[0],

            missionId,

            challengeId,

            language.value,
          )

          translatedCount += parsed.translatedCount

          failedCount += parsed.failedCount
        }
      } catch (err) {
        console.warn('Mission all language translation request failed', err)

        if (mounted.current) {
          setRequiresReload(true)

          setError(t.autoFailed)
        }

        return
      }

      const refreshed = await refreshAfterSave()

      if (!refreshed) {
        return
      }

      showAutoResult(
        {
          translatedCount,
          failedCount,
        },

        true,
      )
    })
  }

  /*
   * 번역 데이터 다시 불러오기
   */
  async function handleReload() {
    if (controlsDisabled) {
      return
    }

    if (dirty && !window.confirm(t.confirmReset)) {
      return
    }

    await runAction('reload', async () => {
      await fetchTranslations(locale)
    })
  }

  /*
   * 번역 항목별 저장 상태
   */
  function getFieldStatus(field: TranslationField) {
    if (changedFields.includes(field)) {
      return {
        label: t.modified,

        style: 'bg-amber-50 text-amber-700',
      }
    }

    const value = selectedTranslation?.[field]

    if (value?.source === 'MANUAL' && value.value) {
      return {
        label: t.manual,

        style: 'bg-sky-100 text-sky-800',
      }
    }

    if (value?.source === 'AUTO' && value.value) {
      return {
        label: t.auto,

        style: 'bg-sky-50 text-sky-700',
      }
    }

    if (!data?.original[field]?.trim()) {
      return {
        label: t.notRequired,

        style: 'bg-slate-100 text-slate-400',
      }
    }

    return {
      label: t.missing,

      style: 'bg-slate-100 text-slate-500',
    }
  }

  /*
   * 공통 버튼 스타일
   *
   * Challenge 번역 화면과 동일한
   * 파란색 디자인을 유지한다.
   */
  const secondaryButton =
    'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400'

  const primaryButton =
    'inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300'

  const outlineBlueButton =
    'inline-flex items-center justify-center gap-2 rounded-xl border border-sky-300 bg-white px-4 py-3 text-sm font-bold text-sky-700 transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400'

  const fieldClass =
    'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-100'

  return (
    <section className="mt-5" aria-busy={loading || busy}>
      {/* 번역 관리 안내 및 새로고침 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-xl text-sm leading-6 text-slate-500">
          {t.introduction}
        </p>

        <button
          type="button"
          onClick={() => void handleReload()}
          disabled={controlsDisabled}
          className={secondaryButton}
        >
          {action === 'reload' ? <LoadingIcon /> : <ReloadIcon />}

          {action === 'reload' ? t.reloading : t.reload}
        </button>
      </div>

      {/* 번역 로딩 */}
      {loading && (
        <div
          role="status"
          className="mt-5 flex items-center gap-3 rounded-xl bg-slate-50 p-5 text-sm font-semibold text-slate-500"
        >
          <LoadingIcon />

          {t.loading}
        </div>
      )}

      {/* 운영 상태에 따른 수정 제한 */}
      {!editable && (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-700">
          {t.locked}
        </div>
      )}

      {data && (
        <>
          {/* 자동 번역 API 설정 여부 */}
          {!configured && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
              {t.notConfigured}
            </div>
          )}

          {/* 한국어 원본 */}
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <p className="font-bold text-slate-800">{t.original}</p>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              {t.originalHint}
            </p>

            {FIELDS.map((field) => (
              <div key={field} className="mt-4">
                <p className="text-xs font-bold text-slate-500">{t[field]}</p>

                <p className="mt-1 whitespace-pre-wrap wrap-break-word text-sm leading-6 text-slate-800">
                  {data.original[field] || t.empty}
                </p>
              </div>
            ))}
          </div>

          {/* 번역 대상 언어 선택 */}
          <div className="mt-6 grid grid-cols-3 gap-2">
            {LANGUAGES.map((language) => {
              const selected = locale === language.value

              return (
                <button
                  key={language.value}
                  type="button"
                  lang={language.value}
                  aria-pressed={selected}
                  onClick={() => handleSelectLocale(language.value)}
                  disabled={controlsDisabled || requiresReload}
                  className={`rounded-xl border px-2 py-3 text-sm font-bold transition ${
                    selected
                      ? 'border-sky-500 bg-sky-50 text-sky-700 ring-2 ring-sky-100'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50/40'
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  {language.label}
                </button>
              )
            })}
          </div>

          {/* 미저장 변경 여부 */}
          {!requiresReload && (
            <div
              className={`mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${
                dirty
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-slate-50 text-slate-500'
              }`}
            >
              {dirty ? (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
                />
              ) : (
                <CheckIcon />
              )}

              {dirty ? t.unsavedStatus : t.savedStatus}
            </div>
          )}

          {/* 미션 번역 입력 영역 */}
          <div className="mt-6 space-y-5">
            {FIELDS.map((field) => {
              const status = getFieldStatus(field)

              const inputId = `mission-translation-${missionId}-${locale}-${field}`

              /*
               * 설명과 QR 위치 안내는
               * 여러 줄 입력이 가능하도록 한다.
               */
              const multiline =
                field === 'description' || field === 'qrLocationNote'

              return (
                <div key={field}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={inputId}
                      className="text-sm font-bold text-slate-800"
                    >
                      {t[field]}
                    </label>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${status.style}`}
                    >
                      {status.label}
                    </span>
                  </div>

                  {multiline ? (
                    <textarea
                      id={inputId}
                      lang={locale}
                      value={draft[field]}
                      rows={field === 'description' ? 5 : 3}
                      maxLength={MAX_LENGTHS[field]}
                      placeholder={t.placeholder}
                      onChange={(event) =>
                        handleChange(field, event.target.value)
                      }
                      disabled={!canEdit}
                      className={`${fieldClass} resize-y`}
                    />
                  ) : (
                    <input
                      id={inputId}
                      type="text"
                      lang={locale}
                      value={draft[field]}
                      maxLength={MAX_LENGTHS[field]}
                      placeholder={t.placeholder}
                      onChange={(event) =>
                        handleChange(field, event.target.value)
                      }
                      disabled={!canEdit}
                      className={fieldClass}
                    />
                  )}

                  <p className="mt-1 text-right text-xs text-slate-400">
                    {draft[field].length}
                    {' / '}
                    {MAX_LENGTHS[field]}
                  </p>
                </div>
              )
            })}
          </div>

          {/* 직접 번역 우선 정책 안내 */}
          <div className="mt-5 rounded-xl border border-sky-100 bg-sky-50 p-4">
            <p className="text-xs leading-6 text-sky-700">{t.priority}</p>
          </div>

          {/* 번역 및 저장 버튼 */}
          <div className="mt-5 flex flex-wrap gap-2">
            {/* 직접 번역 저장 */}
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!canEdit || !dirty}
              className={primaryButton}
            >
              {action === 'save' ? <LoadingIcon /> : <CheckIcon />}

              {action === 'save' ? t.saving : t.save}
            </button>

            {/* 자동 번역 후 저장 */}
            <button
              type="button"
              onClick={() => void handleAutoTranslate()}
              disabled={!canEdit || !configured}
              className={primaryButton}
            >
              {action === 'auto' ? (
                <LoadingIcon />
              ) : (
                <GlobeIcon className="h-4 w-4" />
              )}

              {action === 'auto' ? t.translating : t.saveAuto}
            </button>

            {/* 수정 취소 */}
            <button
              type="button"
              onClick={handleReset}
              disabled={controlsDisabled || requiresReload || !dirty}
              className={secondaryButton}
            >
              {t.reset}
            </button>
          </div>

          <p className="mt-3 text-xs leading-5 text-slate-500">{t.autoHint}</p>

          {/* 현재 Mission의 전체 언어 자동 번역 */}
          <div className="mt-5 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={() => void handleGenerateAll()}
              disabled={!canEdit || !configured || dirty}
              className={`${outlineBlueButton} w-full`}
            >
              {action === 'autoAll' ? <LoadingIcon /> : <GlobeIcon />}

              {action === 'autoAll' ? t.translating : t.generateAll}
            </button>

            <p className="mt-2 text-center text-xs leading-5 text-slate-500">
              {t.allHint}
            </p>
          </div>
        </>
      )}

      {/* 성공 및 처리 결과 메시지 */}
      {message && (
        <div
          role="status"
          className="mt-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4"
        >
          <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />

          <p className="text-sm font-semibold leading-6 text-emerald-700">
            {message}
          </p>
        </div>
      )}

      {/* 실패 및 미저장 안내 */}
      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4"
        >
          <p className="text-sm font-semibold leading-6 text-red-700">
            {error}
          </p>
        </div>
      )}
    </section>
  )
}
