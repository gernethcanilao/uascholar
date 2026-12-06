-- =====================================================================
-- One account per student number (requested 2026-12-06)
--
-- The student number is stored AES-encrypted inside personal_data_encrypted,
-- so the database cannot compare it directly. The app now also stores
-- student_number_hash = HMAC-SHA256(normalized student number) with a key
-- derived from AES_SECRET_KEY (app/_lib/aes-encryption.js hashStudentNumber).
-- The UNIQUE index below makes a second account with the same student number
-- fail atomically, including two saves at the same moment.
--
-- Additive only: existing rows get NULL (allowed any number of times by a
-- unique index), so no account is changed, merged or deleted here.
-- Existing profiles are filled in by:
--   node --conditions=react-server scripts/backfill-student-number-hash.mjs
-- which reports duplicate student numbers and leaves those rows NULL for an
-- administrator to resolve.
-- =====================================================================

-- ---------- Column + unique index (also in prisma/schema.prisma) ----------
ALTER TABLE "profiles" ADD COLUMN "student_number_hash" TEXT;

CREATE UNIQUE INDEX "profiles_student_number_hash_key" ON "profiles"("student_number_hash");

-- Only lowercase hex SHA-256 digests (64 characters) are accepted.
alter table public.profiles
  add constraint profiles_student_number_hash_format
  check (student_number_hash is null or student_number_hash ~ '^[0-9a-f]{64}$');

-- ---------- Privileges ----------
-- Saved together with personal_data_encrypted by the student's own profile update
-- (RLS policy profiles_update_own still limits students to their own row).
grant update (student_number_hash) on public.profiles to authenticated;
