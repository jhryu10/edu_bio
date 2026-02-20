import { createClient } from "@supabase/supabase-js";

const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey  = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseKey);

// ── 타입 정의 ──────────────────────────────────────────────────

export interface FaceUser {
  id: string;
  name: string;
  /** float8[] — 128차원 faceNet 벡터 */
  descriptor: number[];
  created_at: string;
  updated_at: string;
}

export interface AuthLog {
  id: string;
  user_id: string | null;
  matched_name: string | null;
  similarity: number;
  success: boolean;
  attempted_at: string;
}

// ── face_users CRUD ───────────────────────────────────────────

/** 이름으로 기존 사용자 조회 */
export async function getFaceUserByName(name: string): Promise<FaceUser | null> {
  const { data, error } = await supabase
    .from("face_users")
    .select("*")
    .eq("name", name)
    .maybeSingle();

  if (error) throw new Error(`[Supabase] getFaceUserByName: ${error.message}`);
  return data;
}

/** 모든 등록 사용자 조회 (인증 시 전체 비교용) */
export async function getAllFaceUsers(): Promise<FaceUser[]> {
  const { data, error } = await supabase
    .from("face_users")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(`[Supabase] getAllFaceUsers: ${error.message}`);
  return data ?? [];
}

/** 새 사용자 등록 (이름이 이미 있으면 descriptor 업데이트) */
export async function upsertFaceUser(
  name: string,
  descriptor: number[]
): Promise<FaceUser> {
  const existing = await getFaceUserByName(name);

  if (existing) {
    // 업데이트
    const { data, error } = await supabase
      .from("face_users")
      .update({ descriptor })
      .eq("id", existing.id)
      .select()
      .single();

    if (error) throw new Error(`[Supabase] update faceUser: ${error.message}`);
    return data;
  } else {
    // 신규 삽입
    const { data, error } = await supabase
      .from("face_users")
      .insert({ name, descriptor })
      .select()
      .single();

    if (error) throw new Error(`[Supabase] insert faceUser: ${error.message}`);
    return data;
  }
}

// ── auth_logs ─────────────────────────────────────────────────

/** 인증 로그 저장 */
export async function insertAuthLog(params: {
  user_id?: string | null;
  matched_name?: string | null;
  similarity?: number | null;
  success: boolean;
}): Promise<void> {
  const { error } = await supabase.from("auth_logs").insert(params);
  if (error) console.error("[Supabase] insertAuthLog:", error.message);
}

/** 최근 인증 로그 N건 조회 */
export async function getRecentAuthLogs(limit = 10): Promise<AuthLog[]> {
  const { data, error } = await supabase
    .from("auth_logs")
    .select("*")
    .order("attempted_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`[Supabase] getRecentAuthLogs: ${error.message}`);
  return data ?? [];
}
