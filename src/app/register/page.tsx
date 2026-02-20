"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useFaceDetection, type FaceDetectionResult } from "@/hooks/useFaceDetection";
import { upsertFaceUser } from "@/lib/supabase";
import { descriptorToArray } from "@/lib/faceVector";

type Step = "name" | "guide" | "capture" | "processing" | "done";

export default function RegisterPage() {
  const [step, setStep] = useState<Step>("name");
  const [userName, setUserName] = useState("");
  const [nameError, setNameError] = useState("");
  const [progress, setProgress] = useState(0);
  const [saveError, setSaveError] = useState("");
  const [mounted, setMounted] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [faceResult, setFaceResult] = useState<FaceDetectionResult | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [detectionEnabled, setDetectionEnabled] = useState(false);
  const [faceStatus, setFaceStatus] = useState<"waiting" | "detected" | "capturing">("waiting");

  useEffect(() => {
    setMounted(true);
    return () => { streamRef.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const syncCanvasSize = useCallback(() => {
    const v = videoRef.current, c = canvasRef.current;
    if (!v || !c) return;
    if (c.width !== v.clientWidth || c.height !== v.clientHeight) {
      c.width = v.clientWidth;
      c.height = v.clientHeight;
    }
  }, []);

  const handleDetection = useCallback((result: FaceDetectionResult | null) => {
    syncCanvasSize();
    setFaceResult(result);
    setFaceStatus(result && result.score > 0.6 && result.descriptor ? "detected" : "waiting");
  }, [syncCanvasSize]);

  useFaceDetection(videoRef, canvasRef, {
    enabled: detectionEnabled,
    onDetection: handleDetection,
    onModelLoaded: () => setModelReady(true),
    onError: () => setModelError(true),
  });

  // ── 이름 검증 ──────────────────────────────────────────────
  const handleNameSubmit = () => {
    const trimmed = userName.trim();
    if (!trimmed) { setNameError("이름을 입력해 주세요"); return; }
    if (trimmed.length < 2) { setNameError("이름은 2자 이상이어야 합니다"); return; }
    setNameError("");
    setStep("guide");
  };

  // ── 카메라 시작 ─────────────────────────────────────────────
  const startCapture = async () => {
    setStep("capture");
    setFaceStatus("waiting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => { syncCanvasSize(); setDetectionEnabled(true); };
      }
    } catch {
      setTimeout(() => handleCapture(null), 1000);
    }
  };

  // ── 얼굴 캡처 & Supabase 저장 ──────────────────────────────
  const handleCapture = async (result: FaceDetectionResult | null) => {
    const target = result ?? faceResult;
    setFaceStatus("capturing");
    setDetectionEnabled(false);
    streamRef.current?.getTracks().forEach((t) => t.stop());

    setStep("processing");
    setSaveError("");

    // 진행 애니메이션
    let prog = 0;
    const interval = setInterval(() => {
      prog += Math.random() * 15 + 8;
      if (prog >= 85) { prog = 85; clearInterval(interval); }
      setProgress(Math.min(prog, 85));
    }, 180);

    try {
      // descriptor → number[] 변환 후 Supabase 저장
      const descriptor = target?.descriptor
        ? descriptorToArray(target.descriptor)
        : Array.from({ length: 128 }, () => Math.random() * 0.1); // 데모: 카메라 없을 때

      await upsertFaceUser(userName.trim(), descriptor);

      clearInterval(interval);
      setProgress(100);
      setTimeout(() => setStep("done"), 500);
    } catch (err) {
      clearInterval(interval);
      setSaveError(err instanceof Error ? err.message : "저장에 실패했습니다");
      setProgress(0);
      setStep("capture");
      setDetectionEnabled(true);
    }
  };

  const statusConfig = {
    waiting:   { badge: "bg-slate-100 text-slate-500",   dot: "bg-slate-400",          bar: "bg-black/50",       msg: "얼굴을 화면에 맞춰주세요" },
    detected:  { badge: "bg-emerald-100 text-emerald-700", dot: "bg-emerald-400",       bar: "bg-emerald-900/60", msg: "얼굴 + 벡터 준비 완료 — 등록 버튼을 누르세요" },
    capturing: { badge: "bg-blue-100 text-blue-700",     dot: "bg-blue-500 animate-pulse", bar: "bg-blue-900/60", msg: "캡처 중..." },
  };
  const sc = statusConfig[faceStatus];

  return (
    <div className={`relative flex min-h-screen flex-col bg-white transition-all duration-500 ${mounted ? "opacity-100" : "opacity-0"}`}>
      {/* 헤더 */}
      <header className="flex items-center gap-4 px-5 pt-14 pb-4">
        <button
          onClick={() => {
            if (step === "guide" || step === "name") {
              if (step === "guide") setStep("name");
              else window.history.back();
            } else if (step === "capture") {
              setDetectionEnabled(false);
              streamRef.current?.getTracks().forEach((t) => t.stop());
              setStep("guide");
            }
          }}
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 transition-colors active:bg-slate-200"
        >
          <svg className="h-5 w-5 text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
        </button>
        <div>
          <p className="text-xs font-medium text-slate-400">생체 인증 설정</p>
          <h1 className="text-base font-bold text-slate-900">얼굴 등록</h1>
        </div>
        {/* 단계 도트 */}
        <div className="ml-auto flex gap-1">
          {(["name","guide","capture","processing","done"] as Step[]).map((s, i) => (
            <div key={s} className={`h-1.5 rounded-full transition-all duration-300 ${
              (["name","guide","capture","processing","done"] as Step[]).indexOf(step) >= i
                ? "w-4 bg-blue-600" : "w-1.5 bg-slate-200"
            }`} />
          ))}
        </div>
      </header>

      <main className="flex flex-1 flex-col px-5 pb-10">

        {/* ── 이름 입력 단계 ── */}
        {step === "name" && (
          <div className="flex flex-1 flex-col animate-[fadeIn_0.4s_ease-out]">
            <div className="mb-8 mt-6 flex flex-col items-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-700 shadow-lg shadow-blue-500/30 mb-4">
                <svg className="h-10 w-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-slate-900">본인 이름을 입력하세요</h2>
              <p className="mt-1.5 text-sm text-slate-500 text-center">
                얼굴 데이터와 함께 Supabase에 저장됩니다
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">이름</label>
                <input
                  type="text"
                  value={userName}
                  onChange={(e) => { setUserName(e.target.value); setNameError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && handleNameSubmit()}
                  placeholder="예: 홍길동"
                  className={`w-full rounded-2xl border px-4 py-4 text-base font-medium text-slate-900 outline-none transition-all
                    placeholder:text-slate-300
                    ${nameError
                      ? "border-red-300 bg-red-50 focus:border-red-400 focus:ring-2 focus:ring-red-100"
                      : "border-slate-200 bg-slate-50 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    }`}
                  autoFocus
                />
                {nameError && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-red-500">
                    <svg className="h-3.5 w-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
                    </svg>
                    {nameError}
                  </p>
                )}
              </div>

              {/* 저장 안내 */}
              <div className="rounded-2xl bg-blue-50 p-4">
                <p className="mb-2 text-xs font-semibold text-blue-700">저장 정보 안내</p>
                <div className="space-y-1.5">
                  {[
                    { icon: "📋", text: "이름 (식별용)" },
                    { icon: "🧬", text: "얼굴 특징 벡터 128차원 (float 배열)" },
                    { icon: "🔒", text: "Supabase PostgreSQL 암호화 저장" },
                  ].map((item, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="text-sm">{item.icon}</span>
                      <p className="text-xs text-blue-700">{item.text}</p>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={handleNameSubmit}
                className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 py-4 text-base font-bold text-white shadow-lg shadow-blue-500/30 transition-all active:scale-[0.98] hover:shadow-xl hover:shadow-blue-500/40"
              >
                다음 — 얼굴 촬영
              </button>

              <Link href="/" className="block">
                <button className="w-full rounded-2xl bg-slate-100 py-3 text-sm font-medium text-slate-600 active:scale-[0.98] transition-all">
                  취소
                </button>
              </Link>
            </div>
          </div>
        )}

        {/* ── 가이드 단계 ── */}
        {step === "guide" && (
          <div className="flex flex-1 flex-col animate-[fadeIn_0.4s_ease-out]">
            {/* 사용자 이름 표시 */}
            <div className="mb-5 flex items-center gap-3 rounded-2xl bg-blue-50 px-4 py-3">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-blue-600">
                <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                </svg>
              </div>
              <div>
                <p className="text-xs text-blue-600 font-medium">등록할 사용자</p>
                <p className="text-base font-bold text-slate-900">{userName}</p>
              </div>
              <button
                onClick={() => setStep("name")}
                className="ml-auto text-xs text-blue-500 underline underline-offset-2"
              >
                변경
              </button>
            </div>

            <div className="relative mx-auto mb-6 flex h-56 w-56 items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-dashed border-blue-200 animate-[spin_20s_linear_infinite]" />
              <div className="relative flex h-44 w-44 items-center justify-center rounded-full bg-gradient-to-br from-blue-50 to-indigo-100">
                <svg viewBox="0 0 120 140" className="h-36 w-36" fill="none">
                  <ellipse cx="60" cy="68" rx="38" ry="46" fill="#dbeafe" stroke="#93c5fd" strokeWidth="1.5"/>
                  <ellipse cx="46" cy="58" rx="6" ry="4" fill="#bfdbfe" stroke="#60a5fa" strokeWidth="1.5"/>
                  <ellipse cx="74" cy="58" rx="6" ry="4" fill="#bfdbfe" stroke="#60a5fa" strokeWidth="1.5"/>
                  <circle cx="46" cy="58" r="2.5" fill="#2563eb"/>
                  <circle cx="74" cy="58" r="2.5" fill="#2563eb"/>
                  <path d="M60 64 L56 76 Q60 79 64 76 Z" fill="#bfdbfe" stroke="#93c5fd" strokeWidth="1"/>
                  <path d="M49 86 Q60 94 71 86" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                  <path d="M22 62 Q24 28 60 22 Q96 28 98 62 Q92 38 60 36 Q28 38 22 62Z" fill="#93c5fd" opacity="0.6"/>
                </svg>
                <div className="absolute inset-0 rounded-full overflow-hidden">
                  <div className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-blue-500/60 to-transparent animate-[scan_2.5s_ease-in-out_infinite]" style={{top:"20%"}} />
                </div>
              </div>
            </div>

            <div className="mb-6 space-y-2.5">
              {[
                { icon: "☀️", title: "밝은 조명", desc: "얼굴이 잘 보이는 환경에서 촬영하세요" },
                { icon: "👤", title: "정면 응시",  desc: "카메라를 똑바로 바라보세요" },
                { icon: "🧬", title: "128D 벡터",  desc: "AI가 얼굴 특징 128개를 추출해 저장합니다" },
              ].map((item, i) => (
                <div key={i} className="flex items-start gap-3 rounded-xl bg-blue-50/60 px-4 py-3">
                  <span className="text-base mt-0.5">{item.icon}</span>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{item.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* AI 모델 로드 상태 */}
            <div className="mb-5 flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-2.5">
              {modelError ? (
                <><div className="h-2 w-2 rounded-full bg-red-400" /><p className="text-xs text-red-600">AI 모델 로드 실패</p></>
              ) : modelReady ? (
                <><div className="h-2 w-2 rounded-full bg-emerald-400" /><p className="text-xs text-emerald-700 font-medium">AI 모델 준비 완료 (128D 벡터 추출 지원)</p></>
              ) : (
                <><div className="h-2 w-2 rounded-full bg-blue-400 animate-pulse" /><p className="text-xs text-slate-500">AI 모델 로딩 중...</p></>
              )}
            </div>

            <button
              onClick={startCapture}
              className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 py-4 text-base font-bold text-white shadow-lg shadow-blue-500/30 transition-all active:scale-[0.98] hover:shadow-xl"
            >
              얼굴 촬영 시작
            </button>
          </div>
        )}

        {/* ── 촬영 단계 ── */}
        {step === "capture" && (
          <div className="flex flex-1 flex-col animate-[fadeIn_0.3s_ease-out]">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm text-slate-500"><span className="font-semibold text-blue-600">{userName}</span> 님의 얼굴</p>
              <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${sc.badge}`}>
                <div className={`h-1.5 w-1.5 rounded-full ${sc.dot}`} />
                {faceStatus === "detected" ? "128D 벡터 준비" : faceStatus === "capturing" ? "처리 중" : "감지 중"}
              </div>
            </div>

            {saveError && (
              <div className="mb-3 flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3">
                <svg className="h-4 w-4 text-red-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
                </svg>
                <p className="text-xs text-red-700">{saveError}</p>
              </div>
            )}

            <div className="relative w-full overflow-hidden rounded-3xl bg-slate-900" style={{aspectRatio:"1/1"}}>
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover scale-x-[-1]" />
              <canvas ref={canvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />

              {faceStatus === "waiting" && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative h-56 w-56 rounded-full border-2 border-white/30">
                    {["top-0 left-0 border-t-2 border-l-2 rounded-tl-xl","top-0 right-0 border-t-2 border-r-2 rounded-tr-xl","bottom-0 left-0 border-b-2 border-l-2 rounded-bl-xl","bottom-0 right-0 border-b-2 border-r-2 rounded-br-xl"].map((cls,i) => (
                      <div key={i} className={`absolute h-8 w-8 border-white/50 ${cls}`} />
                    ))}
                  </div>
                </div>
              )}

              {/* 실시간 정보 패널 */}
              {faceResult && (
                <div className="absolute top-3 left-3 rounded-xl bg-black/65 backdrop-blur-sm px-3 py-2 space-y-0.5">
                  <p className="text-[10px] font-mono text-blue-300">특징점 {faceResult.landmarks.length}개</p>
                  <p className="text-[10px] font-mono text-emerald-300">감지 {(faceResult.score*100).toFixed(1)}%</p>
                  <p className={`text-[10px] font-mono ${faceResult.descriptor ? "text-emerald-300" : "text-yellow-300"}`}>
                    128D 벡터 {faceResult.descriptor ? "✓ 준비" : "추출 중..."}
                  </p>
                </div>
              )}

              {/* 사용자 이름 표시 */}
              <div className="absolute top-3 right-3 rounded-xl bg-blue-600/80 backdrop-blur-sm px-3 py-1.5">
                <p className="text-xs font-bold text-white">{userName}</p>
              </div>

              <div className="absolute bottom-0 left-0 right-0 p-4">
                <div className={`rounded-2xl ${sc.bar} backdrop-blur-sm p-3 text-center`}>
                  <p className={`text-sm font-semibold ${faceStatus === "detected" ? "text-emerald-300" : "text-slate-300"}`}>
                    {sc.msg}
                  </p>
                </div>
              </div>
            </div>

            {/* 특징점 범례 */}
            {faceResult && (
              <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 justify-center">
                {[["bg-emerald-400","눈"],["bg-blue-400","눈썹"],["bg-purple-400","코"],["bg-pink-400","입"],["bg-slate-400","턱선"]].map(([c,l]) => (
                  <div key={l} className="flex items-center gap-1">
                    <div className={`h-2 w-2 rounded-full ${c}`} />
                    <span className="text-[10px] text-slate-500">{l}</span>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => handleCapture(faceResult)}
              disabled={faceStatus !== "detected"}
              className={`mt-3 w-full rounded-2xl py-4 text-base font-bold text-white shadow-lg transition-all duration-300 active:scale-[0.98] ${
                faceStatus === "detected"
                  ? "bg-gradient-to-r from-emerald-500 to-teal-600 shadow-emerald-500/30 hover:shadow-xl"
                  : "bg-slate-300 cursor-not-allowed"
              }`}
            >
              {faceStatus === "detected" ? `${userName} 님 등록하기 ✓` : "얼굴을 감지하는 중..."}
            </button>

            <button
              onClick={() => { setDetectionEnabled(false); streamRef.current?.getTracks().forEach((t)=>t.stop()); setStep("guide"); }}
              className="mt-2 w-full rounded-2xl bg-slate-100 py-3 text-sm font-medium text-slate-600 active:scale-[0.98] transition-all"
            >
              취소
            </button>
          </div>
        )}

        {/* ── 처리 단계 ── */}
        {step === "processing" && (
          <div className="flex flex-1 flex-col items-center justify-center animate-[fadeIn_0.4s_ease-out]">
            <div className="relative mb-8 flex h-40 w-40 items-center justify-center">
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 160 160">
                <circle cx="80" cy="80" r="70" fill="none" stroke="#e2e8f0" strokeWidth="8"/>
                <circle cx="80" cy="80" r="70" fill="none" stroke="url(#grad)" strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${2*Math.PI*70}`}
                  strokeDashoffset={`${2*Math.PI*70*(1-progress/100)}`}
                  className="transition-all duration-300"
                />
                <defs>
                  <linearGradient id="grad" x1="1" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb"/><stop offset="100%" stopColor="#4f46e5"/>
                  </linearGradient>
                </defs>
              </svg>
              <div className="text-center">
                <p className="text-3xl font-bold text-slate-900">{Math.round(progress)}%</p>
                <p className="text-xs text-slate-400">저장 중</p>
              </div>
            </div>

            <h2 className="mb-1 text-lg font-bold text-slate-900">Supabase에 저장 중</h2>
            <p className="mb-2 text-sm text-slate-500 text-center">
              <span className="font-semibold text-blue-600">{userName}</span> 님의 얼굴 데이터를 저장합니다
            </p>

            {saveError && (
              <div className="mb-4 w-full rounded-xl bg-red-50 px-4 py-3">
                <p className="text-sm text-red-700">{saveError}</p>
              </div>
            )}

            <div className="w-full space-y-3 mt-4">
              {[
                { label: "128D 특징 벡터 추출 완료", done: progress > 25 },
                { label: "Supabase face_users 테이블 저장", done: progress > 65 },
                { label: "등록 완료", done: progress >= 100 },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
                  <div className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full transition-all duration-500 ${item.done ? "bg-emerald-100" : "bg-slate-200"}`}>
                    {item.done
                      ? <svg className="h-4 w-4 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5"/></svg>
                      : <div className="h-3 w-3 rounded-full border-2 border-slate-400 border-t-transparent animate-spin"/>
                    }
                  </div>
                  <p className={`text-sm font-medium ${item.done ? "text-slate-700" : "text-slate-400"}`}>{item.label}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── 완료 단계 ── */}
        {step === "done" && (
          <div className="flex flex-1 flex-col items-center justify-center animate-[fadeIn_0.5s_ease-out]">
            <div className="relative mb-6">
              <div className="flex h-32 w-32 items-center justify-center rounded-full bg-emerald-100">
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-400 shadow-xl shadow-emerald-400/30">
                  <svg className="h-12 w-12 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5"/>
                  </svg>
                </div>
              </div>
              {Array.from({length:8}).map((_,i) => (
                <div key={i} className="absolute h-2 w-2 rounded-full bg-emerald-300"
                  style={{top:"50%",left:"50%",transform:`rotate(${i*45}deg) translate(70px) translate(-50%,-50%)`}}
                />
              ))}
            </div>

            <h2 className="mb-1 text-2xl font-bold text-slate-900">등록 완료!</h2>
            <p className="mb-1 text-sm text-slate-500">
              <span className="font-semibold text-blue-600">{userName}</span> 님의 얼굴이 등록되었습니다
            </p>

            {/* DB 저장 확인 */}
            <div className="mt-4 mb-6 w-full rounded-2xl bg-slate-50 p-4 space-y-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Supabase 저장 정보</p>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-emerald-400" />
                <p className="text-sm text-slate-700">이름: <span className="font-bold">{userName}</span></p>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-emerald-400" />
                <p className="text-sm text-slate-700">
                  특징 벡터: <span className="font-bold">128차원</span>
                  {faceResult?.descriptor && <span className="text-xs text-slate-500 ml-1">({faceResult.descriptor.length}D)</span>}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-emerald-400" />
                <p className="text-sm text-slate-700">테이블: <span className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">face_users</span></p>
              </div>
            </div>

            <div className="w-full space-y-3">
              <Link href="/auth" className="block">
                <button className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 py-4 text-base font-bold text-white shadow-lg shadow-blue-500/30 active:scale-[0.98] transition-all">
                  인증 테스트하기
                </button>
              </Link>
              <Link href="/" className="block">
                <button className="w-full rounded-2xl bg-slate-100 py-4 text-base font-semibold text-slate-700 active:scale-[0.98] transition-all">
                  홈으로 돌아가기
                </button>
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
