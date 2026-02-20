-- ================================================================
-- BioAuth 얼굴 인증 서비스 - Supabase 스키마
-- Supabase 대시보드 → SQL Editor 에서 실행하세요
-- ================================================================

-- 1. face_users 테이블
--    사용자 이름 + 128차원 얼굴 특징 벡터 저장
CREATE TABLE IF NOT EXISTS face_users (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name        text NOT NULL,
  -- float8[] = double precision array (128차원 faceNet 벡터)
  descriptor  float8[] NOT NULL,
  created_at  timestamptz DEFAULT now() NOT NULL,
  updated_at  timestamptz DEFAULT now() NOT NULL
);

-- 이름 인덱스 (이름 기반 조회용)
CREATE INDEX IF NOT EXISTS idx_face_users_name ON face_users(name);

-- updated_at 자동 갱신 트리거
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_face_users_updated_at
  BEFORE UPDATE ON face_users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();


-- 2. auth_logs 테이블
--    인증 시도 로그 (성공/실패, 유사도)
CREATE TABLE IF NOT EXISTS auth_logs (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id       uuid REFERENCES face_users(id) ON DELETE SET NULL,
  matched_name  text,
  similarity    float8,          -- 0.0 ~ 1.0
  success       boolean NOT NULL,
  attempted_at  timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_logs_user_id ON auth_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_logs_attempted_at ON auth_logs(attempted_at DESC);


-- 3. RLS (Row Level Security) 설정
--    anon key로 읽기/쓰기 허용 (데모용; 실제 서비스는 Auth 연동 필요)
ALTER TABLE face_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_logs  ENABLE ROW LEVEL SECURITY;

-- 모든 사용자 허용 (데모)
CREATE POLICY "allow_all_face_users" ON face_users FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_auth_logs"  ON auth_logs  FOR ALL USING (true) WITH CHECK (true);


-- 4. 확인 쿼리 (실행 후 테이블 확인)
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('face_users', 'auth_logs');
