"use client";

import { useEffect, useRef, useCallback, useState } from "react";

type FaceApi = typeof import("@vladmandic/face-api");

export interface FaceLandmark {
  x: number;
  y: number;
}

export interface FaceDetectionResult {
  box: { x: number; y: number; width: number; height: number };
  score: number;
  landmarks: FaceLandmark[];
  landmarkGroups: {
    leftEye: FaceLandmark[];
    rightEye: FaceLandmark[];
    leftEyeBrow: FaceLandmark[];
    rightEyeBrow: FaceLandmark[];
    nose: FaceLandmark[];
    mouth: FaceLandmark[];
    jawline: FaceLandmark[];
  };
  /** 128차원 faceNet 특징 벡터 (Supabase 저장 및 유사도 비교에 사용) */
  descriptor: Float32Array | null;
}

export interface UseFaceDetectionOptions {
  enabled: boolean;
  onDetection?: (result: FaceDetectionResult | null) => void;
  onModelLoaded?: () => void;
  onError?: (err: Error) => void;
}

const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model";

let faceApiInstance: FaceApi | null = null;
let modelsLoaded = false;
let loadingPromise: Promise<void> | null = null;

async function loadModels(): Promise<void> {
  if (modelsLoaded) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const faceapi = await import("@vladmandic/face-api");
    faceApiInstance = faceapi;

    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
      // 128차원 벡터 추출용 faceRecognitionNet 추가
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
    modelsLoaded = true;
  })();

  return loadingPromise;
}

export function useFaceDetection(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  options: UseFaceDetectionOptions
) {
  const { enabled, onDetection, onModelLoaded, onError } = options;
  const [modelReady, setModelReady] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  useEffect(() => {
    loadModels()
      .then(() => {
        setModelReady(true);
        onModelLoaded?.();
      })
      .catch((e) => onError?.(e as Error));
  }, [onModelLoaded, onError]);

  const drawDetection = useCallback(
    (
      canvas: HTMLCanvasElement,
      video: HTMLVideoElement,
      result: FaceDetectionResult | null,
      mirrored: boolean
    ) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const { videoWidth: vw, videoHeight: vh } = video;
      const { width: cw, height: ch } = canvas;
      ctx.clearRect(0, 0, cw, ch);
      if (!result) return;

      const scaleX = cw / vw;
      const scaleY = ch / vh;

      ctx.save();
      if (mirrored) {
        ctx.translate(cw, 0);
        ctx.scale(-1, 1);
      }

      const { box, landmarks, landmarkGroups, score } = result;
      const bx = box.x * scaleX;
      const by = box.y * scaleY;
      const bw = box.width * scaleX;
      const bh = box.height * scaleY;

      // ── 바운딩 박스 ──
      ctx.shadowColor = "rgba(37, 99, 235, 0.6)";
      ctx.shadowBlur = 12;
      ctx.strokeStyle = "#2563eb";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.shadowBlur = 0;

      // 코너 L자
      const cl = Math.min(bw, bh) * 0.15;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#3b82f6";
      ctx.beginPath(); ctx.moveTo(bx, by + cl); ctx.lineTo(bx, by); ctx.lineTo(bx + cl, by); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + bw - cl, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + cl); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx, by + bh - cl); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + cl, by + bh); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + bw - cl, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - cl); ctx.stroke();

      // 신뢰도 배지
      const bW = 80, bH = 20;
      const badgeX = bx + bw / 2 - bW / 2;
      const badgeY = by - bH - 6;
      ctx.fillStyle = "rgba(37, 99, 235, 0.85)";
      roundRect(ctx, badgeX, badgeY, bW, bH, 6);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`감지 ${(score * 100).toFixed(1)}%`, badgeX + bW / 2, badgeY + bH / 2);

      // 특징점 도트
      ctx.fillStyle = "rgba(96, 165, 250, 0.7)";
      landmarks.forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt.x * scaleX, pt.y * scaleY, 1.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // 특징점 그룹 연결선
      const drawGroup = (pts: FaceLandmark[], color: string, closed = false) => {
        if (pts.length < 2) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pts[0].x * scaleX, pts[0].y * scaleY);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x * scaleX, pts[i].y * scaleY);
        }
        if (closed) ctx.closePath();
        ctx.stroke();
      };

      drawGroup(landmarkGroups.jawline,      "rgba(148, 163, 184, 0.6)");
      drawGroup(landmarkGroups.leftEyeBrow,  "rgba(96,  165, 250, 0.8)");
      drawGroup(landmarkGroups.rightEyeBrow, "rgba(96,  165, 250, 0.8)");
      drawGroup(landmarkGroups.nose,         "rgba(167, 139, 250, 0.8)");
      drawGroup(landmarkGroups.leftEye,      "rgba(52,  211, 153, 0.9)", true);
      drawGroup(landmarkGroups.rightEye,     "rgba(52,  211, 153, 0.9)", true);
      drawGroup(landmarkGroups.mouth,        "rgba(251, 113, 133, 0.8)", true);

      // 벡터 추출 완료 표시
      if (result.descriptor) {
        ctx.fillStyle = "rgba(16, 185, 129, 0.85)";
        roundRect(ctx, bx, by + bh + 4, bw, 18, 4);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("벡터 128D 추출 완료", bx + bw / 2, by + bh + 13);
      }

      ctx.restore();
    },
    []
  );

  const detect = useCallback(async () => {
    if (!activeRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const faceapi = faceApiInstance;

    if (!video || !canvas || !faceapi || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(detect);
      return;
    }

    try {
      const detection = await faceapi
        .detectSingleFace(
          video,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 })
        )
        .withFaceLandmarks(true)
        .withFaceDescriptor(); // ← 128차원 벡터 추출 추가

      if (detection) {
        const { x, y, width, height } = detection.detection.box;
        const score = detection.detection.score;
        const lm = detection.landmarks;
        const pts = lm.positions.map((p) => ({ x: p.x, y: p.y }));

        const result: FaceDetectionResult = {
          box: { x, y, width, height },
          score,
          landmarks: pts,
          landmarkGroups: {
            leftEye:      lm.getLeftEye().map((p) => ({ x: p.x, y: p.y })),
            rightEye:     lm.getRightEye().map((p) => ({ x: p.x, y: p.y })),
            leftEyeBrow:  lm.getLeftEyeBrow().map((p) => ({ x: p.x, y: p.y })),
            rightEyeBrow: lm.getRightEyeBrow().map((p) => ({ x: p.x, y: p.y })),
            nose:         lm.getNose().map((p) => ({ x: p.x, y: p.y })),
            mouth:        lm.getMouth().map((p) => ({ x: p.x, y: p.y })),
            jawline:      lm.getJawOutline().map((p) => ({ x: p.x, y: p.y })),
          },
          descriptor: detection.descriptor ?? null,
        };

        drawDetection(canvas, video, result, true);
        onDetection?.(result);
      } else {
        const ctx = canvas.getContext("2d");
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
        onDetection?.(null);
      }
    } catch {
      // 프레임 오류 무시
    }

    rafRef.current = requestAnimationFrame(detect);
  }, [videoRef, canvasRef, drawDetection, onDetection]);

  useEffect(() => {
    if (enabled && modelReady) {
      activeRef.current = true;
      setIsDetecting(true);
      rafRef.current = requestAnimationFrame(detect);
    } else {
      activeRef.current = false;
      setIsDetecting(false);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    }
    return () => {
      activeRef.current = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [enabled, modelReady, detect]);

  return { modelReady, isDetecting };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
