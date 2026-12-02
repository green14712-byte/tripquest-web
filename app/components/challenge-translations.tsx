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

const FIELDS = ['title', 'description', 'region'] as const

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
  region: string | null
}

type TranslationResponse = {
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

type Props = {
  challengeId: number
  editable?: boolean
  disabled?: boolean

  /*
   * 부모 페이지에서 전체 콘텐츠 자동 번역을
   * 제어하기 위한 상태 전달 속성
   */
  onDirtyChange?: (dirty: boolean) => void
  onBusyChange?: (busy: boolean) => void
  onReadyChange?: (ready: boolean) => void
  onConfiguredChange?: (configured: boolean) => void

  /*
   * 전체 콘텐츠 자동 번역 완료 후
   * 부모 페이지에서 값을 변경하면 재조회한다.
   */
  refreshKey?: number
}

type ActionType = 'save' | 'auto' | 'autoAll' | 'reload' | null

const MAX_LENGTHS: Record<TranslationField, number> = {
  title: 300,
  description: 10000,
  region: 300,
}

const EMPTY_DRAFT: Draft = {
  title: '',
  description: '',
  region: '',
}

const COPY = {
  ko: {
    introduction: '챌린지의 외국어 제목, 설명 및 지역을 관리합니다.',
    original: '한국어 원본',
    originalHint: '서버에 저장된 원본을 기준으로 번역합니다.',
    title: '챌린지 제목',
    description: '챌린지 설명',
    region: '지역',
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
    loading: '번역 데이터를 불러오는 중입니다.',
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
    refreshLoadFailed:
      '최신 번역 데이터를 불러오지 못했습니다. 다시 불러오기를 눌러 확인해주세요.',
    saveUncertain:
      '저장 요청 결과를 확인하지 못했습니다. 다시 불러오기 후 저장 여부를 확인해주세요.',
    notConfigured:
      '자동 번역 API가 설정되지 않았습니다. 직접 번역은 사용할 수 있습니다.',
    locked: '종료되거나 보관된 챌린지의 번역은 수정할 수 없습니다.',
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
      '영어, 일본어, 중국어의 번역이 필요한 항목을 자동 번역하고 저장합니다.',
  },

  en: {
    introduction:
      'Manage translated challenge titles, descriptions and regions.',
    original: 'Korean original',
    originalHint: 'Translations use the original content saved on the server.',
    title: 'Challenge title',
    description: 'Challenge description',
    region: 'Region',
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
    loading: 'Loading translations...',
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
    refreshLoadFailed:
      'The latest translations could not be loaded. Please reload to verify.',
    saveUncertain:
      'The save result could not be verified. Reload to check whether your changes were saved.',
    notConfigured:
      'Automatic translation is not configured. Manual translation is available.',
    locked: 'Translations of ended or archived challenges cannot be edited.',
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
      'Automatically translate and save fields that need translation in English, Japanese and Simplified Chinese.',
  },

  ja: {
    introduction: 'チャレンジ名、説明、地域の翻訳を管理します。',
    original: '韓国語の原文',
    originalHint: 'サーバーに保存された原文を使用して翻訳します。',
    title: 'チャレンジ名',
    description: 'チャレンジの説明',
    region: '地域',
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
    loading: '翻訳データを読み込み中です。',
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
    refreshLoadFailed:
      '最新の翻訳を取得できませんでした。再読み込みして確認してください。',
    saveUncertain:
      '保存結果を確認できませんでした。再読み込みして保存状態を確認してください。',
    notConfigured: '自動翻訳APIが設定されていません。手動翻訳は利用できます。',
    locked: '終了またはアーカイブされたチャレンジの翻訳は編集できません。',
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
    allHint: '英語、日本語、中国語の翻訳が必要な項目を自動翻訳して保存します。',
  },

  'zh-CN': {
    introduction: '管理挑战名称、说明和地区的多语言翻译。',
    original: '韩语原文',
    originalHint: '根据服务器上已保存的原文进行翻译。',
    title: '挑战名称',
    description: '挑战说明',
    region: '地区',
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
    loading: '正在加载翻译数据。',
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
    refreshLoadFailed: '无法加载最新翻译，请重新加载进行确认。',
    saveUncertain: '无法确认保存结果，请重新加载以检查是否已保存。',
    notConfigured: '尚未配置自动翻译API，但仍可使用人工翻译。',
    locked: '已结束或归档的挑战无法修改翻译。',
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
    allHint: '自动翻译并保存英语、日语和简体中文中需要翻译的内容。',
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
 * 다시 불러오기 아이콘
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

/*
 * 번역 중 로딩 아이콘
 */
function LoadingIcon() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  )
}

/*
 * 빈 번역 객체
 */
function emptyTranslation(locale: TranslationLocale): Translation {
  return {
    locale,

    title: {
      value: null,
      source: null,
      sourceHash: null,
    },

    description: {
      value: null,
      source: null,
      sourceHash: null,
    },

    region: {
      value: null,
      source: null,
      sourceHash: null,
    },
  }
}

/*
 * 서버 번역 데이터를 입력란에 사용할 형태로 변환
 */
function createDraft(translation?: Translation): Draft {
  return {
    title: translation?.title.value ?? '',
    description: translation?.description.value ?? '',
    region: translation?.region.value ?? '',
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/*
 * Backend 번역 응답 검증
 *
 * 기존 API 응답 구조를 유지한다.
 */
function parseTranslationResponse(
  value: unknown,
  challengeId: number,
): TranslationResponse {
  if (
    !isObject(value) ||
    value.challengeId !== challengeId ||
    !isObject(value.original) ||
    typeof value.original.title !== 'string' ||
    !Array.isArray(value.translations) ||
    typeof value.autoTranslationConfigured !== 'boolean'
  ) {
    throw new Error('Invalid translation response')
  }

  const translationRecords: unknown[] = value.translations

  const original = value.original

  const autoTranslationConfigured = value.autoTranslationConfigured

  for (const field of ['description', 'region'] as const) {
    const originalValue = original[field]

    if (originalValue !== null && typeof originalValue !== 'string') {
      throw new Error('Invalid original content')
    }
  }

  const translations = LANGUAGES.map(({ value: locale }) => {
    const records = translationRecords.filter(
      (item: unknown) => isObject(item) && item.locale === locale,
    )

    if (records.length !== 1 || !isObject(records[0])) {
      throw new Error('Missing or duplicate translation record')
    }

    const record = records[0]

    const translation = emptyTranslation(locale)

    for (const field of FIELDS) {
      const item = record[field]

      if (!isObject(item)) {
        throw new Error('Invalid translation field')
      }

      if (item.value !== null && typeof item.value !== 'string') {
        throw new Error('Invalid translation value')
      }

      if (
        item.source !== null &&
        item.source !== 'MANUAL' &&
        item.source !== 'AUTO'
      ) {
        throw new Error('Invalid translation source')
      }

      if (item.sourceHash !== null && typeof item.sourceHash !== 'string') {
        throw new Error('Invalid translation hash')
      }

      translation[field] = {
        value: item.value as string | null,
        source: item.source as TranslationSource,
        sourceHash: item.sourceHash as string | null,
      }
    }

    return translation
  })

  return {
    challengeId,

    original: {
      title: original.title as string,

      description: original.description as string | null,

      region: original.region as string | null,
    },

    translations,

    autoTranslationConfigured,
  }
}

/*
 * 자동 번역 처리 결과 검증
 *
 * 현재 Challenge와 선택 언어의 결과인지도
 * 함께 확인한다.
 */
function parseAutoResult(
  value: unknown,
  challengeId: number,
  locale: TranslationLocale,
): AutoTranslationResult {
  if (
    !isObject(value) ||
    value.challengeId !== challengeId ||
    value.locale !== locale ||
    typeof value.translatedCount !== 'number' ||
    typeof value.failedCount !== 'number' ||
    !Number.isInteger(value.translatedCount) ||
    !Number.isInteger(value.failedCount) ||
    value.translatedCount < 0 ||
    value.failedCount < 0
  ) {
    throw new Error('Invalid auto translation response')
  }

  return {
    translatedCount: value.translatedCount,
    failedCount: value.failedCount,
  }
}

/*
 * API 요청 실패 상태
 *
 * 서버가 반환한 HTTP 오류와
 * 네트워크 오류를 구분하기 위해 사용한다.
 */
class TranslationRequestError extends Error {
  constructor(public readonly status: number) {
    super(`Translation request failed: ${status}`)

    this.name = 'TranslationRequestError'
  }
}

/*
 * Challenge 번역 컴포넌트
 *
 * Challenge가 변경되면 기존 편집 상태를
 * 새 Challenge와 공유하지 않도록 초기화한다.
 */
export default function ChallengeTranslations(props: Props) {
  return <ChallengeTranslationEditor key={props.challengeId} {...props} />
}

/*
 * 실제 Challenge 기본정보 번역 편집 영역
 */
function ChallengeTranslationEditor({
  challengeId,
  editable = true,
  disabled = false,
  onDirtyChange,
  onBusyChange,
  onReadyChange,
  onConfiguredChange,
  refreshKey = 0,
}: Props) {
  const router = useRouter()

  const currentLocale = useLocale()

  const t = COPY[currentLocale as keyof typeof COPY] ?? COPY.ko

  /*
   * 번역 대상 언어
   *
   * 사이트 표시 언어와 별도로 관리한다.
   */
  const [locale, setLocale] = useState<TranslationLocale>('en')

  const selectedLocaleRef = useRef<TranslationLocale>('en')

  /*
   * 번역 조회 및 편집 데이터
   */
  const [data, setData] = useState<TranslationResponse | null>(null)

  const [draft, setDraft] = useState<Draft>({
    ...EMPTY_DRAFT,
  })

  /*
   * 요청 처리 상태
   */
  const [loading, setLoading] = useState(true)

  const [action, setAction] = useState<ActionType>(null)

  const [error, setError] = useState('')

  const [message, setMessage] = useState('')

  const [requiresReload, setRequiresReload] = useState(false)

  /*
   * 부모 페이지가 요청한 최신 refreshKey의
   * 조회 완료 여부를 관리한다.
   */
  const [loadedRefreshKey, setLoadedRefreshKey] = useState<number | null>(null)

  /*
   * 중복 요청 및 오래된 응답 방지
   */
  const requestLock = useRef(false)

  const mounted = useRef(false)

  const currentRequestId = useRef(0)

  /*
   * 부모 페이지 콜백의 최신 참조를 유지한다.
   *
   * 부모 페이지가 다시 렌더링되어도
   * 컴포넌트 종료 상태가 잘못 전달되지 않게 한다.
   */
  const callbacksRef = useRef({
    onDirtyChange,
    onBusyChange,
    onReadyChange,
    onConfiguredChange,
  })

  useEffect(() => {
    callbacksRef.current = {
      onDirtyChange,
      onBusyChange,
      onReadyChange,
      onConfiguredChange,
    }
  }, [onDirtyChange, onBusyChange, onReadyChange, onConfiguredChange])

  const baseUrl = `${API_BASE_URL}/challenges/${challengeId}/translations`

  const selectedTranslation = data?.translations.find(
    (item) => item.locale === locale,
  )

  const savedDraft = createDraft(selectedTranslation)

  /*
   * 실제로 변경된 번역 항목
   */
  const changedFields = FIELDS.filter(
    (field) => draft[field].trim() !== savedDraft[field].trim(),
  )

  /*
   * 저장하지 않은 직접 번역 여부
   */
  const dirty = changedFields.length > 0

  /*
   * 자동 번역 API 설정 여부
   */
  const configured = data?.autoTranslationConfigured === true

  /*
   * 부모 페이지가 새로운 번역 데이터 조회를
   * 요청했는지 확인한다.
   *
   * useEffect가 실행되기 전에도
   * 이전 데이터로 편집하지 못하도록 한다.
   */
  const refreshPending = loadedRefreshKey !== refreshKey

  /*
   * 개별 번역 요청 처리 여부
   */
  const busy = action !== null

  /*
   * 부모 페이지에 전달하는 전체 작업 상태
   */
  const operationBusy = loading || busy || refreshPending

  /*
   * 번역 데이터가 정상적으로 조회되어
   * 사용할 수 있는 상태인지 확인한다.
   *
   * disabled는 부모 페이지가 제어하는
   * 외부 작업 잠금이므로 ready와 구분한다.
   */
  const ready = !operationBusy && !requiresReload && data !== null

  /*
   * 부모 페이지의 일괄 번역 상태까지 포함한
   * 개별 UI 제어 여부
   */
  const controlsDisabled = operationBusy || disabled

  const canEdit =
    editable && !controlsDisabled && !requiresReload && data !== null

  /*
   * ==========================================================
   * 부모 페이지 상태 연동
   * ==========================================================
   */

  /*
   * 저장하지 않은 변경 여부 전달
   *
   * 전체 콘텐츠 자동 번역 실행 전
   * 미저장 직접 번역이 있는지 검사할 수 있다.
   */
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  /*
   * 조회 / 저장 / 자동 번역 진행 상태 전달
   */
  useEffect(() => {
    onBusyChange?.(operationBusy)
  }, [operationBusy, onBusyChange])

  /*
   * 번역 데이터 사용 가능 여부 전달
   */
  useEffect(() => {
    onReadyChange?.(ready)
  }, [ready, onReadyChange])

  /*
   * 자동 번역 API 설정 여부 전달
   */
  useEffect(() => {
    onConfiguredChange?.(configured)
  }, [configured, onConfiguredChange])

  /*
   * 컴포넌트 종료 시 부모 페이지 상태 정리
   *
   * 부모 페이지가 이전 Challenge의 편집 상태를
   * 계속 유지하지 않도록 한다.
   */
  useEffect(() => {
    return () => {
      callbacksRef.current.onDirtyChange?.(false)

      callbacksRef.current.onBusyChange?.(false)

      callbacksRef.current.onReadyChange?.(false)

      callbacksRef.current.onConfiguredChange?.(false)
    }
  }, [])

  /*
   * 저장하지 않은 직접 번역이 있을 경우
   * 브라우저 새로고침이나 페이지 종료 시 안내한다.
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
   * ==========================================================
   * Backend API 요청
   * ==========================================================
   */

  /*
   * 인증이 필요한 Backend 번역 API 요청
   */
  async function request(
    url: string,
    options: RequestInit = {},
  ): Promise<unknown> {
    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      throw new TranslationRequestError(401)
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

    /*
     * 컴포넌트가 종료되었거나
     * 취소된 조회 요청은 이후 처리하지 않는다.
     */
    if (options.signal?.aborted || !mounted.current) {
      throw new Error('Translation request cancelled')
    }

    /*
     * 로그인 만료 처리
     */
    if (response.status === 401) {
      sessionStorage.removeItem('accessToken')

      sessionStorage.removeItem('user')

      router.replace('/login')

      throw new TranslationRequestError(401)
    }

    const result = await response.json().catch(() => null)

    if (!response.ok) {
      console.warn('Challenge translation API error:', {
        status: response.status,
        challengeId,
      })

      throw new TranslationRequestError(response.status)
    }

    return result
  }

  /*
   * 서버에 실제 저장된 번역 데이터 조회
   */
  async function fetchTranslations(
    selectedLocale: TranslationLocale,
    signal?: AbortSignal,
    expectedRequestId?: number,
  ) {
    const result = await request(baseUrl, {
      signal,
    })

    const parsed = parseTranslationResponse(result, challengeId)

    /*
     * 이미 종료된 컴포넌트 또는
     * 이전 요청의 응답은 화면에 반영하지 않는다.
     */
    if (
      !mounted.current ||
      signal?.aborted ||
      (expectedRequestId !== undefined &&
        currentRequestId.current !== expectedRequestId)
    ) {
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
   * ==========================================================
   * 초기 조회 및 일괄 번역 이후 재조회
   * ==========================================================
   */

  /*
   * 다음 상황에서 최신 번역 정보를 조회한다.
   *
   * 1. Challenge 번역 컴포넌트 최초 진입
   * 2. 부모 페이지의 refreshKey 변경
   *
   * refreshKey가 변경되는 경우
   * 현재 선택한 번역 언어는 유지한다.
   *
   * 부모 페이지는 미저장 변경이나 개별 번역
   * 작업이 없는 상태에서만 refreshKey를 변경한다.
   */
  useEffect(() => {
    mounted.current = true

    const controller = new AbortController()

    const requestId = ++currentRequestId.current

    const selectedLocale = selectedLocaleRef.current

    async function load() {
      setLoading(true)

      setError('')

      setMessage('')

      try {
        await fetchTranslations(selectedLocale, controller.signal, requestId)
      } catch (err) {
        if (
          !controller.signal.aborted &&
          mounted.current &&
          currentRequestId.current === requestId
        ) {
          console.warn('Failed to load challenge translations', err)

          /*
           * 최신 번역 조회 실패 시
           * 이전 데이터로 편집하지 못하도록 한다.
           */
          setRequiresReload(true)

          setError(t.refreshLoadFailed)
        }
      } finally {
        if (
          mounted.current &&
          !controller.signal.aborted &&
          currentRequestId.current === requestId
        ) {
          /*
           * 조회 성공 여부와 관계없이
           * 현재 refreshKey의 처리는 종료한다.
           *
           * 실패 시 requiresReload 상태를 통해
           * 추가 편집 및 일괄 번역을 제한한다.
           */
          setLoadedRefreshKey(refreshKey)

          setLoading(false)
        }
      }
    }

    void load()

    return () => {
      mounted.current = false

      controller.abort()
    }

    /*
     * 화면 표시 언어 변경만으로
     * 번역 데이터를 다시 조회하지 않는다.
     *
     * Challenge ID 또는 refreshKey가
     * 변경되는 경우에만 재조회한다.
     */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeId, refreshKey])

  /*
   * ==========================================================
   * 번역 입력 및 언어 변경
   * ==========================================================
   */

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

    /*
     * 일괄 번역 후 재조회에서도
     * 해당 언어를 유지하도록 기록한다.
     */
    selectedLocaleRef.current = nextLocale

    setLocale(nextLocale)

    setDraft(
      createDraft(
        data?.translations.find((item) => item.locale === nextLocale),
      ),
    )

    setError('')

    setMessage('')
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
   * 직접 번역 수정 취소
   *
   * 이미 DB에 저장된 번역을 삭제하지 않는다.
   * 현재 저장하지 않은 입력 내용만 취소한다.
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
   * ==========================================================
   * 번역 작업 상태 관리
   * ==========================================================
   */

  /*
   * 중복 요청 방지 및 작업 상태 관리
   */
  async function runAction(
    actionType: Exclude<ActionType, null>,
    callback: () => Promise<void>,
  ) {
    if (requestLock.current || controlsDisabled) {
      return
    }

    requestLock.current = true

    setAction(actionType)

    /*
     * 작업 시작 즉시 부모 페이지의
     * 전체 콘텐츠 자동 번역 버튼 등을 제한한다.
     */
    callbacksRef.current.onBusyChange?.(true)

    callbacksRef.current.onReadyChange?.(false)

    setError('')

    setMessage('')

    try {
      await callback()
    } catch (err) {
      console.warn('Challenge translation action failed', err)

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
   * ==========================================================
   * 기관 직접 번역 저장
   * ==========================================================
   */

  /*
   * 직접 수정한 항목만 서버에 저장
   *
   * 변경되지 않은 AUTO 항목은 전송하지 않는다.
   *
   * 빈 문자열은 null로 전송하여
   * 기존 번역을 제거한다.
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
   * 직접 번역 저장 요청의 실패 처리
   *
   * 명확한 4xx 응답을 받은 경우에는
   * 입력한 내용을 유지한 채 오류를 안내한다.
   *
   * 네트워크 오류 또는 서버 오류 등으로
   * 실제 저장 여부를 확인하기 어려운 경우
   * 재조회하기 전까지 추가 저장을 제한한다.
   */
  function handleManualSaveError(err: unknown) {
    console.warn('Manual challenge translation save failed', err)

    if (!mounted.current) {
      return
    }

    if (
      err instanceof TranslationRequestError &&
      err.status >= 400 &&
      err.status < 500 &&
      err.status !== 408
    ) {
      setError(t.failure)

      return
    }

    setRequiresReload(true)

    setError(t.saveUncertain)
  }

  /*
   * 저장 작업 이후 최신 서버 데이터 조회
   *
   * 저장은 성공했지만 조회에 실패한 경우
   * 저장 실패와 구분하여 표시한다.
   */
  async function refreshAfterSave() {
    try {
      await fetchTranslations(locale)

      return mounted.current
    } catch (err) {
      console.warn('Translation saved but refresh failed', err)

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
   * Google 자동 번역 API는 호출하지 않는다.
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
      let saved = false

      try {
        saved = await saveChangedFields()
      } catch (err) {
        handleManualSaveError(err)

        return
      }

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
   * ==========================================================
   * 자동 번역 및 저장
   * ==========================================================
   */

  /*
   * 자동 번역 결과 메시지 표시
   *
   * 1. 번역 성공
   * 2. 새롭게 번역할 항목 없음
   * 3. 일부 항목 실패
   * 4. 전체 번역 실패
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
     * 모든 요청 항목이 실패한 경우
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
   * 현재 선택한 언어만 대상으로 처리한다.
   *
   * 직접 수정한 항목이 있다면
   * 먼저 MANUAL로 저장한다.
   *
   * 이후 Backend에서 미번역 항목 또는
   * 갱신이 필요한 AUTO 항목만 번역한다.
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
       * 직접 입력한 번역 먼저 보존
       */
      if (dirty) {
        try {
          manualSaved = await saveChangedFields()
        } catch (err) {
          handleManualSaveError(err)

          return
        }

        if (manualSaved) {
          const refreshed = await refreshAfterSave()

          if (!refreshed) {
            return
          }
        }
      }

      /*
       * 선택 언어 자동 번역 및 DB 저장
       */
      let result: AutoTranslationResult

      try {
        result = parseAutoResult(
          await request(`${baseUrl}/${encodeURIComponent(locale)}/auto`, {
            method: 'POST',
          }),

          challengeId,

          locale,
        )
      } catch (err) {
        console.warn('Automatic translation request failed', err)

        /*
         * 일부 번역이 이미 저장되었을 수 있으므로
         * 최신 상태를 재조회하도록 제한한다.
         */
        if (mounted.current) {
          setRequiresReload(true)

          setError(manualSaved ? t.savedAutoFailed : t.autoFailed)
        }

        return
      }

      /*
       * 실제 DB에 저장된 번역 재조회
       */
      const refreshed = await refreshAfterSave()

      if (!refreshed) {
        return
      }

      showAutoResult(result, false)

      /*
       * 직접 번역도 함께 저장되었음을 표시
       */
      if (manualSaved && mounted.current) {
        setMessage((previous) =>
          previous ? `${t.saved} ${previous}` : t.saved,
        )
      }
    })
  }

  /*
   * Challenge 기본정보의 전체 언어 자동 번역
   *
   * 영어 / 일본어 / 중국어를 처리한다.
   *
   * 이 기능은 현재 Challenge의 기본정보만
   * 번역하며 소속 Mission은 변경하지 않는다.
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
          result.challengeId !== challengeId ||
          !Array.isArray(result.results) ||
          result.results.length !== LANGUAGES.length
        ) {
          throw new Error('Invalid automatic translation result')
        }

        const results: unknown[] = result.results

        /*
         * 지원하는 언어별 결과가
         * 각각 정확히 하나씩 존재하는지 확인한다.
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

            challengeId,

            language.value,
          )

          translatedCount += parsed.translatedCount

          failedCount += parsed.failedCount
        }
      } catch (err) {
        console.warn('All language translation request failed', err)

        /*
         * 일부 언어가 처리된 뒤
         * 오류가 발생했을 수 있으므로
         * 재조회 전까지 편집 제한
         */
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
   * ==========================================================
   * 번역 데이터 다시 불러오기
   * ==========================================================
   */

  /*
   * 저장된 최신 번역 데이터 조회
   *
   * 부모 페이지의 일괄 번역 이후
   * 자동 재조회와는 별도로 사용할 수 있다.
   */
  async function handleReload() {
    if (controlsDisabled) {
      return
    }

    if (dirty && !window.confirm(t.confirmReset)) {
      return
    }

    await runAction('reload', async () => {
      try {
        await fetchTranslations(locale)
      } catch (err) {
        console.warn('Failed to reload challenge translations', err)

        if (mounted.current) {
          setRequiresReload(true)

          setError(t.refreshLoadFailed)
        }
      }
    })
  }

  /*
   * 항목별 번역 상태
   *
   * 미저장 수정 / 직접 번역 / 자동 번역 /
   * 번역 대상 없음 / 미입력을 구분한다.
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
   * 기존 파란색 버튼 디자인 유지
   */
  const secondaryButton =
    'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400'

  const primaryButton =
    'inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300'

  const outlineBlueButton =
    'inline-flex items-center justify-center gap-2 rounded-xl border border-sky-300 bg-white px-4 py-3 text-sm font-bold text-sky-700 transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400'

  const fieldClass =
    'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-100'

  /*
   * ==========================================================
   * Challenge 기본정보 번역 화면
   * ==========================================================
   */
  return (
    <section
      className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
      aria-busy={operationBusy}
    >
      {/*
       * 상위 페이지에 챌린지 기본정보 번역
       * 제목이 있으므로 중복 제목을 표시하지 않는다.
       */}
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

      {/* 번역 데이터 로딩 */}
      {(loading || refreshPending) && (
        <div
          role="status"
          className="mt-5 flex items-center gap-3 rounded-xl bg-slate-50 p-5 text-sm font-semibold text-slate-500"
        >
          <LoadingIcon />

          {t.loading}
        </div>
      )}

      {/* 종료 또는 보관된 챌린지 */}
      {!editable && (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-700">
          {t.locked}
        </div>
      )}

      {data && (
        <>
          {/* 자동 번역 API 설정 안내 */}
          {!configured && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
              {t.notConfigured}
            </div>
          )}

          {/* 서버에 저장된 한국어 원본 */}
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

          {/* 번역 언어 선택 */}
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

          {/* 저장 여부 표시 */}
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

          {/* 언어별 번역 입력란 */}
          <div className="mt-6 space-y-5">
            {FIELDS.map((field) => {
              const status = getFieldStatus(field)

              const inputId = `translation-${challengeId}-${locale}-${field}`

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

                  {field === 'description' ? (
                    <textarea
                      id={inputId}
                      lang={locale}
                      value={draft[field]}
                      rows={5}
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

            {/* 선택한 언어 자동 번역 후 저장 */}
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

            {/* 저장하지 않은 수정 취소 */}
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

          {/* 현재 Challenge의 전체 언어 자동 번역 */}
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
