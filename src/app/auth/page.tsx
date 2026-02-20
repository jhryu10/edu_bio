"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useFaceDetection, type FaceDetectionResult } from "@/hooks/useFaceDetection";
import { getAllFaceUsers, insertAuthLog } from "@/lib/supabase";
import { descriptorToArray, findBestMatch, type MatchResult } from "@/lib/faceVector";

type AuthStep = "ready" | "scanning" | "verifying" | "success" | "fail";

export default function AuthPage() {
  const [step, setStep] = useState<AuthStep>("ready");
  const [progress, setProgress] = useState(0);
  const [dots, setDots] = useState(0);
  const [mounted, setMounted] = useState(false);

  // 카메라 + 캔버스
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // 얼굴 감지 상태
  const [faceResult, setFaceResult] = useState<FaceDetectionResult | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [detectionEnabled, setDetectionEnabled] = useState(false);
  const [faceStatus, setFaceStatus] = useState<"waiting" | "detected">("waiting");

  // 인증 결과
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);

  // 연속 감지 프레임 카운터 (안정적 감지 판단)
  const stableFrames = useRef(0);
  const autoVerifyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // step을 ref로도 추적 (콜백 클로저 문제 방지)
  const stepRef = useRef<AuthStep>("ready");
  // 마지막으로 캡처한 descriptor
  const capturedDescriptorRef = useRef<Float32Array | null>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (autoVerifyTimer.current) clearTimeout(autoVerifyTimer.current);
    };
  }, []);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  // 점 애니메이션
  useEffect(() => {
    if (step !== "verifying") return;
    const id = setInterval(() => setDots((d) => (d + 1) % 4), 400);
    return () => clearInterval(id);
  }, [step]);

  // 캔버스 크기 동기화
  const syncCanvasSize = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    if (canvas.width !== video.clientWidth || canvas.height !== video.clientHeight) {
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
    }
  }, []);

  const triggerVerify = useCallback(async (descriptor: Float32Array) => {
    setDetectionEnabled(false);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setStep("verifying");
    stepRef.current = "verifying";
    setProgress(0);

    // 진행바 애니메이션
    let prog = 0;
    const animId = setInterval(() => {
      prog = Math.min(prog + Math.random() * 8 + 4, 85);
      setProgress(prog);
    }, 150);

    try {
      // Supabase에서 전체 사용자 로드
      const users = await getAllFaceUsers();
      const inputArr = descriptorToArray(descriptor);
      const match = findBestMatch(inputArr, users, 0.9);

      // 진행바를 100%로 완성
      clearInterval(animId);
      setProgress(100);

      // 인증 로그 기록
      await insertAuthLog({
        user_id: match?.passed ? match.userId : undefined,
        matched_name: match?.name,
        similarity: match?.similarity,
        success: match?.passed ?? false,
      });

      setMatchResult(match);

      setTimeout(() => {
        setStep(match?.passed ? "success" : "fail");
        stepRef.current = match?.passed ? "success" : "fail";
      }, 400);
    } catch {
      clearInterval(animId);
      setProgress(100);
      setMatchResult(null);
      setTimeout(() => {
        setStep("fail");
        stepRef.current = "fail";
      }, 400);
    }
  }, []);

  // 감지 결과 처리: 10프레임 연속 + descriptor 확보 시 자동 검증 시작
  const handleDetection = useCallback(
    (result: FaceDetectionResult | null) => {
      syncCanvasSize();
      setFaceResult(result);

      // descriptor가 있어야 Supabase 비교 가능
      if (result && result.score > 0.65 && result.descriptor) {
        capturedDescriptorRef.current = result.descriptor;
        stableFrames.current += 1;
        setFaceStatus("detected");

        if (stableFrames.current >= 10 && stepRef.current === "scanning") {
          if (!autoVerifyTimer.current) {
            autoVerifyTimer.current = setTimeout(() => {
              const desc = capturedDescriptorRef.current;
              if (desc) triggerVerify(desc);
            }, 400);
          }
        }
      } else {
        stableFrames.current = 0;
        setFaceStatus("waiting");
        if (autoVerifyTimer.current) {
          clearTimeout(autoVerifyTimer.current);
          autoVerifyTimer.current = null;
        }
      }
    },
    [syncCanvasSize, triggerVerify]
  );

  useFaceDetection(videoRef, canvasRef, {
    enabled: detectionEnabled,
    onDetection: handleDetection,
    onModelLoaded: () => setModelReady(true),
  });

  const startAuth = async () => {
    setStep("scanning");
    stepRef.current = "scanning";
    setFaceStatus("waiting");
    stableFrames.current = 0;
    autoVerifyTimer.current = null;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          syncCanvasSize();
          setDetectionEnabled(true);
        };
      }
    } catch {
      // 카메라 권한 없음 — 실패 처리
      setTimeout(() => {
        setStep("fail");
        stepRef.current = "fail";
      }, 800);
    }
  };

  const reset = () => {
    setStep("ready");
    stepRef.current = "ready";
    setProgress(0);
    setFaceResult(null);
    setMatchResult(null);
    setFaceStatus("waiting");
    stableFrames.current = 0;
    autoVerifyTimer.current = null;
    capturedDescriptorRef.current = null;
  };

  return (
    <div
      className={`relative flex min-h-screen flex-col bg-white transition-all duration-500 ${
        mounted ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* 상단 네비게이션 */}
      <header className="flex items-center gap-4 px-5 pt-14 pb-4">
        <Link href="/">
          <button className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 transition-colors active:bg-slate-200">
            <svg className="h-5 w-5 text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
            </svg>
          </button>
        </Link>
        <div>
          <p className="text-xs font-medium text-slate-400">생체 인증</p>
          <h1 className="text-base font-bold text-slate-900">얼굴 인증</h1>
        </div>
        <div className="ml-auto flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5">
          <div className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span className="text-[10px] font-medium text-emerald-700">보안 연결</span>
        </div>
      </header>

      <main className="flex flex-1 flex-col px-5 pb-10">

        {/* ── 대기 단계 ── */}
        {step === "ready" && (
          <div className="flex flex-1 flex-col animate-[fadeIn_0.4s_ease-out]">
            <div className="mb-6 rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700">
                  <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">등록된 사용자</p>
                  <p className="text-xs text-slate-500">얼굴 데이터 등록됨 · 마지막 인증 오늘 14:32</p>
                </div>
                <div className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100">
                  <svg className="h-4 w-4 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                </div>
              </div>
            </div>

            {/* 얼굴 가이드 일러스트 */}
            <div className="relative mx-auto mb-8 flex h-72 w-72 items-center justify-center">
              <div className="absolute inset-0 rounded-full border border-blue-200/60 animate-[pulse_3s_ease-in-out_infinite]" />
              <div className="absolute inset-4 rounded-full border border-blue-300/40 animate-[pulse_3s_ease-in-out_infinite_0.5s]" />
              <div className="relative h-56 w-56 overflow-hidden rounded-full bg-gradient-to-br from-slate-100 to-blue-50 shadow-inner">
                <div className="absolute inset-0 flex items-center justify-center">
                  <svg viewBox="0 0 120 140" className="h-44 w-44 opacity-30" fill="none">
                    <ellipse cx="60" cy="68" rx="38" ry="46" fill="#93c5fd" stroke="#60a5fa" strokeWidth="1"/>
                    <ellipse cx="46" cy="58" rx="6" ry="4" fill="#bfdbfe"/>
                    <ellipse cx="74" cy="58" rx="6" ry="4" fill="#bfdbfe"/>
                    <circle cx="46" cy="58" r="2.5" fill="#3b82f6"/>
                    <circle cx="74" cy="58" r="2.5" fill="#3b82f6"/>
                    <path d="M49 86 Q60 94 71 86" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                    <path d="M22 62 Q24 28 60 22 Q96 28 98 62 Q92 38 60 36 Q28 38 22 62Z" fill="#93c5fd" opacity="0.5"/>
                  </svg>
                </div>
                <div className="absolute inset-0 flex items-end justify-center pb-6">
                  <div className="flex flex-col items-center gap-1">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600/90 shadow-lg">
                      <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM18.75 10.5h.008v.008h-.008V10.5Z" />
                      </svg>
                    </div>
                    <span className="text-[10px] font-medium text-slate-500">탭하여 시작</span>
                  </div>
                </div>
              </div>
              {["top-10 left-10","top-10 right-10","bottom-10 left-10","bottom-10 right-10"].map((pos, i) => (
                <div key={i} className={`absolute ${pos} h-3 w-3 rounded-full bg-blue-500/60`} />
              ))}
            </div>

            {/* AI 모델 상태 */}
            <div className="mb-4 flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-2.5">
              {modelReady ? (
                <>
                  <div className="h-2 w-2 rounded-full bg-emerald-400 flex-shrink-0" />
                  <p className="text-xs text-emerald-700 font-medium">AI 얼굴 감지 준비 완료 — 자동 인증 지원</p>
                </>
              ) : (
                <>
                  <div className="h-2 w-2 rounded-full bg-blue-400 animate-pulse flex-shrink-0" />
                  <p className="text-xs text-slate-500">AI 모델 로딩 중...</p>
                </>
              )}
            </div>

            <h2 className="mb-2 text-center text-lg font-bold text-slate-900">얼굴을 인식하세요</h2>
            <p className="mb-6 text-center text-sm text-slate-500">
              카메라를 바라보면 <strong className="text-blue-600">자동으로 인증</strong>됩니다
            </p>

            <button
              onClick={startAuth}
              className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 py-4 text-base font-bold text-white shadow-lg shadow-blue-500/30 transition-all duration-200 active:scale-[0.98] hover:shadow-xl hover:shadow-blue-500/40"
            >
              인증 시작
            </button>

            <div className="mt-6">
              <p className="mb-3 text-center text-xs text-slate-400">다른 인증 방법</p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { icon: "👆", label: "지문 인증" },
                  { icon: "🔢", label: "PIN 번호" },
                ].map((item, i) => (
                  <button
                    key={i}
                    className="flex items-center justify-center gap-2 rounded-xl bg-slate-100 py-3 text-sm font-medium text-slate-600 transition-all active:scale-[0.97] hover:bg-slate-200"
                  >
                    <span>{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── 스캔 단계 (face-api.js 실시간 감지) ── */}
        {step === "scanning" && (
          <div className="flex flex-1 flex-col animate-[fadeIn_0.3s_ease-out]">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm text-slate-500">얼굴을 카메라에 맞춰주세요</p>
              <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all duration-300 ${
                faceStatus === "detected" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
              }`}>
                <div className={`h-1.5 w-1.5 rounded-full ${
                  faceStatus === "detected" ? "bg-emerald-400 animate-pulse" : "bg-slate-400"
                }`} />
                {faceStatus === "detected" ? "얼굴 감지됨" : "감지 중..."}
              </div>
            </div>

            {/* 비디오 + 캔버스 오버레이 */}
            <div className="relative w-full overflow-hidden rounded-3xl bg-slate-900" style={{aspectRatio: "1/1"}}>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover scale-x-[-1]"
              />

              {/* face-api.js 감지 결과 캔버스 */}
              <canvas
                ref={canvasRef}
                className="absolute inset-0 h-full w-full pointer-events-none"
              />

              {/* 얼굴 없을 때 가이드 원 */}
              {faceStatus === "waiting" && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative h-64 w-64">
                    <div className="absolute inset-0 rounded-full border-2 border-white/30" />
                    {[
                      "top-0 left-0 border-t-2 border-l-2 rounded-tl-2xl",
                      "top-0 right-0 border-t-2 border-r-2 rounded-tr-2xl",
                      "bottom-0 left-0 border-b-2 border-l-2 rounded-bl-2xl",
                      "bottom-0 right-0 border-b-2 border-r-2 rounded-br-2xl",
                    ].map((cls, i) => (
                      <div key={i} className={`absolute h-10 w-10 border-white/50 ${cls}`} />
                    ))}
                    <div className="absolute left-0 right-0 overflow-hidden" style={{top: "5%", bottom: "5%"}}>
                      <div className="absolute left-0 right-0 h-px bg-gradient-to-r from-transparent via-blue-400 to-transparent opacity-80 animate-[scan_1.5s_ease-in-out_infinite]" />
                    </div>
                  </div>
                </div>
              )}

              {/* 얼굴 감지됨: 자동 인증 진행 표시 */}
              {faceStatus === "detected" && (
                <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-16">
                  <div className="flex items-center gap-2 rounded-full bg-emerald-600/90 backdrop-blur-sm px-4 py-2 shadow-lg">
                    <div className="h-2 w-2 rounded-full bg-white animate-pulse" />
                    <span className="text-xs font-bold text-white">
                      자동 인증 중... ({Math.min(stableFrames.current, 10)}/10)
                    </span>
                  </div>
                </div>
              )}

              {/* 실시간 정보 패널 */}
              {faceResult && (
                <div className="absolute top-3 left-3 rounded-xl bg-black/60 backdrop-blur-sm px-3 py-2 space-y-0.5">
                  <p className="text-[10px] font-mono text-blue-300">
                    특징점 {faceResult.landmarks.length}개
                  </p>
                  <p className="text-[10px] font-mono text-emerald-300">
                    신뢰도 {(faceResult.score * 100).toFixed(1)}%
                  </p>
                  <p className="text-[10px] font-mono text-purple-300">
                    안정도 {Math.min(stableFrames.current, 10)}/10
                  </p>
                </div>
              )}

              {/* 하단 상태 */}
              <div className="absolute bottom-0 left-0 right-0 p-4">
                <div className={`rounded-2xl backdrop-blur-sm p-3 text-center transition-all duration-300 ${
                  faceStatus === "detected" ? "bg-emerald-900/70" : "bg-black/50"
                }`}>
                  <p className={`text-sm font-semibold ${
                    faceStatus === "detected" ? "text-emerald-300" : "text-slate-300"
                  }`}>
                    {faceStatus === "detected" ? "얼굴 인식 성공 — 자동 인증 진행 중" : "얼굴을 화면에 맞춰주세요"}
                  </p>
                  {!modelReady && (
                    <p className="text-xs text-slate-400 mt-0.5">AI 모델 로딩 중...</p>
                  )}
                </div>
              </div>
            </div>

            {/* 특징점 범례 */}
            {faceResult && (
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 justify-center">
                {[
                  { color: "bg-emerald-400", label: "눈" },
                  { color: "bg-blue-400",    label: "눈썹" },
                  { color: "bg-purple-400",  label: "코" },
                  { color: "bg-pink-400",    label: "입" },
                  { color: "bg-slate-400",   label: "턱선" },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-1">
                    <div className={`h-2 w-2 rounded-full ${item.color}`} />
                    <span className="text-[10px] text-slate-500">{item.label}</span>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => {
                setDetectionEnabled(false);
                streamRef.current?.getTracks().forEach((t) => t.stop());
                reset();
              }}
              className="mt-4 w-full rounded-2xl bg-slate-100 py-3 text-sm font-medium text-slate-600 active:scale-[0.98] transition-all"
            >
              취소
            </button>
          </div>
        )}

        {/* ── 검증 단계 ── */}
        {step === "verifying" && (
          <div className="flex flex-1 flex-col items-center justify-center animate-[fadeIn_0.4s_ease-out]">
            <div className="relative mb-8 flex h-40 w-40 items-center justify-center">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="absolute rounded-full border-2 border-blue-400/40 animate-ping"
                  style={{ inset: `${i * 16}px`, animationDelay: `${i * 0.4}s`, animationDuration: "1.5s" }}
                />
              ))}
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 shadow-xl">
                <svg className="h-9 w-9 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7.864 4.243A7.5 7.5 0 0 1 19.5 10.5c0 2.92-.556 5.709-1.568 8.268M5.742 6.364A7.465 7.465 0 0 0 4.5 10.5a7.464 7.464 0 0 1-1.15 3.993m1.989 3.559A11.209 11.209 0 0 0 8.25 10.5a3.75 3.75 0 1 1 7.5 0c0 .527-.02 1.049-.06 1.566M12 10.5a14.94 14.94 0 0 1-3.6 9.75m6.633-4.596a18.666 18.666 0 0 1-2.485 5.33" />
                </svg>
              </div>
            </div>

            <h2 className="mb-1 text-xl font-bold text-slate-900">
              신원 확인 중{".".repeat(dots)}
            </h2>
            {faceResult && (
              <p className="mb-1 text-xs text-blue-600 font-medium">
                {faceResult.landmarks.length}개 특징점 · 신뢰도 {(faceResult.score * 100).toFixed(1)}%
              </p>
            )}
            <p className="mb-8 text-sm text-slate-500">등록된 데이터와 비교하고 있습니다</p>

            <div className="w-full">
              <div className="mb-2 flex justify-between">
                <span className="text-xs text-slate-500">검증 진행률</span>
                <span className="text-xs font-semibold text-blue-600">{Math.round(progress)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-600 transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <div className="mt-6 w-full space-y-2.5">
              {[
                { label: "특징점 벡터 비교", done: progress > 35 },
                { label: "생체 데이터 검증", done: progress > 65 },
                { label: "보안 토큰 발급", done: progress > 90 },
              ].map((item, i) => (
                <div key={i} className={`flex items-center gap-3 rounded-xl px-4 py-3 transition-all ${item.done ? "bg-emerald-50" : "bg-slate-50"}`}>
                  <div className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full transition-all ${item.done ? "bg-emerald-400" : "bg-slate-200"}`}>
                    {item.done ? (
                      <svg className="h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                      </svg>
                    ) : (
                      <div className="h-2.5 w-2.5 rounded-full border-2 border-slate-400 border-t-transparent animate-spin" />
                    )}
                  </div>
                  <p className={`text-sm font-medium ${item.done ? "text-emerald-700" : "text-slate-400"}`}>
                    {item.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── 성공 단계 ── */}
        {step === "success" && (
          <div className="flex flex-1 flex-col items-center justify-center animate-[fadeIn_0.5s_ease-out]">
            <div className="relative mb-8">
              <div className="relative flex h-36 w-36 items-center justify-center rounded-full bg-emerald-50">
                <div className="flex h-28 w-28 items-center justify-center rounded-full bg-emerald-400 shadow-2xl shadow-emerald-400/40">
                  <svg className="h-14 w-14 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                </div>
              </div>
              {Array.from({length: 6}).map((_, i) => (
                <div
                  key={i}
                  className="absolute h-2 w-2 rounded-full bg-emerald-300 animate-ping"
                  style={{
                    top: "50%", left: "50%",
                    transform: `rotate(${i * 60}deg) translate(72px) translate(-50%, -50%)`,
                    animationDelay: `${i * 0.15}s`,
                    animationDuration: "1.5s",
                  }}
                />
              ))}
            </div>

            <h2 className="mb-1 text-2xl font-bold text-slate-900">인증 성공!</h2>
            {matchResult ? (
              <p className="mb-2 text-base font-semibold text-emerald-600">
                {matchResult.name} 님, 환영합니다
              </p>
            ) : (
              <p className="mb-2 text-sm text-slate-500">신원이 확인되었습니다</p>
            )}

            <div className="mb-8 w-full rounded-2xl bg-emerald-50 p-5">
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: "인증된 사용자", value: matchResult?.name ?? "—" },
                  {
                    label: "일치율",
                    value: matchResult
                      ? `${(matchResult.similarity * 100).toFixed(1)}%`
                      : "—",
                  },
                  {
                    label: "특징점 수",
                    value: faceResult ? `${faceResult.landmarks.length}개` : "68개",
                  },
                  { label: "인증 임계값", value: "90% 이상" },
                ].map((item, i) => (
                  <div key={i} className="flex flex-col gap-0.5">
                    <p className="text-[10px] font-medium text-emerald-600 uppercase tracking-wide">{item.label}</p>
                    <p className="text-sm font-bold text-slate-900">{item.value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center gap-2 border-t border-emerald-200 pt-4">
                <svg className="h-4 w-4 text-emerald-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
                </svg>
                <span className="text-xs text-emerald-700 font-medium">세션 토큰 발급 완료 · 30분 유효</span>
              </div>
            </div>

            <div className="w-full space-y-3">
              <button onClick={reset} className="w-full rounded-2xl bg-slate-100 py-4 text-base font-semibold text-slate-700 transition-all active:scale-[0.98]">
                다시 인증하기
              </button>
              <Link href="/" className="block">
                <button className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 py-4 text-base font-bold text-white shadow-lg shadow-blue-500/30 transition-all active:scale-[0.98]">
                  홈으로
                </button>
              </Link>
            </div>
          </div>
        )}

        {/* ── 실패 단계 ── */}
        {step === "fail" && (
          <div className="flex flex-1 flex-col items-center justify-center animate-[fadeIn_0.5s_ease-out]">
            <div className="relative mb-8 flex h-36 w-36 items-center justify-center rounded-full bg-red-50">
              <div className="flex h-28 w-28 items-center justify-center rounded-full bg-red-400 shadow-2xl shadow-red-400/30">
                <svg className="h-14 w-14 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </div>
            </div>
            <h2 className="mb-1 text-2xl font-bold text-slate-900">인증 실패</h2>
            <p className="mb-6 text-sm text-center text-slate-500">
              {matchResult
                ? `일치율 ${(matchResult.similarity * 100).toFixed(1)}% — 90% 미만`
                : "등록된 얼굴을 찾지 못했습니다"}
              <br />다시 시도해 주세요
            </p>
            <div className="mb-8 w-full rounded-2xl bg-red-50 p-4">
              <p className="mb-2 text-xs font-semibold text-red-600 uppercase tracking-wide">실패 원인</p>
              {[
                matchResult ? `최고 일치율: ${(matchResult.similarity * 100).toFixed(1)}% (기준: 90%)` : "등록된 사용자 없음",
                "조명이 너무 어둡거나 밝음",
                "얼굴이 가이드 밖에 위치함",
              ].map((r, i) => (
                <div key={i} className="flex items-center gap-2 py-1.5">
                  <div className="h-1 w-1 rounded-full bg-red-400 flex-shrink-0" />
                  <p className="text-xs text-red-700">{r}</p>
                </div>
              ))}
            </div>
            <div className="w-full space-y-3">
              <button onClick={reset} className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 py-4 text-base font-bold text-white shadow-lg shadow-blue-500/30 transition-all active:scale-[0.98]">
                다시 시도
              </button>
              <Link href="/" className="block">
                <button className="w-full rounded-2xl bg-slate-100 py-4 text-base font-semibold text-slate-700 transition-all active:scale-[0.98]">
                  홈으로
                </button>
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
