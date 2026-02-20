"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { getRecentAuthLogs, AuthLog } from "@/lib/supabase";

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [authLogs, setAuthLogs] = useState<AuthLog[]>([]);

  useEffect(() => {
    setMounted(true);
    getRecentAuthLogs(3).then(setAuthLogs).catch(console.error);
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-white">
      {/* 상단 그라디언트 배경 */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-blue-600/10 blur-3xl" />
        <div className="absolute -top-16 right-0 h-64 w-64 rounded-full bg-indigo-500/10 blur-2xl" />
        <div className="absolute top-1/3 -right-16 h-48 w-48 rounded-full bg-blue-400/8 blur-2xl" />
      </div>

      {/* 상태바 영역 */}
      <div className="relative z-10 flex items-center justify-between px-6 pt-14 pb-2">
        <span className="text-xs font-medium text-slate-400 tracking-wider">BioAuth</span>
        <div className="flex items-center gap-1.5">
          <div className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span className="text-xs text-slate-400">보안 연결됨</span>
        </div>
      </div>

      {/* 메인 콘텐츠 */}
      <main
        className={`relative z-10 flex flex-1 flex-col px-6 pb-10 transition-all duration-700 ${
          mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
        }`}
      >
        {/* 헤더 영역 */}
        <div className="mt-8 mb-10">
          {/* 로고 아이콘 */}
          <div className="mb-6 flex justify-center">
            <div className="relative">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-700 shadow-lg shadow-blue-500/30">
                <svg
                  className="h-10 w-10 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
                  />
                </svg>
              </div>
              {/* 뱃지 */}
              <div className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400 shadow-md">
                <svg className="h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
              </div>
            </div>
          </div>

          <div className="text-center">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              안녕하세요
            </h1>
            <p className="mt-1.5 text-base font-semibold text-blue-600">
              BioAuth 얼굴 인증 서비스
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-500">
              AI 기반 얼굴 인식으로<br />
              빠르고 안전하게 본인을 인증하세요
            </p>
          </div>
        </div>

        {/* 보안 지표 카드 */}
        <div className="mb-8 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 p-5 shadow-lg shadow-blue-500/20">
          <div className="grid grid-cols-3 divide-x divide-white/20">
            <div className="flex flex-col items-center gap-1 pr-4">
              <span className="text-xl font-bold text-white">99.9%</span>
              <span className="text-center text-[10px] font-medium text-blue-200">인식 정확도</span>
            </div>
            <div className="flex flex-col items-center gap-1 px-4">
              <span className="text-xl font-bold text-white">0.3s</span>
              <span className="text-center text-[10px] font-medium text-blue-200">평균 인증 시간</span>
            </div>
            <div className="flex flex-col items-center gap-1 pl-4">
              <span className="text-xl font-bold text-white">AES</span>
              <span className="text-center text-[10px] font-medium text-blue-200">256-bit 암호화</span>
            </div>
          </div>
        </div>

        {/* 메인 버튼 영역 */}
        <div className="space-y-4">
          {/* 얼굴 등록 버튼 */}
          <Link href="/register" className="block">
            <button className="group relative w-full overflow-hidden rounded-2xl border border-blue-100 bg-white p-5 text-left shadow-md shadow-blue-500/8 transition-all duration-200 active:scale-[0.98] hover:shadow-lg hover:shadow-blue-500/12 hover:border-blue-200">
              <div className="flex items-center gap-4">
                {/* 아이콘 */}
                <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-50 to-indigo-100 transition-all duration-200 group-hover:from-blue-100 group-hover:to-indigo-200">
                  <svg
                    className="h-7 w-7 text-blue-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM18.75 10.5h.008v.008h-.008V10.5Z"
                    />
                  </svg>
                </div>

                {/* 텍스트 */}
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-base font-bold text-slate-900">얼굴 등록</p>
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-600">
                      신규
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    처음 사용하시나요? 얼굴을 먼저 등록해 주세요
                  </p>
                </div>

                {/* 화살표 */}
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-600 transition-all duration-200 group-hover:bg-blue-700 group-hover:translate-x-0.5">
                  <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                  </svg>
                </div>
              </div>

              {/* 단계 표시 */}
              <div className="mt-4 flex items-center gap-2">
                <div className="flex gap-1">
                  <span className="h-1 w-6 rounded-full bg-blue-600" />
                  <span className="h-1 w-2 rounded-full bg-slate-200" />
                  <span className="h-1 w-2 rounded-full bg-slate-200" />
                </div>
                <span className="text-[10px] text-slate-400">1단계 / 3단계</span>
              </div>
            </button>
          </Link>

          {/* 인증 시작 버튼 */}
          <Link href="/auth" className="block">
            <button className="group relative w-full overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 p-5 text-left shadow-lg shadow-blue-500/30 transition-all duration-200 active:scale-[0.98] hover:shadow-xl hover:shadow-blue-500/40">
              {/* 배경 패턴 */}
              <div className="absolute inset-0 opacity-10">
                <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/50" />
                <div className="absolute -right-4 -bottom-6 h-20 w-20 rounded-full bg-white/30" />
              </div>

              <div className="relative flex items-center gap-4">
                {/* 아이콘 */}
                <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                  <svg
                    className="h-7 w-7 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M7.864 4.243A7.5 7.5 0 0 1 19.5 10.5c0 2.92-.556 5.709-1.568 8.268M5.742 6.364A7.465 7.465 0 0 0 4.5 10.5a7.464 7.464 0 0 1-1.15 3.993m1.989 3.559A11.209 11.209 0 0 0 8.25 10.5a3.75 3.75 0 1 1 7.5 0c0 .527-.02 1.049-.06 1.566M12 10.5a14.94 14.94 0 0 1-3.6 9.75m6.633-4.596a18.666 18.666 0 0 1-2.485 5.33"
                    />
                  </svg>
                </div>

                {/* 텍스트 */}
                <div className="flex-1">
                  <p className="text-base font-bold text-white">인증 시작</p>
                  <p className="mt-0.5 text-xs text-blue-200">
                    등록된 얼굴로 빠르게 본인 인증
                  </p>
                </div>

                {/* 화살표 */}
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-white/20 transition-all duration-200 group-hover:bg-white/30 group-hover:translate-x-0.5">
                  <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                  </svg>
                </div>
              </div>

              {/* 단계 표시 */}
              <div className="relative mt-4 flex items-center gap-2">
                <div className="flex gap-1">
                  <span className="h-1 w-2 rounded-full bg-white/40" />
                  <span className="h-1 w-2 rounded-full bg-white/40" />
                  <span className="h-1 w-6 rounded-full bg-white" />
                </div>
                <span className="text-[10px] text-blue-200">3단계 / 3단계</span>
              </div>
            </button>
          </Link>
        </div>

        {/* 최근 인증 내역 */}
        <div className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">최근 인증 내역</h2>
            <button className="text-xs font-medium text-blue-600">전체 보기</button>
          </div>

          <div className="space-y-2.5">
            {authLogs.length === 0 ? (
              <div className="flex items-center justify-center rounded-xl bg-slate-50 px-4 py-6">
                <p className="text-xs text-slate-400">인증 내역이 없습니다</p>
              </div>
            ) : (
              authLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3"
                >
                  <div
                    className={`h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                      log.success ? "bg-emerald-100" : "bg-red-100"
                    }`}
                  >
                    {log.success ? (
                      <svg className="h-4 w-4 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                      </svg>
                    ) : (
                      <svg className="h-4 w-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                      </svg>
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="text-xs font-medium text-slate-700">
                      {log.success
                        ? `${log.matched_name ?? "알 수 없음"} 인증 성공`
                        : "얼굴 인증 실패"}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {new Date(log.attempted_at).toLocaleString("ko-KR", {
                        month: "numeric",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <div
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      log.success
                        ? "bg-emerald-50 text-emerald-600"
                        : "bg-red-50 text-red-500"
                    }`}
                  >
                    {log.success ? "성공" : "실패"}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 보안 안내 */}
        <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-slate-400">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
          </svg>
          <span>얼굴 데이터는 기기에만 저장되며 외부로 전송되지 않습니다</span>
        </div>
      </main>

      {/* 하단 홈 인디케이터 */}
      <div className="relative z-10 flex justify-center pb-2 pt-1">
        <div className="h-1 w-32 rounded-full bg-slate-200" />
      </div>
    </div>
  );
}
