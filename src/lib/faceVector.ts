/**
 * 얼굴 벡터 유사도 비교 유틸리티
 *
 * face-api.js의 faceRecognitionNet은 128차원 float32 벡터를 출력합니다.
 * 두 벡터 사이의 유클리드 거리를 코사인 유사도로 변환하여 0~1 범위로 정규화합니다.
 *
 * 권장 임계값:
 *   distance < 0.4  → 동일인 (유사도 ≈ 1 - 0.4/2 = 0.8+)
 *   similarity ≥ 0.9 → 이 앱의 인증 통과 기준
 */

/** 유클리드 거리 계산 */
export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error("벡터 차원이 다릅니다");
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

/** 코사인 유사도 계산 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error("벡터 차원이 다릅니다");
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot   += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * faceNet 128차원 벡터 유사도 (0 ~ 1)
 *
 * 유클리드 거리 기반: distance=0 → similarity=1, distance=2 → similarity=0
 * face-api.js 공식 권장 방식과 동일
 */
export function faceDescriptorSimilarity(a: number[], b: number[]): number {
  const dist = euclideanDistance(a, b);
  // faceNet 기준 최대 거리 ≈ 2.0 (완전히 다른 얼굴)
  const similarity = Math.max(0, 1 - dist / 1.4);
  return similarity;
}

export interface MatchResult {
  /** 가장 유사한 사용자 ID */
  userId: string;
  /** 가장 유사한 사용자 이름 */
  name: string;
  /** 유사도 0 ~ 1 */
  similarity: number;
  /** 인증 통과 여부 (threshold 이상) */
  passed: boolean;
}

/**
 * 입력 벡터와 DB 전체 사용자 벡터를 비교해 가장 유사한 사용자를 반환
 * @param inputDescriptor 카메라에서 추출한 128차원 벡터
 * @param users Supabase에서 가져온 FaceUser[] 목록
 * @param threshold 인증 통과 임계값 (기본 0.9 = 90%)
 */
export function findBestMatch(
  inputDescriptor: number[],
  users: Array<{ id: string; name: string; descriptor: number[] }>,
  threshold = 0.9
): MatchResult | null {
  if (users.length === 0) return null;

  let best: MatchResult | null = null;

  for (const user of users) {
    const similarity = faceDescriptorSimilarity(inputDescriptor, user.descriptor);
    if (!best || similarity > best.similarity) {
      best = {
        userId: user.id,
        name: user.name,
        similarity,
        passed: similarity >= threshold,
      };
    }
  }

  return best;
}

/**
 * Float32Array (face-api.js 출력) → number[] 변환
 * Supabase float8[] 컬럼에 저장하기 위해 필요
 */
export function descriptorToArray(descriptor: Float32Array): number[] {
  return Array.from(descriptor);
}
