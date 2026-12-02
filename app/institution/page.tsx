'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'

import { API_BASE_URL } from '../lib/api'

type User = {
  id: number
  email: string
  nickname: string | null
  role: 'USER' | 'INSTITUTION' | 'ADMIN'
  status: string
  institutionId: number | null
}

type InstitutionApplication = {
  id: number
  institutionName: string
  representativeName: string
  contactEmail: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
}

/*
 * 기관 관리 페이지 오류 번역 키
 */
type InstitutionError =
  | 'accountFailed'
  | 'institutionOnly'
  | 'institutionNotLinked'
  | 'institutionLoadFailed'
  | 'loadError'
  | ''

export default function InstitutionPage() {
  const t = useTranslations('InstitutionDashboard')

  const router = useRouter()

  const [user, setUser] = useState<User | null>(null)

  /*
   * 기관이 실제로 등록한 기관명만 저장한다.
   *
   * 기본 기관명은 번역된 문자열로 저장하지 않고
   * 화면에서 현재 언어에 맞게 표시한다.
   */
  const [institutionName, setInstitutionName] = useState('')

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState<InstitutionError>('')

  useEffect(() => {
    async function loadInstitutionPage() {
      const accessToken = sessionStorage.getItem('accessToken')

      if (!accessToken) {
        router.replace('/login')

        return
      }

      try {
        const headers = {
          Authorization: `Bearer ${accessToken}`,
        }

        /*
         * 현재 로그인 계정 확인
         */
        const meResponse = await fetch(`${API_BASE_URL}/auth/me`, {
          headers,
        })

        /*
         * 로그인 세션 만료 처리
         */
        if (meResponse.status === 401) {
          sessionStorage.removeItem('accessToken')

          sessionStorage.removeItem('user')

          router.replace('/login')

          return
        }

        if (!meResponse.ok) {
          console.error('Institution account load failed:', meResponse.status)

          setError('accountFailed')

          return
        }

        const meData = await meResponse.json()

        const currentUser: User = meData.user ?? meData

        /*
         * 기관 계정 접근 권한 확인
         */
        if (currentUser.role !== 'INSTITUTION') {
          setError('institutionOnly')

          return
        }

        /*
         * 현재 계정에 연결된 기관 확인
         */
        if (currentUser.institutionId === null) {
          setError('institutionNotLinked')

          return
        }

        setUser(currentUser)

        sessionStorage.setItem('user', JSON.stringify(currentUser))

        /*
         * 승인된 기관 신청에서 기관명 확인
         */
        const applicationResponse = await fetch(
          `${API_BASE_URL}/institution-applications/me`,
          {
            headers,
          },
        )

        if (!applicationResponse.ok) {
          console.error(
            'Institution information load failed:',
            applicationResponse.status,
          )

          setError('institutionLoadFailed')

          return
        }

        const applicationData = await applicationResponse.json()

        if (Array.isArray(applicationData)) {
          /*
           * 승인된 신청만 필터링한 후
           * 최신 승인 신청을 선택한다.
           */
          const approvedApplications = applicationData
            .filter(
              (application: InstitutionApplication) =>
                application.status === 'APPROVED',
            )
            .sort(
              (a: InstitutionApplication, b: InstitutionApplication) =>
                b.id - a.id,
            )

          if (approvedApplications.length > 0) {
            /*
             * 기관이 직접 입력한 기관명 원본 유지
             */
            setInstitutionName(approvedApplications[0].institutionName)
          } else {
            /*
             * 승인 기관명이 없으면
             * 화면에서 기본 번역 문구를 사용한다.
             */
            setInstitutionName('')
          }
        }
      } catch (err) {
        /*
         * 실제 오류는 개발자 콘솔에서 확인하고
         * 사용자에게는 현재 언어의 오류를 표시한다.
         */
        console.error('Institution page load error:', err)

        setError('loadError')
      } finally {
        setLoading(false)
      }
    }

    void loadInstitutionPage()
  }, [router])

  /*
   * 기관 관리 정보 로딩
   */
  if (loading) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <p role="status" className="font-semibold text-slate-500">
          {t('loading')}
        </p>
      </main>
    )
  }

  /*
   * 기관 관리 페이지 접근 오류
   */
  if (error) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-20">
        <div
          role="alert"
          className="w-full max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-bold text-slate-900">
            {t('accessDenied')}
          </h1>

          <p className="mt-3 text-red-600">{t(`errors.${error}`)}</p>

          <Link href="/" className="mt-6 inline-block font-bold text-sky-600">
            <span aria-hidden="true">← </span>

            {t('backHome')}
          </Link>
        </div>
      </main>
    )
  }

  if (!user) {
    return null
  }

  return (
    <main className="flex flex-1 justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-5xl">
        {/* 제목 */}
        <div>
          <p className="text-sm font-bold tracking-widest text-violet-600">
            TRIP QUEST KOREA
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {t('title')}
          </h1>

          <p className="mt-2 text-slate-600">{t('description')}</p>
        </div>

        {/* 기관 정보 */}
        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-500">
                {t('institution.label')}
              </p>

              {/* 기관이 직접 입력한 기관명 */}
              <h2 className="mt-1 text-2xl font-bold text-slate-900">
                {institutionName || t('institution.defaultName')}
              </h2>

              {/* 언어별 사용자 이름 및 호칭 */}
              <p className="mt-3 text-sm font-semibold text-slate-700">
                {t('institution.userName', {
                  name: user.nickname ?? user.email,
                })}
              </p>

              {/* 사용자 이메일 원본 */}
              <p className="mt-1 text-sm text-slate-500">{user.email}</p>
            </div>

            <span className="rounded-full bg-violet-100 px-4 py-2 text-sm font-bold text-violet-700">
              {t('institution.account')}
            </span>
          </div>
        </section>

        {/* 기관 운영 */}
        <section className="mt-8">
          <h2 className="text-xl font-bold text-slate-900">
            {t('operations.title')}
          </h2>

          <div className="mt-5 grid gap-5 md:grid-cols-2">
            {/* Challenge 관리 */}
            <Link
              href="/institution/challenges"
              className="group rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition hover:border-sky-300 hover:bg-sky-50"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-100 text-2xl">
                🗺️
              </div>

              <h3 className="mt-5 text-xl font-bold text-slate-900 group-hover:text-sky-700">
                {t('operations.challenges.title')}
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                {t('operations.challenges.description')}
              </p>

              <p className="mt-6 font-bold text-sky-600">
                {t('operations.challenges.action')}

                <span aria-hidden="true"> →</span>
              </p>
            </Link>

            {/* My */}
            <Link
              href="/my"
              className="group rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-2xl">
                👤
              </div>

              <h3 className="mt-5 text-xl font-bold text-slate-900">
                {t('operations.myAccount.title')}
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                {t('operations.myAccount.description')}
              </p>

              <p className="mt-6 font-bold text-slate-700">
                {t('operations.myAccount.action')}

                <span aria-hidden="true"> →</span>
              </p>
            </Link>
          </div>
        </section>
      </div>
    </main>
  )
}
