'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useLocale, useFormatter } from 'next-intl'

import { API_BASE_URL } from '../../../../lib/api'

import ChallengeTranslations from '../../../../components/challenge-translations'
import MissionTranslations from '../../../../components/mission-translations'
import BadgeTranslations from '../../../../components/badge-translations'

type ChallengeStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED' | 'ARCHIVED'

type Challenge = {
  id: number
  title: string
  description: string | null
  region: string | null
  status: ChallengeStatus
  badgeName: string | null
}

type Mission = {
  id: number
  title: string
  description: string | null
  address: string | null
  qrLocationNote: string | null
  status: 'ACTIVE' | 'INACTIVE'
  sortOrder: number
  challengeId: number
}

type BadgeVersion = {
  id: number
  version: number
  name: string
  challengeId: number
  isCurrent: boolean
}

type ChallengeDetailResponse = {
  challenge: Challenge
  missions: Mission[]
  badgeVersions: BadgeVersion[]
}

type TranslationLocale = 'en' | 'ja' | 'zh-CN'

type BulkTranslationStatus =
  | 'SUCCESS'
  | 'UP_TO_DATE'
  | 'PARTIAL'
  | 'FAILED'
  | 'ERROR'

type BulkTranslationItem = {
  contentType: 'CHALLENGE' | 'MISSION' | 'CHALLENGE_BADGE' | 'BADGE_VERSION'
  contentId: number
  locale: TranslationLocale
  status: BulkTranslationStatus
  translatedCount: number
  failedCount: number
  message: string
}

type BulkTranslationResult = {
  message: string
  challengeId: number
  challengeCount: number
  missionCount: number
  challengeBadgeCount: number
  badgeVersionCount: number
  contentCount: number
  languageCount: number
  languages: TranslationLocale[]
  totalTaskCount: number
  processedTaskCount: number
  unprocessedTaskCount: number
  translatedCount: number
  failedCount: number
  successTaskCount: number
  upToDateTaskCount: number
  partialTaskCount: number
  failedTaskCount: number
  errorTaskCount: number
  hasFailure: boolean
  stopped: boolean
  stopReason: string | null
  results: BulkTranslationItem[]
}

const TRANSLATION_LANGUAGES = ['en', 'ja', 'zh-CN'] as const

const COPY = {
  ko: {
    back: 'Challenge 상세 관리로 돌아가기',
    heading: '다국어 콘텐츠 관리',
    introduction:
      '챌린지, 미션, 현재 배지 및 지급 버전의 외국어 콘텐츠를 한곳에서 관리합니다.',
    challengeCount: '챌린지',
    missionCount: '미션',
    languageCount: '번역 언어',
    challengeHeading: '챌린지 기본정보 번역',
    missionHeading: '미션 콘텐츠 번역',
    missionIntroduction:
      '번역할 미션을 선택하면 해당 미션의 번역 관리 영역이 표시됩니다.',
    allTranslate: '전체 콘텐츠 자동 번역',
    allTranslateDescription:
      '챌린지, 모든 미션, 현재 배지와 지급 버전의 미번역 및 갱신 필요 항목을 처리합니다.',
    bulkPolicy:
      '기관이 직접 작성한 번역과 이미 최신 상태인 자동 번역은 유지됩니다.',
    bulkConfirm:
      '챌린지, 모든 미션, 현재 배지 및 모든 지급 배지 버전을 영어, 일본어, 중국어로 자동 번역하시겠습니까?',
    bulkRunning: '전체 콘텐츠 자동 번역 중...',
    bulkRunningDescription:
      '챌린지, 미션 및 배지 번역을 순서대로 처리하고 있습니다. 작업 중에는 다른 번역을 실행하지 마세요.',
    bulkSuccess: '전체 콘텐츠 자동 번역 및 저장이 완료되었습니다.',
    bulkUpToDate: '모든 콘텐츠의 번역이 최신 상태입니다.',
    bulkPartial:
      '일부 콘텐츠를 번역하지 못했습니다. 저장된 결과를 확인하고 다시 실행할 수 있습니다.',
    bulkFailed: '전체 콘텐츠 자동 번역을 완료하지 못했습니다.',
    bulkStopped: '챌린지의 상태가 변경되어 일괄 번역이 중단되었습니다.',
    bulkUncertain:
      '자동 번역 요청의 결과를 확인하지 못했습니다. 일부 번역이 이미 저장되었을 수 있습니다.',
    bulkAccessDenied: '전체 콘텐츠 자동 번역을 실행할 권한이 없습니다.',
    bulkRejected:
      '전체 콘텐츠 자동 번역 요청이 거부되었습니다. 운영 상태 및 중복 실행 여부를 확인해주세요.',
    bulkNotConfigured: '자동 번역 API가 설정되지 않았습니다.',
    bulkNotReady: '번역 데이터를 정상적으로 불러온 후 실행할 수 있습니다.',
    bulkUnsaved: '저장하지 않은 번역을 먼저 저장하거나 취소해주세요.',
    bulkIndividualBusy: '개별 번역 작업이 끝난 후 실행할 수 있습니다.',
    bulkRefresh: '저장된 최신 번역 데이터를 확인합니다.',
    bulkReloadPage: '페이지 다시 불러오기',
    bulkReloadRequired:
      '서버의 처리 결과를 확인하기 위해 페이지를 다시 불러와 주세요. 이전 요청이 아직 진행 중일 수 있습니다.',
    translatedFields: '새롭게 번역된 항목',
    failedFields: '번역 실패 항목',
    processedTasks: '처리된 작업',
    totalTasks: '전체 작업',
    upToDateTasks: '최신 상태 작업',
    errorTasks: '처리 오류 작업',
    unprocessedTasks: '미처리 작업',
    failureDetails: '실패 및 오류 상세',
    unknownMission: '미션',
    resultPartial: '일부 실패',
    resultFailed: '번역 실패',
    resultError: '처리 오류',
    selectMission: '번역할 미션을 선택해주세요.',
    noMissions: '등록된 미션이 없습니다.',
    active: '활성',
    inactive: '비활성',
    close: '닫기',
    loading: '콘텐츠 정보를 불러오는 중입니다.',
    loadFailed: '콘텐츠 정보를 불러오지 못했습니다.',
    accessDenied: '콘텐츠에 접근할 수 없습니다.',
    invalidChallenge: '올바르지 않은 챌린지입니다.',
    retry: '다시 시도',
    locked:
      '종료·보관된 챌린지의 기본정보, 미션 및 현재 배지 설정은 수정할 수 없습니다. 지급된 배지 버전의 번역은 수정할 수 있습니다.',
    missionBusy: '미션 번역 작업이 진행 중입니다.',
    challengeBusy: '챌린지 번역 작업이 진행 중입니다.',
    missionUnsaved: '현재 미션에 저장하지 않은 변경 내용이 있습니다.',
    confirmDiscardMission:
      '저장하지 않은 미션 번역 내용이 있습니다. 변경 내용을 취소하고 이동하시겠습니까?',
    confirmLeavePage:
      '저장하지 않은 번역 내용이 있습니다. 페이지를 나가시겠습니까?',
    challengeBadgeCount: '현재 배지',
    badgeVersionCount: '배지 버전',
    badgeHeading: '배지 번역 대상',
    badgeIntroduction: '현재 설정과 실제 지급 버전의 번역은 별도로 저장됩니다.',
    noBadgeVersions: '생성된 배지 버전이 없습니다.',
    currentVersion: '현재 지급 중',
    selectBadge: '번역할 배지를 선택해주세요.',
  },

  en: {
    back: 'Back to challenge management',
    heading: 'Multilingual Content',
    introduction:
      'Manage challenge, mission and badge translations in one place.',
    challengeCount: 'Challenges',
    missionCount: 'Missions',
    languageCount: 'Languages',
    challengeHeading: 'Challenge Information Translation',
    missionHeading: 'Mission Content Translation',
    missionIntroduction:
      'Select a mission to display its translation settings.',
    allTranslate: 'Translate All Content',
    allTranslateDescription:
      'Translate missing content and update outdated automatic translations for the challenge, missions, current badge and issued badge versions.',
    bulkPolicy:
      'Manual translations and up-to-date automatic translations are preserved.',
    bulkConfirm:
      'Automatically translate the challenge, all missions, the current badge and all badge versions into English, Japanese and Simplified Chinese?',
    bulkRunning: 'Translating all content...',
    bulkRunningDescription:
      'Challenge, mission and badge translations are being processed sequentially. Do not start another translation operation.',
    bulkSuccess: 'All content translations have been completed and saved.',
    bulkUpToDate: 'All content translations are up to date.',
    bulkPartial:
      'Some content could not be translated. Review the saved results and retry.',
    bulkFailed: 'The bulk translation could not be completed.',
    bulkStopped:
      'Bulk translation was stopped because the challenge status changed.',
    bulkUncertain:
      'The translation result could not be verified. Some translations may already have been saved.',
    bulkAccessDenied: 'You do not have permission to translate all content.',
    bulkRejected:
      'The bulk translation request was rejected. Check the challenge status and whether another request is running.',
    bulkNotConfigured: 'Automatic translation is not configured.',
    bulkNotReady: 'Load the translation data successfully before continuing.',
    bulkUnsaved: 'Save or discard your unsaved translations first.',
    bulkIndividualBusy:
      'Wait until the individual translation operation finishes.',
    bulkRefresh: 'Review the latest saved translations.',
    bulkReloadPage: 'Reload page',
    bulkReloadRequired:
      'Reload this page to check the server results. The previous request may still be running.',
    translatedFields: 'Newly translated fields',
    failedFields: 'Failed fields',
    processedTasks: 'Processed tasks',
    totalTasks: 'Total tasks',
    upToDateTasks: 'Up-to-date tasks',
    errorTasks: 'Tasks with errors',
    unprocessedTasks: 'Unprocessed tasks',
    failureDetails: 'Failure and error details',
    unknownMission: 'Mission',
    resultPartial: 'Partially failed',
    resultFailed: 'Translation failed',
    resultError: 'Processing error',
    selectMission: 'Select a mission to translate.',
    noMissions: 'No missions have been registered.',
    active: 'Active',
    inactive: 'Inactive',
    close: 'Close',
    loading: 'Loading content...',
    loadFailed: 'Failed to load content.',
    accessDenied: 'Access denied.',
    invalidChallenge: 'Invalid challenge.',
    retry: 'Try again',
    locked:
      'Challenge, mission and current badge settings are read-only after ending or archiving. Issued badge version translations remain editable.',
    missionBusy: 'Mission translation is in progress.',
    challengeBusy: 'Challenge translation is in progress.',
    missionUnsaved: 'The selected mission has unsaved changes.',
    confirmDiscardMission:
      'There are unsaved mission translations. Discard the changes and continue?',
    confirmLeavePage: 'There are unsaved translations. Leave this page?',
    challengeBadgeCount: 'Current badge',
    badgeVersionCount: 'Badge versions',
    badgeHeading: 'Badge translation targets',
    badgeIntroduction:
      'Current badge settings and issued badge versions have separate translations.',
    noBadgeVersions: 'No badge versions have been created.',
    currentVersion: 'Current version',
    selectBadge: 'Select a badge to edit its translations.',
  },

  ja: {
    back: 'チャレンジ管理に戻る',
    heading: '多言語コンテンツ管理',
    introduction: 'チャレンジ、ミッション、バッジの翻訳を一か所で管理します。',
    challengeCount: 'チャレンジ',
    missionCount: 'ミッション',
    languageCount: '翻訳言語',
    challengeHeading: 'チャレンジ基本情報の翻訳',
    missionHeading: 'ミッションコンテンツの翻訳',
    missionIntroduction: 'ミッションを選択すると翻訳設定が表示されます。',
    allTranslate: 'すべてのコンテンツを自動翻訳',
    allTranslateDescription:
      'チャレンジ、ミッション、現在のバッジ設定、発行済みバージョンの未翻訳項目と更新が必要な自動翻訳を処理します。',
    bulkPolicy: '手動翻訳と最新の自動翻訳は保持されます。',
    bulkConfirm:
      'チャレンジ、すべてのミッション、現在のバッジ設定と全バッジバージョンを英語、日本語、簡体字中国語に自動翻訳しますか？',
    bulkRunning: 'すべてのコンテンツを自動翻訳中...',
    bulkRunningDescription:
      'チャレンジ、ミッション、バッジを順番に翻訳しています。処理中は別の翻訳を実行しないでください。',
    bulkSuccess: 'すべてのコンテンツの自動翻訳と保存が完了しました。',
    bulkUpToDate: 'すべてのコンテンツの翻訳は最新の状態です。',
    bulkPartial:
      '一部のコンテンツを翻訳できませんでした。保存された結果を確認して再試行できます。',
    bulkFailed: '一括自動翻訳を完了できませんでした。',
    bulkStopped: 'チャレンジの状態が変更されたため、一括翻訳を中断しました。',
    bulkUncertain:
      '翻訳結果を確認できませんでした。一部の翻訳はすでに保存されている可能性があります。',
    bulkAccessDenied: 'コンテンツを一括翻訳する権限がありません。',
    bulkRejected:
      '一括翻訳リクエストが拒否されました。チャレンジの状態と重複実行の有無を確認してください。',
    bulkNotConfigured: '自動翻訳APIが設定されていません。',
    bulkNotReady: '翻訳データの読み込みが完了してから実行してください。',
    bulkUnsaved: '未保存の翻訳を保存または取り消してください。',
    bulkIndividualBusy: '個別の翻訳処理が終了してから実行してください。',
    bulkRefresh: '最新の保存済み翻訳を確認します。',
    bulkReloadPage: 'ページを再読み込み',
    bulkReloadRequired:
      'サーバーの処理結果を確認するため、ページを再読み込みしてください。前のリクエストが処理中の可能性があります。',
    translatedFields: '新しく翻訳された項目',
    failedFields: '翻訳に失敗した項目',
    processedTasks: '処理済みの作業',
    totalTasks: '全作業',
    upToDateTasks: '最新状態の作業',
    errorTasks: 'エラーが発生した作業',
    unprocessedTasks: '未処理の作業',
    failureDetails: '失敗とエラーの詳細',
    unknownMission: 'ミッション',
    resultPartial: '一部失敗',
    resultFailed: '翻訳失敗',
    resultError: '処理エラー',
    selectMission: '翻訳するミッションを選択してください。',
    noMissions: '登録されたミッションはありません。',
    active: '有効',
    inactive: '無効',
    close: '閉じる',
    loading: 'コンテンツを読み込み中です。',
    loadFailed: 'コンテンツを読み込めませんでした。',
    accessDenied: 'アクセスできません。',
    invalidChallenge: '無効なチャレンジです。',
    retry: '再試行',
    locked:
      '終了・アーカイブ済みのチャレンジ、ミッション、現在のバッジ設定は編集できません。発行済みバージョンの翻訳は編集できます。',
    missionBusy: 'ミッションの翻訳処理中です。',
    challengeBusy: 'チャレンジの翻訳処理中です。',
    missionUnsaved: '選択したミッションに未保存の変更があります。',
    confirmDiscardMission:
      '未保存のミッション翻訳があります。変更を取り消して続行しますか？',
    confirmLeavePage: '未保存の翻訳があります。このページを離れますか？',
    challengeBadgeCount: '現在のバッジ設定',
    badgeVersionCount: 'バッジバージョン',
    badgeHeading: 'バッジの翻訳対象',
    badgeIntroduction:
      '現在のバッジ設定と発行済みバージョンの翻訳は別々に保存されます。',
    noBadgeVersions: 'バッジバージョンはまだありません。',
    currentVersion: '現在の発行バージョン',
    selectBadge: '翻訳するバッジを選択してください。',
  },

  'zh-CN': {
    back: '返回挑战管理',
    heading: '多语言内容管理',
    introduction: '在同一个页面管理挑战、任务及徽章的多语言内容。',
    challengeCount: '挑战',
    missionCount: '任务',
    languageCount: '翻译语言',
    challengeHeading: '挑战基本信息翻译',
    missionHeading: '任务内容翻译',
    missionIntroduction: '选择任务后将显示相应的翻译设置。',
    allTranslate: '自动翻译全部内容',
    allTranslateDescription:
      '自动翻译挑战、任务、当前徽章设置及已创建徽章版本中尚未翻译的内容，并更新过期的自动翻译。',
    bulkPolicy: '保留人工翻译和已经是最新状态的自动翻译。',
    bulkConfirm:
      '是否将挑战、所有任务、当前徽章及所有徽章版本自动翻译为英语、日语和简体中文？',
    bulkRunning: '正在自动翻译全部内容...',
    bulkRunningDescription:
      '正在依次处理挑战、任务和徽章的翻译，请勿同时执行其他翻译操作。',
    bulkSuccess: '全部内容已完成自动翻译并保存。',
    bulkUpToDate: '所有内容的翻译均已是最新状态。',
    bulkPartial: '部分内容翻译失败，请检查已保存的结果后重试。',
    bulkFailed: '未能完成全部内容的自动翻译。',
    bulkStopped: '挑战状态已发生变化，批量翻译已停止。',
    bulkUncertain: '无法确认翻译结果，部分翻译可能已经保存。',
    bulkAccessDenied: '您没有执行全部内容自动翻译的权限。',
    bulkRejected: '批量翻译请求已被拒绝，请检查挑战状态及是否存在重复请求。',
    bulkNotConfigured: '尚未配置自动翻译API。',
    bulkNotReady: '请先成功加载翻译数据。',
    bulkUnsaved: '请先保存或取消未保存的翻译。',
    bulkIndividualBusy: '请等待单独翻译操作完成后再执行。',
    bulkRefresh: '查看最新保存的翻译。',
    bulkReloadPage: '重新加载页面',
    bulkReloadRequired:
      '请重新加载页面以确认服务器处理结果，之前的请求可能仍在运行。',
    translatedFields: '新翻译的项目',
    failedFields: '翻译失败的项目',
    processedTasks: '已处理任务',
    totalTasks: '全部任务',
    upToDateTasks: '最新状态任务',
    errorTasks: '处理错误任务',
    unprocessedTasks: '未处理任务',
    failureDetails: '失败及错误详情',
    unknownMission: '任务',
    resultPartial: '部分失败',
    resultFailed: '翻译失败',
    resultError: '处理错误',
    selectMission: '请选择需要翻译的任务。',
    noMissions: '暂无已注册的任务。',
    active: '启用',
    inactive: '停用',
    close: '关闭',
    loading: '正在加载内容。',
    loadFailed: '无法加载内容。',
    accessDenied: '无法访问此内容。',
    invalidChallenge: '无效的挑战。',
    retry: '重试',
    locked:
      '已结束或归档的挑战基本信息、任务及当前徽章设置不可编辑，已发放徽章版本的翻译仍可编辑。',
    missionBusy: '正在处理任务翻译。',
    challengeBusy: '正在处理挑战翻译。',
    missionUnsaved: '当前任务存在未保存的修改。',
    confirmDiscardMission: '当前任务存在未保存的翻译。是否放弃修改并继续？',
    confirmLeavePage: '存在未保存的翻译。是否离开此页面？',
    challengeBadgeCount: '当前徽章设置',
    badgeVersionCount: '徽章版本',
    badgeHeading: '徽章翻译对象',
    badgeIntroduction: '当前徽章设置和已发放版本的翻译分别保存。',
    noBadgeVersions: '尚未创建徽章版本。',
    currentVersion: '当前发放版本',
    selectBadge: '请选择需要翻译的徽章。',
  },
} as const

type ErrorKey = 'loadFailed' | 'accessDenied' | 'invalidChallenge'

type BulkErrorKey = 'bulkUncertain' | 'bulkAccessDenied' | 'bulkRejected'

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
 * 미션 카드 펼치기 / 접기 아이콘
 */
function ChevronIcon({ expanded = false }: { expanded?: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

/*
 * 닫기 아이콘
 */
function CloseIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="m6 6 12 12" />
      <path d="M18 6 6 18" />
    </svg>
  )
}

/*
 * 로딩 아이콘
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
 * 완료 아이콘
 */
function CheckIcon({ className = 'h-5 w-5' }: { className?: string }) {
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
 * 경고 아이콘
 */
function WarningIcon({ className = 'h-5 w-5' }: { className?: string }) {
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
      <path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  )
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function isTranslationLocale(value: unknown): value is TranslationLocale {
  return value === 'en' || value === 'ja' || value === 'zh-CN'
}

function isChallengeStatus(value: unknown): value is ChallengeStatus {
  return (
    value === 'DRAFT' ||
    value === 'ACTIVE' ||
    value === 'PAUSED' ||
    value === 'ENDED' ||
    value === 'ARCHIVED'
  )
}

function isBulkTranslationStatus(
  value: unknown,
): value is BulkTranslationStatus {
  return (
    value === 'SUCCESS' ||
    value === 'UP_TO_DATE' ||
    value === 'PARTIAL' ||
    value === 'FAILED' ||
    value === 'ERROR'
  )
}

/*
 * 기관 Challenge 상세 조회 응답 검증
 */
function parseChallengeDetail(
  value: unknown,
  expectedChallengeId: number,
): ChallengeDetailResponse {
  if (
    !isObject(value) ||
    !isObject(value.challenge) ||
    !Array.isArray(value.missions) ||
    !Array.isArray(value.badgeVersions)
  ) {
    throw new Error('Invalid challenge response')
  }

  const challenge = value.challenge

  if (
    challenge.id !== expectedChallengeId ||
    typeof challenge.title !== 'string' ||
    !isNullableString(challenge.description) ||
    !isNullableString(challenge.region) ||
    !isChallengeStatus(challenge.status) ||
    !isNullableString(challenge.badgeName)
  ) {
    throw new Error('Invalid challenge information')
  }

  const missionRecords: unknown[] = value.missions

  const missions: Mission[] = missionRecords.map((mission) => {
    if (
      !isObject(mission) ||
      !isPositiveInteger(mission.id) ||
      typeof mission.title !== 'string' ||
      !isNullableString(mission.description) ||
      !isNullableString(mission.address) ||
      !isNullableString(mission.qrLocationNote) ||
      (mission.status !== 'ACTIVE' && mission.status !== 'INACTIVE') ||
      typeof mission.sortOrder !== 'number' ||
      mission.challengeId !== expectedChallengeId
    ) {
      throw new Error('Invalid mission information')
    }

    return {
      id: mission.id,
      title: mission.title,
      description: mission.description,
      address: mission.address,
      qrLocationNote: mission.qrLocationNote,
      status: mission.status,
      sortOrder: mission.sortOrder,
      challengeId: expectedChallengeId,
    }
  })

  const badgeVersions: BadgeVersion[] = value.badgeVersions.map(
    (version: unknown) => {
      if (
        !isObject(version) ||
        !isPositiveInteger(version.id) ||
        !isPositiveInteger(version.version) ||
        typeof version.name !== 'string' ||
        version.challengeId !== expectedChallengeId ||
        typeof version.isCurrent !== 'boolean'
      ) {
        throw new Error('Invalid badge version information')
      }
      return {
        id: version.id,
        version: version.version,
        name: version.name,
        challengeId: expectedChallengeId,
        isCurrent: version.isCurrent,
      }
    },
  )
  if (
    new Set(badgeVersions.map((version) => version.id)).size !==
      badgeVersions.length ||
    new Set(badgeVersions.map((version) => version.version)).size !==
      badgeVersions.length ||
    badgeVersions.filter((version) => version.isCurrent).length > 1
  ) {
    throw new Error('Duplicate badge version information')
  }
  badgeVersions.sort((a, b) => b.version - a.version || b.id - a.id)

  const missionIds = new Set(missions.map((mission) => mission.id))

  if (missionIds.size !== missions.length) {
    throw new Error('Duplicate mission information')
  }

  /*
   * 기존 Mission 정렬 순서 유지
   */
  missions.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)

  return {
    challenge: {
      id: expectedChallengeId,
      title: challenge.title,
      description: challenge.description,
      region: challenge.region,
      status: challenge.status,
      badgeName: challenge.badgeName,
    },

    missions,
    badgeVersions,
  }
}

/*
 * 일괄 번역 API의 개별 작업 결과 검증
 */
function parseBulkTranslationItem(value: unknown): BulkTranslationItem {
  if (
    !isObject(value) ||
    (value.contentType !== 'CHALLENGE' &&
      value.contentType !== 'MISSION' &&
      value.contentType !== 'CHALLENGE_BADGE' &&
      value.contentType !== 'BADGE_VERSION') ||
    !isPositiveInteger(value.contentId) ||
    !isTranslationLocale(value.locale) ||
    !isBulkTranslationStatus(value.status) ||
    !isNonNegativeInteger(value.translatedCount) ||
    !isNonNegativeInteger(value.failedCount) ||
    typeof value.message !== 'string'
  ) {
    throw new Error('Invalid bulk translation item')
  }

  const { translatedCount, failedCount, status } = value

  /*
   * 결과 상태와 처리 개수가
   * 서로 일치하는지 확인한다.
   */
  if (
    (status === 'SUCCESS' && (translatedCount === 0 || failedCount !== 0)) ||
    (status === 'UP_TO_DATE' && (translatedCount !== 0 || failedCount !== 0)) ||
    (status === 'PARTIAL' && (translatedCount === 0 || failedCount === 0)) ||
    (status === 'FAILED' && (translatedCount !== 0 || failedCount === 0)) ||
    (status === 'ERROR' && (translatedCount !== 0 || failedCount !== 0))
  ) {
    throw new Error('Inconsistent bulk translation item')
  }

  return {
    contentType: value.contentType,
    contentId: value.contentId,
    locale: value.locale,
    status,
    translatedCount,
    failedCount,
    message: value.message,
  }
}

/*
 * 전체 콘텐츠 일괄 번역 API 응답 검증
 */
function parseBulkTranslationResult(
  value: unknown,
  expectedChallengeId: number,
): BulkTranslationResult {
  if (
    !isObject(value) ||
    value.challengeId !== expectedChallengeId ||
    typeof value.message !== 'string' ||
    value.challengeCount !== 1 ||
    !isNonNegativeInteger(value.missionCount) ||
    value.challengeBadgeCount !== 1 ||
    !isNonNegativeInteger(value.badgeVersionCount) ||
    !isPositiveInteger(value.contentCount) ||
    value.languageCount !== 3 ||
    !Array.isArray(value.languages) ||
    !isNonNegativeInteger(value.totalTaskCount) ||
    !isNonNegativeInteger(value.processedTaskCount) ||
    !isNonNegativeInteger(value.unprocessedTaskCount) ||
    !isNonNegativeInteger(value.translatedCount) ||
    !isNonNegativeInteger(value.failedCount) ||
    !isNonNegativeInteger(value.successTaskCount) ||
    !isNonNegativeInteger(value.upToDateTaskCount) ||
    !isNonNegativeInteger(value.partialTaskCount) ||
    !isNonNegativeInteger(value.failedTaskCount) ||
    !isNonNegativeInteger(value.errorTaskCount) ||
    typeof value.hasFailure !== 'boolean' ||
    typeof value.stopped !== 'boolean' ||
    !isNullableString(value.stopReason) ||
    !Array.isArray(value.results)
  ) {
    throw new Error('Invalid bulk translation response')
  }

  const languages: unknown[] = value.languages

  if (
    languages.length !== TRANSLATION_LANGUAGES.length ||
    !TRANSLATION_LANGUAGES.every((language) => languages.includes(language))
  ) {
    throw new Error('Invalid bulk translation languages')
  }

  const results: BulkTranslationItem[] = value.results.map((item: unknown) =>
    parseBulkTranslationItem(item),
  )

  /*
   * 응답 개수 및 전체 작업 수 검증
   */
  if (
    value.contentCount !==
      value.challengeCount +
        value.missionCount +
        value.challengeBadgeCount +
        value.badgeVersionCount ||
    value.totalTaskCount !== value.contentCount * 3 ||
    value.processedTaskCount !== results.length ||
    value.processedTaskCount + value.unprocessedTaskCount !==
      value.totalTaskCount
  ) {
    throw new Error('Inconsistent bulk translation counts')
  }

  /*
   * 중복된 콘텐츠-언어 작업 검사
   */
  const taskKeys = new Set<string>()

  let translatedCount = 0

  let failedCount = 0

  let successTaskCount = 0

  let upToDateTaskCount = 0

  let partialTaskCount = 0

  let failedTaskCount = 0

  let errorTaskCount = 0

  const processedMissionIds = new Set<number>()
  const processedBadgeVersionIds = new Set<number>()

  for (const result of results) {
    const taskKey = `${result.contentType}-${result.contentId}-${result.locale}`

    if (taskKeys.has(taskKey)) {
      throw new Error('Duplicate bulk translation task')
    }

    taskKeys.add(taskKey)

    if (
      (result.contentType === 'CHALLENGE' ||
        result.contentType === 'CHALLENGE_BADGE') &&
      result.contentId !== expectedChallengeId
    ) {
      throw new Error('Unexpected challenge translation task')
    }

    if (result.contentType === 'MISSION') {
      processedMissionIds.add(result.contentId)
    }

    if (result.contentType === 'BADGE_VERSION') {
      processedBadgeVersionIds.add(result.contentId)
    }

    translatedCount += result.translatedCount

    failedCount += result.failedCount

    switch (result.status) {
      case 'SUCCESS':
        successTaskCount += 1
        break

      case 'UP_TO_DATE':
        upToDateTaskCount += 1
        break

      case 'PARTIAL':
        partialTaskCount += 1
        break

      case 'FAILED':
        failedTaskCount += 1
        break

      case 'ERROR':
        errorTaskCount += 1
        break
    }
  }

  /*
   * 서버가 반환한 요약 수치가
   * 실제 개별 결과와 일치하는지 확인한다.
   */
  if (
    translatedCount !== value.translatedCount ||
    failedCount !== value.failedCount ||
    successTaskCount !== value.successTaskCount ||
    upToDateTaskCount !== value.upToDateTaskCount ||
    partialTaskCount !== value.partialTaskCount ||
    failedTaskCount !== value.failedTaskCount ||
    errorTaskCount !== value.errorTaskCount ||
    processedMissionIds.size > value.missionCount ||
    processedBadgeVersionIds.size > value.badgeVersionCount
  ) {
    throw new Error('Invalid bulk translation summary')
  }

  const expectedHasFailure =
    failedCount > 0 ||
    errorTaskCount > 0 ||
    failedTaskCount > 0 ||
    value.unprocessedTaskCount > 0 ||
    value.stopped

  if (value.hasFailure !== expectedHasFailure) {
    throw new Error('Invalid bulk translation failure state')
  }

  return {
    message: value.message,

    challengeId: expectedChallengeId,

    challengeCount: 1,

    missionCount: value.missionCount,
    challengeBadgeCount: 1,
    badgeVersionCount: value.badgeVersionCount,

    contentCount: value.contentCount,

    languageCount: 3,

    languages: [...TRANSLATION_LANGUAGES],

    totalTaskCount: value.totalTaskCount,

    processedTaskCount: value.processedTaskCount,

    unprocessedTaskCount: value.unprocessedTaskCount,

    translatedCount,

    failedCount,

    successTaskCount,

    upToDateTaskCount,

    partialTaskCount,

    failedTaskCount,

    errorTaskCount,

    hasFailure: value.hasFailure,

    stopped: value.stopped,

    stopReason: value.stopReason,

    results,
  }
}

/*
 * 페이지 조회 오류
 */
class PageError extends Error {
  constructor(public readonly key: ErrorKey) {
    super(key)

    this.name = 'PageError'
  }
}

/*
 * 일괄 번역 API 요청 오류
 */
class BulkRequestError extends Error {
  constructor(public readonly status: number) {
    super(`Bulk translation request failed: ${status}`)

    this.name = 'BulkRequestError'
  }
}

/*
 * 번역 언어 표시명
 */
function getLanguageLabel(locale: TranslationLocale) {
  switch (locale) {
    case 'en':
      return 'English'

    case 'ja':
      return '日本語'

    case 'zh-CN':
      return '简体中文'
  }
}

/*
 * Challenge ID 변경 시
 * 이전 편집 상태와 요청 상태를 분리한다.
 */
export default function InstitutionChallengeTranslationsPage() {
  const params = useParams()

  const rawChallengeId = Array.isArray(params.id) ? params.id[0] : params.id

  const challengeId = Number(rawChallengeId)

  return (
    <InstitutionChallengeTranslationsContent
      key={String(rawChallengeId)}
      challengeId={challengeId}
    />
  )
}

/*
 * 기관 다국어 콘텐츠 관리 페이지
 */
function InstitutionChallengeTranslationsContent({
  challengeId,
}: {
  challengeId: number
}) {
  const router = useRouter()

  const locale = useLocale()

  const format = useFormatter()

  const t = COPY[locale as keyof typeof COPY] ?? COPY.ko

  const validChallengeId = Number.isSafeInteger(challengeId) && challengeId > 0

  /*
   * Challenge 및 Mission 조회 상태
   */
  const [challenge, setChallenge] = useState<Challenge | null>(null)

  const [missions, setMissions] = useState<Mission[]>([])
  const [badgeVersions, setBadgeVersions] = useState<BadgeVersion[]>([])

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState<ErrorKey | null>(null)

  const [reloadKey, setReloadKey] = useState(0)

  /*
   * 현재 선택된 Mission
   */
  const [selectedMissionId, setSelectedMissionId] = useState<number | null>(
    null,
  )

  /*
   * Challenge 번역 컴포넌트 상태
   */
  const [challengeDirty, setChallengeDirty] = useState(false)

  const [challengeBusy, setChallengeBusy] = useState(true)

  const [challengeReady, setChallengeReady] = useState(false)

  const [autoTranslationConfigured, setAutoTranslationConfigured] =
    useState(false)

  /*
   * Mission 번역 컴포넌트 상태
   */
  const [missionDirty, setMissionDirty] = useState(false)

  const [missionBusy, setMissionBusy] = useState(false)

  // 'current'는 기관 설정, 숫자는 BadgeVersion의 기본키.
  const [selectedBadge, setSelectedBadge] = useState<'current' | number | null>(
    null,
  )
  const [badgeDirty, setBadgeDirty] = useState(false)
  const [badgeBusy, setBadgeBusy] = useState(false)
  const [badgeReady, setBadgeReady] = useState(false)
  const [badgeRequiresReload, setBadgeRequiresReload] = useState(false)

  /*
   * 전체 콘텐츠 자동 번역 상태
   */
  const [bulkBusy, setBulkBusy] = useState(false)

  const [bulkResult, setBulkResult] = useState<BulkTranslationResult | null>(
    null,
  )

  const [bulkError, setBulkError] = useState<BulkErrorKey | null>(null)

  /*
   * 네트워크 오류 등으로
   * 일괄 번역 처리 여부를 확인하지 못한 경우
   */
  const [bulkRequiresReload, setBulkRequiresReload] = useState(false)

  /*
   * 일괄 번역 이후 개별 번역 데이터 재조회
   */
  const [translationRefreshKey, setTranslationRefreshKey] = useState(0)

  /*
   * 동일 페이지의 중복 일괄 번역 요청 방지
   */
  const bulkRequestLock = useRef(false)

  /*
   * 컴포넌트가 종료된 이후
   * 오래된 요청 결과가 반영되지 않도록 관리
   */
  const mounted = useRef(false)

  const bulkAbortController = useRef<AbortController | null>(null)

  useEffect(() => {
    mounted.current = true

    return () => {
      mounted.current = false

      bulkAbortController.current?.abort()
    }
  }, [])

  /*
   * 기관 소유 Challenge 및 Mission 조회
   *
   * 번역 관리 화면에서는 한국어 원본이 필요하므로
   * 기존 기관 관리 API를 사용한다.
   */
  useEffect(() => {
    const controller = new AbortController()

    async function loadChallenge() {
      setLoading(true)

      setError(null)

      setChallenge(null)

      setMissions([])
      setBadgeVersions([])
      setSelectedBadge(null)
      setBadgeDirty(false)
      setBadgeBusy(false)
      setBadgeReady(false)
      setBadgeRequiresReload(false)

      setSelectedMissionId(null)

      setMissionDirty(false)

      setMissionBusy(false)

      setChallengeDirty(false)

      setChallengeBusy(true)

      setChallengeReady(false)

      setAutoTranslationConfigured(false)

      setBulkResult(null)

      setBulkError(null)

      setBulkRequiresReload(false)

      if (!validChallengeId) {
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

            cache: 'no-store',

            signal: controller.signal,
          },
        )

        if (controller.signal.aborted) {
          return
        }

        /*
         * 로그인 만료
         */
        if (response.status === 401) {
          sessionStorage.removeItem('accessToken')

          sessionStorage.removeItem('user')

          router.replace('/login')

          return
        }

        /*
         * 기관 소유권 확인
         */
        if (response.status === 403 || response.status === 404) {
          throw new PageError('accessDenied')
        }

        if (!response.ok) {
          throw new PageError('loadFailed')
        }

        const result: unknown = await response.json()

        const data = parseChallengeDetail(result, challengeId)

        if (controller.signal.aborted) {
          return
        }

        setChallenge(data.challenge)

        setMissions(data.missions)
        setBadgeVersions(data.badgeVersions)
      } catch (err) {
        if (controller.signal.aborted) {
          return
        }

        console.warn('Failed to load multilingual content', err)

        setError(err instanceof PageError ? err.key : 'loadFailed')
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadChallenge()

    return () => {
      controller.abort()
    }
  }, [challengeId, validChallengeId, router, reloadKey])

  /*
   * 현재 선택된 Mission 정보
   */
  const selectedMission =
    missions.find((mission) => mission.id === selectedMissionId) ?? null

  const selectedMissionIndex = missions.findIndex(
    (mission) => mission.id === selectedMissionId,
  )

  /*
   * Challenge의 기존 번역 수정 정책
   *
   * DRAFT / ACTIVE / PAUSED:
   * 번역 수정 가능
   *
   * ENDED / ARCHIVED:
   * 번역 조회만 가능
   */
  const editable =
    challenge?.status === 'DRAFT' ||
    challenge?.status === 'ACTIVE' ||
    challenge?.status === 'PAUSED'

  /*
   * 개별 번역 상태 집계
   */
  const individualBusy = challengeBusy || missionBusy || badgeBusy

  const hasUnsavedChanges = challengeDirty || missionDirty || badgeDirty

  /*
   * 전체 콘텐츠 자동 번역 실행 가능 조건
   */
  const canBulkTranslate =
    editable &&
    challengeReady &&
    autoTranslationConfigured &&
    !individualBusy &&
    !hasUnsavedChanges &&
    !bulkBusy &&
    !bulkRequiresReload &&
    !badgeRequiresReload &&
    (selectedBadge === null || badgeReady)

  /*
   * 페이지 내 이동 제한
   */
  const navigationDisabled = individualBusy || bulkBusy

  /*
   * 일괄 번역 중 브라우저 새로고침 또는
   * 페이지 종료 시 경고를 표시한다.
   *
   * 브라우저 요청 취소가
   * 서버 작업 취소를 의미하지는 않는다.
   */
  useEffect(() => {
    if (!bulkBusy && !individualBusy && !hasUnsavedChanges) {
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
  }, [bulkBusy, individualBusy, hasUnsavedChanges])

  /*
   * 현재 Mission 편집 영역에서
   * 다른 Mission으로 이동할 수 있는지 검사
   */
  function canLeaveSelectedMission() {
    if (
      bulkBusy ||
      challengeBusy ||
      missionBusy ||
      badgeBusy ||
      badgeRequiresReload ||
      bulkRequiresReload
    ) {
      return false
    }

    if (missionDirty && !window.confirm(t.confirmDiscardMission)) {
      return false
    }

    return true
  }

  /*
   * Mission 카드 선택
   */
  function handleSelectMission(missionId: number) {
    if (!canLeaveSelectedMission()) {
      return
    }

    const nextMissionId = selectedMissionId === missionId ? null : missionId

    setMissionDirty(false)

    setMissionBusy(nextMissionId !== null)

    setSelectedMissionId(nextMissionId)
  }

  /*
   * 선택한 Mission 번역 영역 닫기
   */
  function handleCloseMission() {
    if (!canLeaveSelectedMission()) {
      return
    }

    setMissionDirty(false)

    setMissionBusy(false)

    setSelectedMissionId(null)
  }

  /*
   * Challenge 상세 관리 페이지 주소
   */
  function handleSelectBadge(target: 'current' | number) {
    if (individualBusy || bulkBusy || bulkRequiresReload || badgeRequiresReload)
      return
    if (badgeDirty && !window.confirm(t.confirmLeavePage)) return
    const next = selectedBadge === target ? null : target
    setBadgeDirty(false)
    setBadgeReady(false)
    setBadgeBusy(next !== null)
    setSelectedBadge(next)
  }

  const detailHref = validChallengeId
    ? `/institution/challenges/${challengeId}`
    : '/institution/challenges'

  /*
   * Challenge 상세 관리로 돌아가기
   */
  function handleBackToDetail() {
    if (navigationDisabled || bulkRequestLock.current) {
      return
    }

    if (hasUnsavedChanges && !window.confirm(t.confirmLeavePage)) {
      return
    }

    router.push(detailHref)
  }

  /*
   * 일괄 번역 결과가 불확실한 경우
   * 페이지를 다시 불러온다.
   */
  function handleReloadPage() {
    if (bulkBusy || individualBusy) {
      return
    }

    if (hasUnsavedChanges && !window.confirm(t.confirmLeavePage)) {
      return
    }

    window.location.reload()
  }

  /*
   * 일괄 번역 이후 개별 번역 데이터를 갱신한다.
   *
   * ChallengeTranslations:
   * refreshKey 변경으로 최신 번역 조회
   *
   * MissionTranslations:
   * key 변경으로 컴포넌트 재생성 및 최신 번역 조회
   */
  function refreshTranslationEditors() {
    setChallengeReady(false)

    setChallengeBusy(true)

    if (selectedMissionId !== null) {
      setMissionBusy(true)
    }

    if (selectedBadge !== null) {
      setBadgeReady(false)
      setBadgeBusy(true)
    }
    setTranslationRefreshKey((previous) => previous + 1)
  }

  /*
   * ==========================================================
   * Challenge + Mission 전체 콘텐츠 자동 번역
   * ==========================================================
   */
  async function handleBulkTranslate() {
    /*
     * UI 비활성화 여부와 별도로
     * 함수 실행 시에도 조건을 다시 확인한다.
     */
    if (!canBulkTranslate || bulkRequestLock.current || !challenge) {
      return
    }

    if (!window.confirm(t.bulkConfirm)) {
      return
    }

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      router.replace('/login')

      return
    }

    bulkRequestLock.current = true

    setBulkBusy(true)

    setBulkResult(null)

    setBulkError(null)

    setBulkRequiresReload(false)

    const controller = new AbortController()

    bulkAbortController.current = controller

    /*
     * 일괄 번역 요청이 끝날 때까지
     * 개별 번역 컴포넌트는 disabled 처리된다.
     */
    try {
      const response = await fetch(
        `${API_BASE_URL}/challenges/${challengeId}/translations/content/auto`,
        {
          method: 'POST',

          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',

          signal: controller.signal,
        },
      )

      if (!mounted.current || controller.signal.aborted) {
        return
      }

      /*
       * 로그인 만료
       */
      if (response.status === 401) {
        sessionStorage.removeItem('accessToken')

        sessionStorage.removeItem('user')

        router.replace('/login')

        return
      }

      /*
       * HTTP 오류 처리
       */
      if (!response.ok) {
        throw new BulkRequestError(response.status)
      }

      const body: unknown = await response.json()

      /*
       * 현재 Challenge에 대한
       * 정상적인 번역 결과인지 검증한다.
       */
      const result = parseBulkTranslationResult(body, challengeId)

      if (!mounted.current || controller.signal.aborted) {
        return
      }

      setBulkResult(result)

      /*
       * 일괄 번역 중 Challenge 운영 상태가
       * 변경되었거나, Mission 개수가 변경된 경우
       * 기존 페이지 정보로 계속 작업하지 않는다.
       */
      const missionIds = new Set(missions.map((mission) => mission.id))
      const badgeVersionIds = new Set(
        badgeVersions.map((version) => version.id),
      )
      const changedTargets = result.results.some(
        (item) =>
          (item.contentType === 'MISSION' && !missionIds.has(item.contentId)) ||
          (item.contentType === 'BADGE_VERSION' &&
            !badgeVersionIds.has(item.contentId)),
      )
      if (
        result.stopped ||
        result.missionCount !== missions.length ||
        result.badgeVersionCount !== badgeVersions.length ||
        changedTargets
      ) {
        setBulkRequiresReload(true)

        return
      }

      /*
       * 성공 또는 일부 실패 여부와 관계없이
       * 실제 저장된 번역을 다시 조회한다.
       */
      refreshTranslationEditors()
    } catch (err) {
      if (!mounted.current || controller.signal.aborted) {
        return
      }

      console.warn('Bulk content translation failed', {
        challengeId,

        status: err instanceof BulkRequestError ? err.status : undefined,
      })

      /*
       * 기관 권한 오류
       *
       * 일괄 번역 도중 권한이 변경된 경우
       * 일부 작업이 완료되었을 수도 있으므로
       * 현재 페이지에서 추가 작업을 제한한다.
       */
      if (
        err instanceof BulkRequestError &&
        (err.status === 403 || err.status === 404)
      ) {
        setBulkError('bulkAccessDenied')

        setBulkRequiresReload(true)

        return
      }

      /*
       * 운영 상태 오류 또는 중복 일괄 요청
       */
      if (
        err instanceof BulkRequestError &&
        (err.status === 400 || err.status === 409)
      ) {
        setBulkError('bulkRejected')

        setBulkRequiresReload(true)

        return
      }

      /*
       * 네트워크 오류, 서버 오류,
       * 응답 데이터 검증 실패 등은
       * 실제 DB 저장 여부를 확정할 수 없다.
       *
       * 서버에서 작업이 계속 진행될 수도 있으므로
       * 기존 번역 편집을 즉시 재활성화하지 않는다.
       */
      setBulkError('bulkUncertain')

      setBulkRequiresReload(true)
    } finally {
      bulkRequestLock.current = false

      if (bulkAbortController.current === controller) {
        bulkAbortController.current = null
      }

      if (mounted.current) {
        setBulkBusy(false)
      }
    }
  }

  /*
   * 일괄 번역 버튼이 비활성화된 이유
   */
  function getBulkDisabledReason() {
    if (bulkBusy) {
      return null
    }

    if (bulkRequiresReload || badgeRequiresReload) {
      return t.bulkReloadRequired
    }

    if (!editable) {
      return t.locked
    }

    if (individualBusy) {
      return t.bulkIndividualBusy
    }

    if (hasUnsavedChanges) {
      return t.bulkUnsaved
    }

    if (!challengeReady || (selectedBadge !== null && !badgeReady)) {
      return t.bulkNotReady
    }

    if (!autoTranslationConfigured) {
      return t.bulkNotConfigured
    }

    return null
  }

  /*
   * 전체 콘텐츠 자동 번역 결과 메시지
   */
  function getBulkResultMessage(result: BulkTranslationResult) {
    if (result.stopped) {
      return t.bulkStopped
    }

    if (result.hasFailure) {
      if (result.translatedCount > 0 || result.successTaskCount > 0) {
        return t.bulkPartial
      }

      return t.bulkFailed
    }

    if (result.translatedCount === 0) {
      return t.bulkUpToDate
    }

    return t.bulkSuccess
  }

  /*
   * 실패한 번역 대상의 표시명
   */
  function getContentTitle(item: BulkTranslationItem) {
    if (item.contentType === 'CHALLENGE') {
      return challenge?.title ?? t.challengeCount
    }

    if (item.contentType === 'CHALLENGE_BADGE') {
      return `${t.challengeBadgeCount} · ${challenge?.badgeName || challenge?.title || ''}`
    }
    if (item.contentType === 'BADGE_VERSION') {
      const version = badgeVersions.find((v) => v.id === item.contentId)
      return version
        ? `V${version.version} · ${version.name}`
        : `${t.badgeVersionCount} #${item.contentId}`
    }
    return (
      missions.find((mission) => mission.id === item.contentId)?.title ??
      `${t.unknownMission} #${item.contentId}`
    )
  }

  /*
   * 실패한 작업의 상태 표시
   */
  function getFailureLabel(status: BulkTranslationStatus) {
    switch (status) {
      case 'PARTIAL':
        return t.resultPartial

      case 'FAILED':
        return t.resultFailed

      case 'ERROR':
        return t.resultError

      default:
        return ''
    }
  }

  const bulkDisabledReason = getBulkDisabledReason()

  const failedResults =
    bulkResult?.results.filter(
      (result) =>
        result.status === 'PARTIAL' ||
        result.status === 'FAILED' ||
        result.status === 'ERROR',
    ) ?? []

  const missionSelectionDisabled =
    challengeBusy ||
    missionBusy ||
    badgeBusy ||
    badgeRequiresReload ||
    bulkBusy ||
    bulkRequiresReload

  /*
   * ==========================================================
   * 페이지 로딩
   * ==========================================================
   */
  if (loading) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <div
          role="status"
          className="flex items-center gap-3 text-sm font-semibold text-slate-500"
        >
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-sky-200 border-t-sky-600" />

          {t.loading}
        </div>
      </main>
    )
  }

  /*
   * 페이지 접근 오류
   */
  if (error || !challenge) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <div
          role="alert"
          className="w-full max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-bold text-slate-900">{t.heading}</h1>

          <p className="mt-3 text-sm leading-6 text-red-600">
            {t[error ?? 'loadFailed']}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            {validChallengeId && (
              <button
                type="button"
                onClick={() => setReloadKey((current) => current + 1)}
                className="rounded-xl bg-sky-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-sky-700"
              >
                {t.retry}
              </button>
            )}

            <Link
              href={detailHref}
              className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
            >
              ← {t.back}
            </Link>
          </div>
        </div>
      </main>
    )
  }

  /*
   * ==========================================================
   * 다국어 콘텐츠 관리 화면
   * ==========================================================
   */
  return (
    <main className="min-h-screen flex-1 bg-slate-50 px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-5xl">
        {/* Challenge 상세 관리로 돌아가기 */}
        <button
          type="button"
          onClick={handleBackToDetail}
          disabled={navigationDisabled}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-500 transition hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span aria-hidden="true">←</span>

          {t.back}
        </button>

        {/* 페이지 제목 */}
        <header className="mt-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-600">
              <GlobeIcon className="h-7 w-7" />
            </div>

            <div className="min-w-0">
              <p className="text-xs font-bold tracking-widest text-sky-600">
                CONTENT TRANSLATION
              </p>

              <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
                {t.heading}
              </h1>
            </div>
          </div>

          <p className="mt-4 text-xl font-bold wrap-break-word text-slate-800">
            {challenge.title}
          </p>

          {challenge.region && (
            <p className="mt-2 text-sm font-semibold text-slate-500">
              📍 {challenge.region}
            </p>
          )}

          <p className="mt-3 text-sm leading-6 text-slate-500">
            {t.introduction}
          </p>
        </header>

        {/* 종료 및 보관 상태 안내 */}
        {!editable && (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-semibold leading-6 text-amber-700">
              {t.locked}
            </p>
          </div>
        )}

        {/*
         * ==================================================
         * 전체 콘텐츠 일괄 자동 번역
         * ==================================================
         */}
        <section
          className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
          aria-busy={bulkBusy}
        >
          {/* 전체 번역 관리 요약 */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {/* Challenge 개수 */}
            <div className="min-w-0 rounded-2xl border border-sky-100 bg-sky-50 p-4">
              <p className="text-xs font-bold text-sky-700 sm:text-sm">
                {t.challengeCount}
              </p>

              <p className="mt-2 text-2xl font-black text-sky-900">
                {format.number(1)}
              </p>
            </div>

            {/* Mission 개수 */}
            <div className="min-w-0 rounded-2xl border border-sky-100 bg-sky-50 p-4">
              <p className="text-xs font-bold text-sky-700 sm:text-sm">
                {t.missionCount}
              </p>

              <p className="mt-2 text-2xl font-black text-sky-900">
                {format.number(missions.length)}
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border border-sky-100 bg-sky-50 p-4">
              <p className="text-xs font-bold text-sky-700 sm:text-sm">
                {t.challengeBadgeCount}
              </p>
              <p className="mt-2 text-2xl font-black text-sky-900">
                {format.number(1)}
              </p>
            </div>
            <div className="min-w-0 rounded-2xl border border-sky-100 bg-sky-50 p-4">
              <p className="text-xs font-bold text-sky-700 sm:text-sm">
                {t.badgeVersionCount}
              </p>
              <p className="mt-2 text-2xl font-black text-sky-900">
                {format.number(badgeVersions.length)}
              </p>
            </div>
            {/* 지원 언어 개수 */}
            <div className="min-w-0 rounded-2xl border border-sky-100 bg-sky-50 p-4">
              <p className="text-xs font-bold text-sky-700 sm:text-sm">
                {t.languageCount}
              </p>

              <p className="mt-2 text-2xl font-black text-sky-900">
                {format.number(3)}
              </p>
            </div>
          </div>

          {/* 전체 콘텐츠 자동 번역 버튼 */}
          <div className="mt-5 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={() => void handleBulkTranslate()}
              disabled={!canBulkTranslate}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              {bulkBusy ? <LoadingIcon /> : <GlobeIcon />}

              {bulkBusy ? t.bulkRunning : t.allTranslate}
            </button>

            <p className="mt-3 text-center text-xs leading-5 text-slate-500">
              {t.allTranslateDescription}
            </p>

            <p className="mt-1 text-center text-xs leading-5 text-sky-600">
              {t.bulkPolicy}
            </p>

            {/*
             * 버튼이 비활성화된 이유 안내
             */}
            {bulkDisabledReason && !bulkRequiresReload && (
              <p className="mt-3 text-center text-xs font-semibold leading-5 text-amber-600">
                {bulkDisabledReason}
              </p>
            )}
          </div>

          {/*
           * 일괄 번역 진행 상태
           *
           * 서버는 최종 결과만 반환하므로
           * 임의의 진행률이나 퍼센트를 표시하지 않는다.
           */}
          {bulkBusy && (
            <div
              role="status"
              className="mt-5 rounded-2xl border border-sky-200 bg-sky-50 p-5"
            >
              <div className="flex items-center gap-3 text-sky-700">
                <LoadingIcon />

                <p className="text-sm font-bold">{t.bulkRunning}</p>
              </div>

              <p className="mt-3 text-xs leading-6 text-sky-700">
                {t.bulkRunningDescription}
              </p>

              <p className="mt-2 text-xs font-semibold text-sky-600">
                {t.totalTasks}:{' '}
                {format.number(
                  (missions.length + badgeVersions.length + 2) *
                    TRANSLATION_LANGUAGES.length,
                )}
              </p>

              <div className="mt-4 h-2 overflow-hidden rounded-full bg-sky-100">
                <div className="h-full w-full animate-pulse rounded-full bg-sky-400" />
              </div>
            </div>
          )}

          {/*
           * 전체 콘텐츠 일괄 번역 결과
           */}
          {bulkResult && (
            <div
              role="status"
              className={`mt-5 rounded-2xl border p-5 ${
                bulkResult.hasFailure
                  ? 'border-amber-200 bg-amber-50'
                  : 'border-emerald-200 bg-emerald-50'
              }`}
            >
              <p className="mb-3 text-xs font-semibold text-slate-700">
                {t.challengeCount}: {format.number(bulkResult.challengeCount)} ·{' '}
                {t.missionCount}: {format.number(bulkResult.missionCount)} ·{' '}
                {t.challengeBadgeCount}:{' '}
                {format.number(bulkResult.challengeBadgeCount)} ·{' '}
                {t.badgeVersionCount}:{' '}
                {format.number(bulkResult.badgeVersionCount)}
              </p>
              {/* 최종 처리 결과 */}
              <div className="flex items-start gap-3">
                {bulkResult.hasFailure ? (
                  <WarningIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                ) : (
                  <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                )}

                <p
                  className={`text-sm font-bold leading-6 ${
                    bulkResult.hasFailure
                      ? 'text-amber-800'
                      : 'text-emerald-800'
                  }`}
                >
                  {getBulkResultMessage(bulkResult)}
                </p>
              </div>

              {/*
               * 번역 결과 요약
               */}
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-bold text-slate-500">
                    {t.translatedFields}
                  </p>

                  <p className="mt-2 text-xl font-black text-emerald-700">
                    {format.number(bulkResult.translatedCount)}
                  </p>
                </div>

                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-bold text-slate-500">
                    {t.failedFields}
                  </p>

                  <p
                    className={`mt-2 text-xl font-black ${
                      bulkResult.failedCount > 0
                        ? 'text-red-600'
                        : 'text-slate-700'
                    }`}
                  >
                    {format.number(bulkResult.failedCount)}
                  </p>
                </div>

                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-bold text-slate-500">
                    {t.processedTasks}
                  </p>

                  <p className="mt-2 text-xl font-black text-slate-800">
                    {format.number(bulkResult.processedTaskCount)}

                    <span className="text-sm font-bold text-slate-400">
                      {' / '}

                      {format.number(bulkResult.totalTaskCount)}
                    </span>
                  </p>
                </div>

                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-bold text-slate-500">
                    {t.upToDateTasks}
                  </p>

                  <p className="mt-2 text-xl font-black text-sky-700">
                    {format.number(bulkResult.upToDateTaskCount)}
                  </p>
                </div>

                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-bold text-slate-500">
                    {t.errorTasks}
                  </p>

                  <p
                    className={`mt-2 text-xl font-black ${
                      bulkResult.errorTaskCount > 0
                        ? 'text-red-600'
                        : 'text-slate-700'
                    }`}
                  >
                    {format.number(bulkResult.errorTaskCount)}
                  </p>
                </div>

                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-bold text-slate-500">
                    {t.unprocessedTasks}
                  </p>

                  <p
                    className={`mt-2 text-xl font-black ${
                      bulkResult.unprocessedTaskCount > 0
                        ? 'text-amber-600'
                        : 'text-slate-700'
                    }`}
                  >
                    {format.number(bulkResult.unprocessedTaskCount)}
                  </p>
                </div>
              </div>

              {/*
               * 실패 및 오류 상세 목록
               *
               * 백엔드의 한국어 오류 메시지를 그대로
               * 표시하지 않고 현재 UI 언어로 안내한다.
               */}
              {failedResults.length > 0 && (
                <details className="mt-5 rounded-xl border border-amber-200 bg-white">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-amber-800">
                    {t.failureDetails}
                    {' ('}

                    {format.number(failedResults.length)}

                    {')'}
                  </summary>

                  <div className="space-y-2 border-t border-amber-100 p-3">
                    {failedResults.map((item) => (
                      <div
                        key={`${item.contentType}-${item.contentId}-${item.locale}`}
                        className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="min-w-0 wrap-break-word text-sm font-bold text-slate-800">
                            {getContentTitle(item)}
                          </p>

                          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                            {getFailureLabel(item.status)}
                          </span>
                        </div>

                        <p className="mt-2 text-xs font-semibold text-slate-500">
                          {getLanguageLabel(item.locale)}
                        </p>

                        {item.status !== 'ERROR' && (
                          <p className="mt-2 text-xs leading-5 text-slate-600">
                            {t.translatedFields}:{' '}
                            {format.number(item.translatedCount)}
                            {' · '}
                            {t.failedFields}: {format.number(item.failedCount)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              )}

              {!bulkRequiresReload && (
                <p className="mt-4 text-xs leading-5 text-slate-500">
                  {t.bulkRefresh}
                </p>
              )}
            </div>
          )}

          {/*
           * 일괄 번역 요청 오류
           */}
          {bulkError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4"
            >
              <WarningIcon className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />

              <p className="text-sm font-semibold leading-6 text-red-700">
                {t[bulkError]}
              </p>
            </div>
          )}

          {/*
           * 일괄 번역 결과가 불확실하거나
           * 기존 페이지 정보가 변경된 경우
           */}
          {bulkRequiresReload && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-semibold leading-6 text-amber-700">
                {t.bulkReloadRequired}
              </p>

              <button
                type="button"
                onClick={handleReloadPage}
                disabled={bulkBusy || individualBusy}
                className="mt-3 rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-bold text-amber-700 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t.bulkReloadPage}
              </button>
            </div>
          )}
        </section>

        {/*
         * ==================================================
         * Challenge 기본정보 번역
         * ==================================================
         *
         * Mission 선택 여부와 관계없이
         * 항상 페이지 상단에 유지한다.
         */}
        <section className="mt-10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                <path d="M14 2v6h6" />
                <path d="M8 13h8" />
                <path d="M8 17h8" />
              </svg>
            </div>

            <h2 className="text-xl font-bold text-slate-900">
              {t.challengeHeading}
            </h2>
          </div>

          {/*
           * Challenge 번역 컴포넌트
           *
           * 부모 페이지에 작업 상태를 전달하고
           * 일괄 번역이 끝나면 최신 DB 데이터를 조회한다.
           */}
          <ChallengeTranslations
            key={challenge.id}
            challengeId={challenge.id}
            editable={editable}
            disabled={
              missionBusy ||
              badgeBusy ||
              badgeRequiresReload ||
              bulkBusy ||
              bulkRequiresReload
            }
            onDirtyChange={setChallengeDirty}
            onBusyChange={setChallengeBusy}
            onReadyChange={setChallengeReady}
            onConfiguredChange={setAutoTranslationConfigured}
            refreshKey={translationRefreshKey}
          />
        </section>

        {/*
         * ==================================================
         * Mission 콘텐츠 번역
         * ==================================================
         */}
        <section className="mt-10 border-t border-slate-200 pt-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </div>

                <h2 className="text-xl font-bold text-slate-900">
                  {t.missionHeading}
                </h2>
              </div>

              <p className="mt-3 text-sm leading-6 text-slate-500">
                {t.missionIntroduction}
              </p>
            </div>

            <span className="rounded-full bg-sky-100 px-3 py-1.5 text-xs font-bold text-sky-700">
              {t.missionCount}: {format.number(missions.length)}
            </span>
          </div>

          {/* Mission이 없는 경우 */}
          {missions.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-slate-500">
                {t.noMissions}
              </p>
            </div>
          ) : (
            <>
              {/* Mission 번역 작업 상태 */}
              {missionBusy && !bulkBusy && (
                <div
                  role="status"
                  className="mt-5 flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-700"
                >
                  <LoadingIcon />

                  {t.missionBusy}
                </div>
              )}

              {/*
               * Challenge 번역 중에는
               * Mission 변경 및 번역 작업을 제한한다.
               */}
              {challengeBusy && !missionBusy && !bulkBusy && (
                <div
                  role="status"
                  className="mt-5 flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-700"
                >
                  <LoadingIcon />

                  {t.challengeBusy}
                </div>
              )}

              {/* 저장하지 않은 Mission 번역 안내 */}
              {missionDirty && !missionBusy && (
                <div
                  role="status"
                  className="mt-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-700"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
                  />

                  {t.missionUnsaved}
                </div>
              )}

              {/*
               * Mission 선택 카드
               *
               * 모바일 2열
               * 태블릿 3열
               * PC 4열
               */}
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {missions.map((mission, index) => {
                  const selected = mission.id === selectedMissionId

                  const missionHasUnsavedChanges = selected && missionDirty

                  return (
                    <button
                      key={mission.id}
                      type="button"
                      aria-pressed={selected}
                      aria-expanded={selected}
                      aria-controls={
                        selected ? 'mission-translation-panel' : undefined
                      }
                      title={mission.title}
                      onClick={() => handleSelectMission(mission.id)}
                      disabled={missionSelectionDisabled}
                      className={`flex min-h-32 min-w-0 flex-col rounded-2xl border p-4 text-left transition ${
                        selected
                          ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-100'
                          : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40'
                      } disabled:cursor-not-allowed ${
                        missionSelectionDisabled && !selected
                          ? 'opacity-60'
                          : ''
                      }`}
                    >
                      {/* Mission 번호 및 상태 */}
                      <div className="flex w-full flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-black tracking-wider text-sky-600">
                          MISSION {format.number(index + 1)}
                        </span>

                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            mission.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-500'
                          }`}
                        >
                          {mission.status === 'ACTIVE' ? t.active : t.inactive}
                        </span>
                      </div>

                      {/* Mission 제목 */}
                      <p
                        className={`mt-3 line-clamp-2 wrap-break-word text-sm font-bold leading-5 ${
                          selected ? 'text-sky-800' : 'text-slate-800'
                        }`}
                      >
                        {mission.title}
                      </p>

                      {/* 선택 및 미저장 상태 */}
                      <div className="mt-auto flex items-center justify-between pt-3">
                        <div>
                          {missionHasUnsavedChanges && (
                            <span
                              title={t.missionUnsaved}
                              aria-label={t.missionUnsaved}
                              className="block h-2 w-2 rounded-full bg-amber-500"
                            />
                          )}
                        </div>

                        <div
                          className={
                            selected ? 'text-sky-600' : 'text-slate-400'
                          }
                        >
                          {selected && missionBusy ? (
                            <LoadingIcon />
                          ) : (
                            <ChevronIcon expanded={selected} />
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Mission 선택 전 안내 */}
              {!selectedMission && (
                <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <GlobeIcon className="h-6 w-6" />
                  </div>

                  <p className="mt-3 text-sm font-semibold text-slate-500">
                    {t.selectMission}
                  </p>
                </div>
              )}

              {/*
               * 선택한 Mission 번역 관리 영역
               *
               * 하나의 Mission만 펼쳐서 표시한다.
               */}
              {selectedMission && (
                <div
                  id="mission-translation-panel"
                  className="mt-6 scroll-mt-6 rounded-3xl border border-sky-200 bg-white p-5 shadow-sm sm:p-7"
                >
                  <div className="flex items-start justify-between gap-4">
                    {/* 선택한 Mission 제목 */}
                    <div className="min-w-0">
                      <p className="text-xs font-bold tracking-widest text-sky-600">
                        MISSION {format.number(selectedMissionIndex + 1)}{' '}
                        TRANSLATION
                      </p>

                      <h3 className="mt-2 wrap-break-word text-xl font-bold text-slate-900">
                        {selectedMission.title}
                      </h3>
                    </div>

                    {/* Mission 번역 영역 닫기 */}
                    <button
                      type="button"
                      onClick={handleCloseMission}
                      disabled={missionSelectionDisabled}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CloseIcon />

                      {t.close}
                    </button>
                  </div>

                  {/*
                   * Mission 번역 컴포넌트
                   *
                   * 일괄 번역 이후 refreshKey가 변경되면
                   * 기존 Mission 컴포넌트를 다시 생성한다.
                   *
                   * 현재 선택된 Mission 자체는 유지한다.
                   */}
                  <MissionTranslations
                    key={`${challenge.id}-${selectedMission.id}-${translationRefreshKey}`}
                    missionId={selectedMission.id}
                    challengeId={challenge.id}
                    editable={editable}
                    disabled={
                      challengeBusy ||
                      badgeBusy ||
                      badgeRequiresReload ||
                      bulkBusy ||
                      bulkRequiresReload
                    }
                    onDirtyChange={setMissionDirty}
                    onBusyChange={setMissionBusy}
                  />
                </div>
              )}
            </>
          )}
        </section>

        <section className="mt-10 border-t border-slate-200 pt-8">
          <h2 className="text-xl font-bold text-slate-900">{t.badgeHeading}</h2>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            {t.badgeIntroduction}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {[
              {
                id: 'current' as const,
                label: t.challengeBadgeCount,
                name: challenge.badgeName || '—',
                isCurrent: false,
              },
              ...badgeVersions.map((version) => ({
                id: version.id,
                label: `V${version.version}`,
                name: version.name,
                isCurrent: version.isCurrent,
              })),
            ].map((item) => {
              const selected = selectedBadge === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  aria-expanded={selected}
                  aria-controls={
                    selected ? 'badge-translation-panel' : undefined
                  }
                  onClick={() => handleSelectBadge(item.id)}
                  disabled={
                    individualBusy ||
                    bulkBusy ||
                    bulkRequiresReload ||
                    badgeRequiresReload
                  }
                  className={`min-w-0 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed ${selected ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-100' : 'border-slate-200 bg-white hover:border-sky-300'}`}
                >
                  <p className="text-xs font-bold text-sky-700">{item.label}</p>
                  <p className="mt-2 wrap-break-word text-sm font-semibold text-slate-700">
                    {item.name}
                  </p>
                  {item.isCurrent && (
                    <p className="mt-2 text-xs font-semibold text-emerald-700">
                      {t.currentVersion}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between text-sky-600">
                    <span>{selected && badgeDirty ? '●' : ''}</span>
                    {selected && badgeBusy ? (
                      <LoadingIcon />
                    ) : (
                      <ChevronIcon expanded={selected} />
                    )}
                  </div>
                </button>
              )
            })}
          </div>
          {badgeVersions.length === 0 && (
            <p className="mt-3 text-sm text-slate-500">{t.noBadgeVersions}</p>
          )}
          {selectedBadge === null ? (
            <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
              {t.selectBadge}
            </p>
          ) : (
            <div id="badge-translation-panel" className="mt-5">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleSelectBadge(selectedBadge)}
                  disabled={
                    individualBusy ||
                    bulkBusy ||
                    bulkRequiresReload ||
                    badgeRequiresReload
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 disabled:opacity-50"
                >
                  <CloseIcon /> {t.close}
                </button>
              </div>
              <BadgeTranslations
                key={`${challenge.id}-${selectedBadge}-${translationRefreshKey}`}
                challengeId={challenge.id}
                badgeVersionId={
                  selectedBadge === 'current' ? undefined : selectedBadge
                }
                editable={selectedBadge === 'current' ? editable : true}
                disabled={
                  challengeBusy || missionBusy || bulkBusy || bulkRequiresReload
                }
                onDirtyChange={setBadgeDirty}
                onBusyChange={setBadgeBusy}
                onReadyChange={setBadgeReady}
                onRequiresReloadChange={setBadgeRequiresReload}
              />
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
