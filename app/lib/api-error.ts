/*
 * Backend API 오류 응답 처리
 *
 * Backend:
 * server/src/common/errors/api-error.ts
 *
 * Frontend:
 * web/app/lib/api-error.ts
 *
 * Backend에서 반환하는 오류 코드를 추출하고
 * next-intl 번역 메시지와 연결하기 위한 공통 모듈이다.
 */

export type ApiErrorDetails = Record<string, string | number | boolean | null>

export type ApiErrorResponse = {
  statusCode?: number

  code?: string

  message?: string | string[]

  error?: string

  details?: ApiErrorDetails
}

export type ApiErrorTranslationValues = Record<string, string | number>

export type ApiErrorTranslator = {
  (key: string, values?: ApiErrorTranslationValues): string

  has: (key: string) => boolean
}

/*
 * 일반 객체인지 확인한다.
 *
 * null, 배열 등은 API 오류 객체로 처리하지 않는다.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/*
 * Backend에서 반환한 오류 코드를 추출한다.
 *
 * 예:
 * AUTH_INVALID_CREDENTIALS
 * AUTH_EMAIL_ALREADY_EXISTS
 * AUTH_VERIFICATION_CODE_EXPIRED
 */
export function getApiErrorCode(data: unknown): string | null {
  if (!isRecord(data)) {
    return null
  }

  if (typeof data.code !== 'string') {
    return null
  }

  const code = data.code.trim()

  /*
   * 오류 코드는 영문 대문자, 숫자,
   * 밑줄로 구성된 고정 식별자만 허용한다.
   */
  if (!/^[A-Z][A-Z0-9_]{0,127}$/.test(code)) {
    return null
  }

  return code
}

/*
 * Backend에서 반환한 기존 오류 메시지를 추출한다.
 *
 * NestJS ValidationPipe에서 반환하는
 * 문자열 배열 형태의 오류 메시지도 처리한다.
 */
export function getApiErrorMessage(data: unknown): string | null {
  if (!isRecord(data)) {
    return null
  }

  if (typeof data.message === 'string') {
    const message = data.message.trim()

    return message || null
  }

  if (Array.isArray(data.message)) {
    const messages = data.message
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)

    return messages.length > 0 ? messages.join(' ') : null
  }

  return null
}

/*
 * Backend에서 전달한 HTTP 상태 코드를 추출한다.
 */
export function getApiErrorStatusCode(data: unknown): number | null {
  if (!isRecord(data)) {
    return null
  }

  if (
    typeof data.statusCode !== 'number' ||
    !Number.isInteger(data.statusCode) ||
    data.statusCode < 400 ||
    data.statusCode > 599
  ) {
    return null
  }

  return data.statusCode
}

/*
 * 다국어 오류 메시지에 사용할 추가 정보를 추출한다.
 *
 * 예:
 *
 * details: {
 *   distanceMeters: 150,
 *   allowedRadiusMeters: 100
 * }
 *
 * 실제 번역에는 문자열과 유효한 숫자만 전달한다.
 */
export function getApiErrorDetails(data: unknown): ApiErrorTranslationValues {
  if (!isRecord(data)) {
    return {}
  }

  if (!isRecord(data.details)) {
    return {}
  }

  const values: ApiErrorTranslationValues = {}

  for (const [key, value] of Object.entries(data.details)) {
    /*
     * 예상하지 않은 객체 속성 사용 방지
     */
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue
    }

    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key)) {
      continue
    }

    if (typeof value === 'string') {
      values[key] = value

      continue
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
      values[key] = value
    }
  }

  return values
}

/*
 * Backend 오류 응답을 현재 언어에 맞는 메시지로 변환한다.
 *
 * 사용 방법:
 *
 * const apiErrorT = useTranslations('ApiErrors')
 *
 * const message = translateApiError(
 *   data,
 *   apiErrorT,
 *   t('errors.loginFailed'),
 * )
 *
 * 처리 순서:
 *
 * 1. Backend 오류 코드 추출
 * 2. ApiErrors에 해당 번역 키가 있는지 확인
 * 3. 현재 언어로 오류 메시지 번역
 * 4. 추가 정보가 있으면 번역 변수로 전달
 * 5. 오류 코드 또는 번역 키가 없으면 fallback 사용
 */
export function translateApiError(
  data: unknown,
  translate: ApiErrorTranslator,
  fallback: string,
): string {
  const code = getApiErrorCode(data)

  if (!code) {
    return fallback
  }

  try {
    if (!translate.has(code)) {
      return fallback
    }

    const values = getApiErrorDetails(data)

    return translate(code, values)
  } catch {
    /*
     * 번역 키 또는 번역 변수에 문제가 있어도
     * 사용자 화면이 중단되지 않도록 한다.
     */
    return fallback
  }
}

/*
 * HTTP 오류 응답의 JSON 데이터를 안전하게 읽는다.
 *
 * Backend가 JSON 대신 HTML 또는 빈 응답을 반환하는
 * 경우에는 null을 반환한다.
 */
export async function readApiErrorResponse(
  response: Response,
): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}
