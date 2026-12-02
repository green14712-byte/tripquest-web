'use client'

import Link from 'next/link'
import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { API_BASE_URL } from '../../lib/api'

import {
  getApiErrorCode,
  getApiErrorMessage,
  translateApiError,
} from '../../lib/api-error'

type UserRole = 'USER' | 'INSTITUTION' | 'ADMIN'
type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DELETED'

type CurrentUser = {
  id: number
  email: string
  nickname: string | null
  role: UserRole
  status: AccountStatus
  institutionId: number | null
}

type InstitutionApplication = {
  id: number
  institutionName: string
  representativeName: string
  contactEmail: string
  contactPhone?: string | null
  address?: string | null
  website?: string | null
  description?: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  rejectionReason?: string | null
  createdAt?: string
  reviewedAt?: string | null
}

type ApiResponse = {
  statusCode?: number
  code?: string
  message?: string | string[]
  error?: string
  verificationToken?: string
  accessToken?: string
  user?: CurrentUser

  application?: {
    id: number
    status: string
    institutionName: string
  }

  proof?: {
    id: number
    applicationId: number
    originalName: string
    mimeType: string
    fileSize: number
    createdAt: string
  }
}

type TranslationValues = Record<string, string | number>

type LocalizedMessage = {
  namespace: 'institution' | 'traveler'
  key: string
  values?: TranslationValues

  /*
   * Backend에서 반환한 오류 응답.
   *
   * 오류 코드가 존재하면 ApiErrors를 사용하고,
   * 존재하지 않으면 기존 번역 키를 사용한다.
   */
  apiData?: unknown
}

type BlockedReason = 'institution' | 'admin' | 'pending' | 'approved' | ''

const ALLOWED_PROOF_TYPES = ['application/pdf', 'image/jpeg', 'image/png']

const MAX_PROOF_FILE_SIZE = 50 * 1024 * 1024

const MAX_TOTAL_PROOF_SIZE = 300 * 1024 * 1024

const LABEL_CLASS = 'mb-2 block text-sm font-bold text-slate-800'

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100'

const INSTITUTION_INPUT_CLASS = `${INPUT_CLASS} disabled:bg-slate-100`

const SUBMIT_BUTTON_CLASS =
  'w-full rounded-xl bg-violet-600 px-4 py-3 font-bold text-white hover:bg-violet-700 disabled:bg-slate-300'

function formatFileSize(size: number) {
  if (size < 1024) {
    return `${size} B`
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function getTotalFileSize(files: File[]) {
  return files.reduce((total, file) => total + file.size, 0)
}

function isSameFile(a: File, b: File) {
  return (
    a.name === b.name && a.size === b.size && a.lastModified === b.lastModified
  )
}

/*
 * Backend 오류 응답 기록.
 *
 * 예상된 API 실패는 console.warn을 사용한다.
 * 사용자에게는 번역된 오류 메시지만 표시한다.
 */
function logApiError(context: string, response: Response, data: unknown) {
  console.warn(context, {
    statusCode: response.status,

    code: getApiErrorCode(data),

    message: getApiErrorMessage(data),
  })
}

/*
 * 증빙자료 업로드 실패 정보
 *
 * 파일 이름과 Backend 오류 응답을 함께 보관한다.
 */
class ProofUploadError extends Error {
  readonly fileName: string

  readonly apiData?: unknown

  constructor(fileName: string, apiData?: unknown) {
    super('PROOF_UPLOAD_FAILED')

    this.name = 'ProofUploadError'

    this.fileName = fileName

    this.apiData = apiData
  }
}

export default function InstitutionSignupPage() {
  const router = useRouter()

  const t = useTranslations('InstitutionSignup')

  const travelerT = useTranslations('TravelerSignup')

  const apiErrorT = useTranslations('ApiErrors')

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1)

  /*
   * 기존 로그인 계정
   */
  const [existingAccount, setExistingAccount] = useState(false)

  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null)

  const [authChecking, setAuthChecking] = useState(true)

  const [blockedReason, setBlockedReason] = useState<BlockedReason>('')

  const [previousRejectedApplication, setPreviousRejectedApplication] =
    useState<InstitutionApplication | null>(null)

  /*
   * 신규 계정 정보
   */
  const [email, setEmail] = useState('')

  const [code, setCode] = useState('')

  const [verificationToken, setVerificationToken] = useState('')

  const [nickname, setNickname] = useState('')

  const [password, setPassword] = useState('')

  const [passwordConfirm, setPasswordConfirm] = useState('')

  /*
   * 기관 정보
   */
  const [institutionName, setInstitutionName] = useState('')

  const [representativeName, setRepresentativeName] = useState('')

  const [contactEmail, setContactEmail] = useState('')

  const [contactPhone, setContactPhone] = useState('')

  const [address, setAddress] = useState('')

  const [website, setWebsite] = useState('')

  const [description, setDescription] = useState('')

  /*
   * 증빙자료 및 업로드 진행 상태
   */
  const [proofFiles, setProofFiles] = useState<File[]>([])

  const [applicationId, setApplicationId] = useState<number | null>(null)

  const [nextProofIndex, setNextProofIndex] = useState(0)

  const [loading, setLoading] = useState(false)

  /*
   * 계정 생성 성공 후 자동 로그인에 실패한 경우,
   * 이미 생성된 계정을 다시 생성하지 않도록 관리한다.
   */
  const [accountCreated, setAccountCreated] = useState(false)

  /*
   * 번역 키와 API 오류 정보를 상태에 저장한다.
   */
  const [message, setMessage] = useState<LocalizedMessage | null>(null)

  const [error, setError] = useState<LocalizedMessage | null>(null)

  const [errorDetail, setErrorDetail] = useState<LocalizedMessage | null>(null)

  /*
   * 공통 메시지 번역
   *
   * 기존 기관 및 여행자 번역 항목을 fallback으로 사용한다.
   *
   * Backend 오류 코드가 존재하면
   * ApiErrors에서 해당 오류 메시지를 번역한다.
   */
  function translateMessage(item: LocalizedMessage) {
    const fallback =
      item.namespace === 'traveler'
        ? travelerT(item.key, item.values)
        : t(item.key, item.values)

    if (item.apiData !== undefined) {
      return translateApiError(item.apiData, apiErrorT, fallback)
    }

    return fallback
  }

  /*
   * 기관 회원가입 오류 설정
   */
  function setInstitutionError(
    key: string,
    values?: TranslationValues,
    apiData?: unknown,
  ) {
    setError({
      namespace: 'institution',

      key: `errors.${key}`,

      values,

      apiData,
    })
  }

  /*
   * 여행자 계정 생성 관련 오류 설정
   */
  function setTravelerError(key: string, apiData?: unknown) {
    setError({
      namespace: 'traveler',

      key: `errors.${key}`,

      apiData,
    })
  }

  function setInstitutionSuccess(key: string, values?: TranslationValues) {
    setMessage({
      namespace: 'institution',

      key: `success.${key}`,

      values,
    })
  }

  function setTravelerSuccess(key: string) {
    setMessage({
      namespace: 'traveler',

      key: `messages.${key}`,
    })
  }

  function resetMessages() {
    setMessage(null)

    setError(null)

    setErrorDetail(null)
  }

  /*
   * 기존 로그인 계정 확인
   */
  useEffect(() => {
    async function checkExistingAccount() {
      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken) {
        setAuthChecking(false)

        return
      }

      try {
        const meResponse = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          cache: 'no-store',
        })

        /*
         * 기존 인증 만료 처리 정책 유지
         */
        if (meResponse.status === 401 || meResponse.status === 403) {
          sessionStorage.removeItem('accessToken')

          sessionStorage.removeItem('user')

          setAuthChecking(false)

          return
        }

        if (!meResponse.ok) {
          const meErrorData = await meResponse.json().catch(() => null)

          logApiError(
            'Institution account check failed:',
            meResponse,
            meErrorData,
          )

          setError({
            namespace: 'institution',

            key: 'errors.accountCheckFailed',

            apiData: meErrorData,
          })

          return
        }

        const meData = await meResponse.json()

        const user: CurrentUser = meData.user ?? meData

        setCurrentUser(user)

        sessionStorage.setItem('user', JSON.stringify(user))

        /*
         * 이미 승인된 기관 계정
         */
        if (user.role === 'INSTITUTION' || user.institutionId !== null) {
          setExistingAccount(true)

          setBlockedReason('institution')

          return
        }

        /*
         * 관리자 계정 신청 제한
         */
        if (user.role === 'ADMIN') {
          setExistingAccount(true)

          setBlockedReason('admin')

          return
        }

        /*
         * 기존 일반 계정 사용
         */
        setExistingAccount(true)

        setEmail(user.email)

        setNickname(user.nickname ?? '')

        setContactEmail(user.email)

        /*
         * 이전 기관 신청 확인
         */
        const applicationResponse = await fetch(
          `${API_BASE_URL}/institution-applications/me`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },

            cache: 'no-store',
          },
        )

        if (applicationResponse.ok) {
          const applicationData = await applicationResponse.json()

          let applications: InstitutionApplication[] = []

          if (Array.isArray(applicationData)) {
            applications = applicationData
          } else if (Array.isArray(applicationData?.applications)) {
            applications = applicationData.applications
          } else if (applicationData?.application) {
            applications = [applicationData.application]
          }

          applications.sort((a, b) => b.id - a.id)

          const latestApplication = applications[0]

          /*
           * 심사 중인 신청의 중복 신청 방지
           */
          if (latestApplication?.status === 'PENDING') {
            setBlockedReason('pending')

            return
          }

          /*
           * 승인된 신청 중복 방지
           */
          if (latestApplication?.status === 'APPROVED') {
            setBlockedReason('approved')

            return
          }

          /*
           * 이전 신청 거절 시 재신청
           */
          if (latestApplication?.status === 'REJECTED') {
            setPreviousRejectedApplication(latestApplication)

            setInstitutionName(latestApplication.institutionName ?? '')

            setRepresentativeName(latestApplication.representativeName ?? '')

            setContactEmail(latestApplication.contactEmail || user.email)

            setContactPhone(latestApplication.contactPhone ?? '')

            setAddress(latestApplication.address ?? '')

            setWebsite(latestApplication.website ?? '')

            setDescription(latestApplication.description ?? '')
          }
        } else if (applicationResponse.status !== 404) {
          const applicationErrorData = await applicationResponse
            .json()
            .catch(() => null)

          logApiError(
            'Institution application check failed:',
            applicationResponse,
            applicationErrorData,
          )

          setError({
            namespace: 'institution',

            key: 'errors.applicationCheckFailed',

            apiData: applicationErrorData,
          })

          return
        }

        /*
         * 기존 USER는 기관 정보 단계로 바로 이동
         */
        setStep(4)
      } catch (err) {
        console.error('Institution account check error:', err)

        setError({
          namespace: 'institution',

          key: 'errors.authCheckError',
        })
      } finally {
        setAuthChecking(false)
      }
    }

    void checkExistingAccount()
  }, [])

  /*
   * 신규 사용자 이메일 인증번호 발송
   */
  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) {
      return
    }

    resetMessages()

    setLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/email/send-code`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          email,
        }),
      })

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      if (!response.ok) {
        logApiError('Send verification code failed:', response, data)

        /*
         * AUTH_EMAIL_ALREADY_EXISTS 등의
         * Backend 오류 코드 연결
         */
        setTravelerError('sendCodeFailed', data)

        return
      }

      setCode('')

      setVerificationToken('')

      setTravelerSuccess('codeSent')

      setStep(2)
    } catch (err) {
      console.error('Send verification code request error:', err)

      setTravelerError('serverConnection')
    } finally {
      setLoading(false)
    }
  }

  /*
   * 이메일 인증번호 확인
   */
  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) {
      return
    }

    resetMessages()

    setLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/email/verify-code`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          email,

          code,
        }),
      })

      const data = (await response
        .json()
        .catch(() => null)) as ApiResponse | null

      if (!response.ok) {
        logApiError('Verify email failed:', response, data)

        /*
         * 인증번호 불일치, 만료,
         * 입력 횟수 초과 등의 오류 번역
         */
        setTravelerError('verifyCodeFailed', data)

        return
      }

      if (
        typeof data?.verificationToken !== 'string' ||
        !data.verificationToken
      ) {
        setTravelerError('missingVerificationToken')

        return
      }

      setVerificationToken(data.verificationToken)

      setContactEmail(email)

      setTravelerSuccess('emailVerified')

      setStep(3)
    } catch (err) {
      console.error('Verify email request error:', err)

      setTravelerError('serverConnection')
    } finally {
      setLoading(false)
    }
  }

  /*
   * 신규 USER 계정 생성 후 자동 로그인
   */
  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) {
      return
    }

    resetMessages()

    /*
     * 이미 계정 생성이 완료된 경우
     * 다시 회원가입 요청을 보내지 않는다.
     *
     * 로그인 페이지에서 기존 계정으로
     * 로그인하도록 안내한다.
     */
    if (accountCreated) {
      setInstitutionError('autoLoginFailed')

      return
    }

    if (nickname.trim().length < 2) {
      setTravelerError('nicknameTooShort')

      return
    }

    if (password.length < 8) {
      setTravelerError('passwordTooShort')

      return
    }

    if (password !== passwordConfirm) {
      setTravelerError('passwordMismatch')

      return
    }

    if (!verificationToken) {
      setTravelerError('verificationRequired')

      return
    }

    setLoading(true)

    let registrationSucceeded = false

    try {
      /*
       * 1. 신규 USER 계정 생성
       */
      const registerResponse = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          email,

          verificationToken,

          password,

          nickname: nickname.trim(),
        }),
      })

      const registerData = (await registerResponse
        .json()
        .catch(() => null)) as ApiResponse | null

      if (!registerResponse.ok) {
        logApiError(
          'Account registration failed:',
          registerResponse,
          registerData,
        )

        setTravelerError('signupFailed', registerData)

        return
      }

      /*
       * 계정 생성 API가 성공한 이후에는
       * 자동 로그인 실패 여부와 관계없이
       * 계정 생성 완료 상태를 유지한다.
       */
      registrationSucceeded = true

      setAccountCreated(true)

      /*
       * 2. 생성된 계정으로 자동 로그인
       */
      const loginResponse = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          email,

          password,
        }),
      })

      const loginData = (await loginResponse
        .json()
        .catch(() => null)) as ApiResponse | null

      if (!loginResponse.ok || !loginData?.accessToken || !loginData.user) {
        logApiError('Automatic login failed:', loginResponse, loginData)

        /*
         * 계정 생성 자체는 성공했으므로
         * 기존 안내 메시지를 유지한다.
         */
        setInstitutionError('autoLoginFailed')

        /*
         * 구체적인 Backend 오류가 존재하면
         * 추가 안내 메시지로 표시한다.
         */
        const errorCode = getApiErrorCode(loginData)

        if (errorCode) {
          setErrorDetail({
            namespace: 'institution',

            key: 'errors.autoLoginFailed',

            apiData: loginData,
          })
        }

        return
      }

      sessionStorage.setItem('accessToken', loginData.accessToken)

      sessionStorage.setItem('user', JSON.stringify(loginData.user))

      setCurrentUser(loginData.user)

      setExistingAccount(true)

      setContactEmail(loginData.user.email)

      /*
       * 계정 생성 및 자동 로그인이 완료되었으므로
       * 더 이상 필요하지 않은 인증 정보를 초기화한다.
       */
      setPassword('')

      setPasswordConfirm('')

      setVerificationToken('')

      setCode('')

      setInstitutionSuccess('accountCreated')

      setStep(4)
    } catch (err) {
      console.error('Account creation request error:', err)

      if (registrationSucceeded) {
        /*
         * 회원가입 성공 후 네트워크 오류가 발생한 경우
         * 회원가입 실패로 처리하지 않는다.
         */
        setInstitutionError('autoLoginFailed')
      } else {
        setTravelerError('serverConnection')
      }
    } finally {
      setLoading(false)
    }
  }

  /*
   * 증빙자료 선택
   */
  function addProofFiles(selectedFiles: File[]) {
    if (loading) {
      return
    }

    resetMessages()

    if (applicationId !== null) {
      setInstitutionError('uploadInProgress')

      return
    }

    if (selectedFiles.length === 0) {
      return
    }

    for (const file of selectedFiles) {
      if (!ALLOWED_PROOF_TYPES.includes(file.type)) {
        setInstitutionError('invalidFileType', {
          name: file.name,
        })

        return
      }

      if (file.size <= 0) {
        setInstitutionError('emptyFile', {
          name: file.name,
        })

        return
      }

      if (file.size > MAX_PROOF_FILE_SIZE) {
        setInstitutionError('fileTooLarge', {
          name: file.name,
        })

        return
      }
    }

    /*
     * 기존 선택 파일과 중복되지 않는 파일만 추가한다.
     */
    const uniqueNewFiles = selectedFiles.filter(
      (selectedFile) =>
        !proofFiles.some((existingFile) =>
          isSameFile(existingFile, selectedFile),
        ),
    )

    const nextFiles = [...proofFiles, ...uniqueNewFiles]

    const totalSize = getTotalFileSize(nextFiles)

    if (totalSize > MAX_TOTAL_PROOF_SIZE) {
      setInstitutionError('totalSizeExceeded', {
        size: formatFileSize(totalSize),
      })

      return
    }

    setProofFiles(nextFiles)
  }

  /*
   * 증빙자료 삭제
   */
  function removeProofFile(index: number) {
    if (loading || applicationId !== null) {
      return
    }

    setProofFiles((current) =>
      current.filter((_, currentIndex) => currentIndex !== index),
    )

    resetMessages()
  }

  /*
   * 두 번째 이후 증빙자료 업로드
   */
  async function uploadAdditionalProofs(
    accessToken: string,
    id: number,
    startIndex: number,
  ) {
    for (let index = startIndex; index < proofFiles.length; index += 1) {
      const file = proofFiles[index]

      const formData = new FormData()

      formData.append('proofFile', file)

      /*
       * Multer filename 인코딩 문제 방지
       */
      formData.append('proofOriginalName', file.name)

      try {
        const response = await fetch(
          `${API_BASE_URL}/institution-applications/${id}/proofs`,
          {
            method: 'POST',

            headers: {
              Authorization: `Bearer ${accessToken}`,
            },

            body: formData,
          },
        )

        const data = (await response
          .json()
          .catch(() => null)) as ApiResponse | null

        if (!response.ok) {
          logApiError('Proof upload failed:', response, data)

          throw new ProofUploadError(file.name, data)
        }

        /*
         * 현재 파일 업로드 성공 시
         * 다음 파일의 인덱스를 저장한다.
         */
        setNextProofIndex(index + 1)
      } catch (err) {
        /*
         * 실패한 파일부터 재시도할 수 있도록
         * 해당 파일의 인덱스를 유지한다.
         */
        setNextProofIndex(index)

        /*
         * Backend 오류 정보를 가지고 있는 경우
         * 기존 오류 객체를 그대로 전달한다.
         */
        if (err instanceof ProofUploadError) {
          throw err
        }

        console.error('Additional proof upload request error:', err)

        throw new ProofUploadError(file.name)
      }
    }
  }

  /*
   * 기관 가입 신청 제출
   */
  async function submitInstitutionApplication(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (loading) {
      return
    }

    resetMessages()

    const accessToken = sessionStorage.getItem('accessToken')

    if (!accessToken) {
      setInstitutionError('loginRequired')

      return
    }

    if (!institutionName.trim()) {
      setInstitutionError('institutionNameRequired')

      return
    }

    if (!representativeName.trim()) {
      setInstitutionError('representativeNameRequired')

      return
    }

    if (!contactEmail.trim()) {
      setInstitutionError('contactEmailRequired')

      return
    }

    if (proofFiles.length === 0) {
      setInstitutionError('proofRequired')

      return
    }

    const totalSize = getTotalFileSize(proofFiles)

    if (totalSize > MAX_TOTAL_PROOF_SIZE) {
      setInstitutionError('totalSizeLimit')

      return
    }

    setLoading(true)

    let currentApplicationId = applicationId

    try {
      let uploadStartIndex = nextProofIndex

      /*
       * 첫 번째 증빙자료와 함께 신청 생성
       */
      if (currentApplicationId === null) {
        const formData = new FormData()

        formData.append('institutionName', institutionName.trim())

        formData.append('representativeName', representativeName.trim())

        formData.append('contactEmail', contactEmail.trim())

        if (contactPhone.trim()) {
          formData.append('contactPhone', contactPhone.trim())
        }

        if (address.trim()) {
          formData.append('address', address.trim())
        }

        if (website.trim()) {
          formData.append('website', website.trim())
        }

        if (description.trim()) {
          formData.append('description', description.trim())
        }

        formData.append('proofFile', proofFiles[0])

        formData.append('proofOriginalName', proofFiles[0].name)

        const response = await fetch(
          `${API_BASE_URL}/institution-applications`,
          {
            method: 'POST',

            headers: {
              Authorization: `Bearer ${accessToken}`,
            },

            body: formData,
          },
        )

        const data = (await response
          .json()
          .catch(() => null)) as ApiResponse | null

        if (!response.ok) {
          logApiError('Institution application failed:', response, data)

          /*
           * 현재 기관 신청 서비스에 오류 코드가 없는 경우
           * 기존 applicationFailed 번역을 사용한다.
           *
           * 이후 오류 코드가 추가되면
           * ApiErrors 번역을 사용할 수 있다.
           */
          setInstitutionError('applicationFailed', undefined, data)

          return
        }

        if (!data?.application?.id) {
          setInstitutionError('missingApplicationId')

          return
        }

        currentApplicationId = data.application.id

        setApplicationId(currentApplicationId)

        /*
         * 첫 번째 파일은 이미 업로드 완료
         */
        uploadStartIndex = 1

        setNextProofIndex(1)
      }

      /*
       * 나머지 파일 순차 업로드
       */
      if (uploadStartIndex < proofFiles.length) {
        await uploadAdditionalProofs(
          accessToken,
          currentApplicationId,
          uploadStartIndex,
        )
      }

      setInstitutionSuccess('allUploaded')

      setStep(5)
    } catch (err) {
      if (!(err instanceof ProofUploadError)) {
        console.error('Institution submission error:', err)
      }

      if (currentApplicationId !== null) {
        /*
         * 기관 가입 신청은 이미 생성되었으므로
         * 신규 신청을 다시 생성하지 않는다.
         */
        setInstitutionError('partialUploadFailed')

        if (err instanceof ProofUploadError) {
          /*
           * 실패한 파일 이름과 해당 오류를 표시한다.
           */
          setErrorDetail({
            namespace: 'institution',

            key: 'errors.uploadFailed',

            values: {
              name: err.fileName,
            },

            apiData: err.apiData,
          })
        }
      } else {
        setInstitutionError('applicationFailed')
      }
    } finally {
      setLoading(false)
    }
  }

  const totalProofSize = getTotalFileSize(proofFiles)

  const uploadedFileCount =
    applicationId === null ? 0 : Math.min(nextProofIndex, proofFiles.length)

  /*
   * 로그인 상태 확인 중
   */
  if (authChecking) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <p className="font-semibold text-slate-500">{t('checkingAccount')}</p>
      </main>
    )
  }

  /*
   * 기관 가입 신청이 제한된 계정
   */
  if (blockedReason) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-bold tracking-widest text-violet-600">
            TRIP QUEST KOREA
          </p>

          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            {t('title')}
          </h1>

          <div className="mt-6 rounded-2xl bg-amber-50 p-5">
            <p className="font-bold text-amber-900">{t('blocked.title')}</p>

            <p className="mt-2 text-sm leading-6 text-amber-800">
              {t(`blocked.${blockedReason}`)}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/my"
              className="rounded-xl bg-slate-900 px-5 py-3 font-bold text-white hover:bg-slate-700"
            >
              {t('blocked.checkStatus')}
            </Link>

            <Link
              href="/"
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-700 hover:bg-slate-50"
            >
              {t('backHome')}
            </Link>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-2xl">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
          <Link
            href={existingAccount ? '/my' : '/signup'}
            className="text-sm font-semibold text-violet-600 hover:text-violet-700"
          >
            ← {existingAccount ? t('backMy') : t('backSignup')}
          </Link>

          <p className="mt-7 text-sm font-bold tracking-widest text-violet-600">
            TRIP QUEST KOREA
          </p>

          <h1 className="mt-3 text-3xl font-bold text-slate-900">
            {previousRejectedApplication ? t('reapplyTitle') : t('title')}
          </h1>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            {existingAccount ? t('existingDescription') : t('newDescription')}
          </p>

          {/* 기존 로그인 계정 */}
          {existingAccount && currentUser && (
            <div className="mt-5 rounded-xl bg-sky-50 px-4 py-3">
              <p className="text-xs font-bold text-sky-700">
                {t('currentAccount')}
              </p>

              <p className="mt-1 break-all font-semibold text-slate-900">
                {currentUser.email}
              </p>

              <p className="mt-1 text-sm text-slate-600">
                {currentUser.nickname ?? t('defaultUser')} · USER
              </p>
            </div>
          )}

          {/* 이전 거절 신청 안내 */}
          {previousRejectedApplication && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="font-bold text-red-800">{t('rejected.title')}</p>

              {previousRejectedApplication.rejectionReason && (
                <>
                  <p className="mt-3 text-xs font-bold text-red-700">
                    {t('rejected.reason')}
                  </p>

                  <p className="mt-1 text-sm leading-6 text-red-700">
                    {previousRejectedApplication.rejectionReason}
                  </p>
                </>
              )}

              <p className="mt-3 text-sm leading-6 text-slate-600">
                {t('rejected.description')}
              </p>
            </div>
          )}

          {/* 가입 단계 표시 */}
          <div className="mt-8 flex gap-2">
            {[1, 2, 3, 4].map((number) => (
              <div
                key={number}
                className={`h-2 flex-1 rounded-full ${
                  step >= number ? 'bg-violet-600' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>

          {step < 5 && (
            <p className="mt-3 text-sm font-semibold text-slate-500">
              {existingAccount && step === 4 && t('steps.existing')}

              {!existingAccount && step === 1 && t('steps.email')}

              {!existingAccount && step === 2 && t('steps.verification')}

              {!existingAccount && step === 3 && t('steps.account')}

              {!existingAccount && step === 4 && t('steps.institution')}
            </p>
          )}

          {/* 1단계: 이메일 입력 */}
          {step === 1 && (
            <form onSubmit={sendCode} className="mt-8 space-y-5">
              <div>
                <label htmlFor="institution-email" className={LABEL_CLASS}>
                  {t('fields.accountEmail')}
                </label>

                <input
                  id="institution-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  disabled={loading}
                  autoComplete="email"
                  placeholder="manager@example.com"
                  className={INPUT_CLASS}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className={SUBMIT_BUTTON_CLASS}
              >
                {loading
                  ? travelerT('actions.sendingCode')
                  : travelerT('actions.sendCode')}
              </button>
            </form>
          )}

          {/* 2단계: 이메일 인증 */}
          {step === 2 && (
            <form onSubmit={verifyCode} className="mt-8 space-y-5">
              <div className="rounded-xl bg-violet-50 px-4 py-3">
                <p className="text-xs font-semibold text-slate-500">
                  {travelerT('fields.verificationEmail')}
                </p>

                <p className="mt-1 font-semibold text-slate-900">{email}</p>
              </div>

              <div>
                <label htmlFor="institution-code" className={LABEL_CLASS}>
                  {travelerT('fields.code')}
                </label>

                <input
                  id="institution-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(event) =>
                    setCode(event.target.value.replace(/\D/g, ''))
                  }
                  required
                  disabled={loading}
                  placeholder={travelerT('fields.codePlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-xl font-bold tracking-[0.3em] text-slate-900 outline-none placeholder:text-base placeholder:tracking-normal placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className={SUBMIT_BUTTON_CLASS}
              >
                {loading
                  ? travelerT('actions.verifyingCode')
                  : travelerT('actions.verifyCode')}
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  resetMessages()

                  setCode('')

                  setVerificationToken('')

                  setStep(1)
                }}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {travelerT('actions.changeEmail')}
              </button>
            </form>
          )}

          {/* 3단계: 계정 정보 */}
          {step === 3 && (
            <form onSubmit={createAccount} className="mt-8 space-y-5">
              <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                ✓ {travelerT('messages.emailVerified')}
              </div>

              <div>
                <label htmlFor="institution-nickname" className={LABEL_CLASS}>
                  {t('fields.nickname')}
                </label>

                <input
                  id="institution-nickname"
                  type="text"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  required
                  disabled={loading || accountCreated}
                  minLength={2}
                  maxLength={30}
                  placeholder={t('fields.nickname')}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="institution-password" className={LABEL_CLASS}>
                  {travelerT('fields.password')}
                </label>

                <input
                  id="institution-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  disabled={loading || accountCreated}
                  minLength={8}
                  maxLength={64}
                  autoComplete="new-password"
                  placeholder={travelerT('fields.passwordPlaceholder')}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="institution-password-confirm"
                  className={LABEL_CLASS}
                >
                  {travelerT('fields.passwordConfirm')}
                </label>

                <input
                  id="institution-password-confirm"
                  type="password"
                  value={passwordConfirm}
                  onChange={(event) => setPasswordConfirm(event.target.value)}
                  required
                  disabled={loading || accountCreated}
                  minLength={8}
                  maxLength={64}
                  autoComplete="new-password"
                  placeholder={travelerT('fields.passwordConfirmPlaceholder')}
                  className={INPUT_CLASS}
                />
              </div>

              {accountCreated && !loading ? (
                <Link
                  href="/login"
                  className="block w-full rounded-xl bg-violet-600 px-4 py-3 text-center font-bold text-white hover:bg-violet-700"
                >
                  {travelerT('login')}
                </Link>
              ) : (
                <button
                  type="submit"
                  disabled={loading || accountCreated}
                  className={SUBMIT_BUTTON_CLASS}
                >
                  {loading
                    ? t('actions.creatingAccount')
                    : t('actions.createAccount')}
                </button>
              )}
            </form>
          )}

          {/* 4단계: 기관 정보 및 증빙자료 */}
          {step === 4 && (
            <form
              onSubmit={submitInstitutionApplication}
              className="mt-8 space-y-5"
            >
              {/* 기관명 */}
              <div>
                <label htmlFor="institution-name" className={LABEL_CLASS}>
                  {t('fields.institutionName')}
                </label>

                <input
                  id="institution-name"
                  type="text"
                  value={institutionName}
                  onChange={(event) => setInstitutionName(event.target.value)}
                  disabled={loading || applicationId !== null}
                  required
                  minLength={2}
                  maxLength={100}
                  placeholder={t('fields.institutionNamePlaceholder')}
                  className={INSTITUTION_INPUT_CLASS}
                />
              </div>

              {/* 대표자 / 담당자 */}
              <div>
                <label htmlFor="representative-name" className={LABEL_CLASS}>
                  {t('fields.representativeName')}
                </label>

                <input
                  id="representative-name"
                  type="text"
                  value={representativeName}
                  onChange={(event) =>
                    setRepresentativeName(event.target.value)
                  }
                  disabled={loading || applicationId !== null}
                  required
                  minLength={2}
                  maxLength={50}
                  placeholder={t('fields.representativeNamePlaceholder')}
                  className={INSTITUTION_INPUT_CLASS}
                />
              </div>

              {/* 담당자 이메일 */}
              <div>
                <label htmlFor="contact-email" className={LABEL_CLASS}>
                  {t('fields.contactEmail')}
                </label>

                <input
                  id="contact-email"
                  type="email"
                  value={contactEmail}
                  onChange={(event) => setContactEmail(event.target.value)}
                  disabled={loading || applicationId !== null}
                  required
                  className={INSTITUTION_INPUT_CLASS}
                />
              </div>

              {/* 연락처 */}
              <div>
                <label htmlFor="contact-phone" className={LABEL_CLASS}>
                  {t('fields.contactPhone')}
                </label>

                <input
                  id="contact-phone"
                  type="text"
                  value={contactPhone}
                  onChange={(event) => setContactPhone(event.target.value)}
                  disabled={loading || applicationId !== null}
                  maxLength={30}
                  placeholder="02-1234-5678"
                  className={INSTITUTION_INPUT_CLASS}
                />
              </div>

              {/* 기관 주소 */}
              <div>
                <label htmlFor="institution-address" className={LABEL_CLASS}>
                  {t('fields.address')}
                </label>

                <input
                  id="institution-address"
                  type="text"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  disabled={loading || applicationId !== null}
                  maxLength={200}
                  placeholder={t('fields.address')}
                  className={INSTITUTION_INPUT_CLASS}
                />
              </div>

              {/* 공식 웹사이트 */}
              <div>
                <label htmlFor="institution-website" className={LABEL_CLASS}>
                  {t('fields.website')}
                </label>

                <input
                  id="institution-website"
                  type="url"
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                  disabled={loading || applicationId !== null}
                  placeholder="https://example.com"
                  className={INSTITUTION_INPUT_CLASS}
                />
              </div>

              {/* 기관 설명 */}
              <div>
                <label
                  htmlFor="institution-description"
                  className={LABEL_CLASS}
                >
                  {t('fields.description')}
                </label>

                <textarea
                  id="institution-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  disabled={loading || applicationId !== null}
                  maxLength={1000}
                  rows={5}
                  placeholder={t('fields.descriptionPlaceholder')}
                  className={`${INSTITUTION_INPUT_CLASS} resize-none`}
                />
              </div>

              {/* 기관 증빙자료 */}
              <div>
                <label htmlFor="proof-files" className={LABEL_CLASS}>
                  {t('proof.title')} <span className="text-red-500">*</span>
                </label>

                <div className="rounded-2xl border border-dashed border-violet-300 bg-violet-50/50 p-5">
                  <p className="font-bold text-slate-800">
                    {t('proof.instruction')}
                  </p>

                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    {t('proof.description')}
                  </p>

                  <p className="mt-1 text-xs font-semibold text-slate-400">
                    {t('proof.limits')}
                  </p>

                  {/* 재신청 증빙자료 안내 */}
                  {previousRejectedApplication && (
                    <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                      {t('proof.reapplyNotice')}
                    </div>
                  )}

                  <input
                    id="proof-files"
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    disabled={loading || applicationId !== null}
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? [])

                      addProofFiles(files)

                      /*
                       * 같은 파일 재선택 허용
                       */
                      event.target.value = ''
                    }}
                    className="mt-5 block w-full cursor-pointer rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-600 file:mr-4 file:border-0 file:bg-violet-600 file:px-5 file:py-3 file:font-bold file:text-white hover:file:bg-violet-700 disabled:cursor-not-allowed"
                  />

                  {/* 선택 파일 개수 및 용량 */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <p className="font-semibold text-slate-600">
                      {t('proof.selectedFiles')}{' '}
                      <span className="font-bold text-slate-900">
                        {t('proof.fileCount', {
                          count: proofFiles.length,
                        })}
                      </span>
                    </p>

                    <p
                      className={`font-semibold ${
                        totalProofSize > MAX_TOTAL_PROOF_SIZE * 0.9
                          ? 'text-amber-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {t('proof.totalSize')}{' '}
                      <span className="font-bold">
                        {formatFileSize(totalProofSize)} / 300MB
                      </span>
                    </p>
                  </div>

                  {/* 업로드 진행률 */}
                  {applicationId !== null && (
                    <div className="mt-4 rounded-xl bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-700">
                      {t('proof.progress', {
                        id: applicationId,

                        uploaded: uploadedFileCount,

                        total: proofFiles.length,
                      })}
                    </div>
                  )}

                  {/* 선택된 파일 목록 */}
                  {proofFiles.length > 0 && (
                    <div className="mt-4 space-y-3">
                      {proofFiles.map((file, index) => {
                        const uploaded =
                          applicationId !== null && index < nextProofIndex

                        return (
                          <div
                            key={`${file.name}-${file.size}-${file.lastModified}`}
                            className="rounded-xl border border-slate-200 bg-white p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="break-all font-semibold text-slate-900">
                                    {file.name}
                                  </p>

                                  {uploaded && (
                                    <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-700">
                                      {t('proof.uploaded')}
                                    </span>
                                  )}
                                </div>

                                <p className="mt-1 text-xs text-slate-500">
                                  {formatFileSize(file.size)}
                                </p>
                              </div>

                              {applicationId === null && (
                                <button
                                  type="button"
                                  disabled={loading}
                                  onClick={() => removeProofFile(index)}
                                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed"
                                >
                                  {t('proof.remove')}
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* 기관 신청 제출 */}
              <button
                type="submit"
                disabled={loading || proofFiles.length === 0}
                className={`${SUBMIT_BUTTON_CLASS} disabled:cursor-not-allowed`}
              >
                {loading
                  ? applicationId === null
                    ? previousRejectedApplication
                      ? t('actions.resubmitting')
                      : t('actions.submitting')
                    : t('actions.uploading', {
                        uploaded: uploadedFileCount,

                        total: proofFiles.length,
                      })
                  : applicationId === null
                    ? previousRejectedApplication
                      ? t('actions.resubmit', {
                          count: proofFiles.length,
                        })
                      : t('actions.submit', {
                          count: proofFiles.length,
                        })
                    : t('actions.continueUpload')}
              </button>
            </form>
          )}

          {/* 5단계: 신청 완료 */}
          {step === 5 && (
            <div className="mt-10 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl">
                ✓
              </div>

              <h2 className="mt-5 text-2xl font-bold text-slate-900">
                {previousRejectedApplication
                  ? t('success.resubmitted')
                  : t('success.submitted')}
              </h2>

              <p className="mt-3 leading-7 text-slate-600">
                {t.rich('success.description', {
                  count: proofFiles.length,

                  strong: (chunks) => <strong>{chunks}</strong>,
                })}
              </p>

              {applicationId !== null && (
                <p className="mt-3 text-sm font-semibold text-slate-500">
                  {t('success.applicationNumber', {
                    id: applicationId,
                  })}
                </p>
              )}

              <div className="mt-6 rounded-xl bg-amber-50 p-4 text-left">
                <p className="font-bold text-amber-900">
                  {t('success.roleTitle')}
                </p>

                <p className="mt-2 text-sm leading-6 text-amber-800">
                  {t('success.roleDescription')}
                </p>
              </div>

              <button
                type="button"
                onClick={() => router.push('/my')}
                className="mt-7 w-full rounded-xl bg-sky-600 px-4 py-3 font-bold text-white hover:bg-sky-700"
              >
                {t('actions.checkStatus')}
              </button>
            </div>
          )}

          {/* 성공 메시지 */}
          {message && step !== 5 && (
            <div
              role="status"
              className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700"
            >
              {translateMessage(message)}
            </div>
          )}

          {/* 오류 메시지 */}
          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
            >
              <p>{translateMessage(error)}</p>

              {errorDetail && (
                <p className="mt-2">{translateMessage(errorDetail)}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
