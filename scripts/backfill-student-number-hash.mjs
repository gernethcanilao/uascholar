// Fills profiles.student_number_hash for students who saved a student number before the
// one-account-per-student-number rule (migration 20261206120000_unique_student_number), and
// reports student numbers that are used by more than one account.
//
//   node --conditions=react-server scripts/backfill-student-number-hash.mjs          (report only)
//   node --conditions=react-server scripts/backfill-student-number-hash.mjs --apply  (also write)
//
// (--conditions=react-server lets the server-only encryption module load outside Next.js.)
//
// Safe by design:
//  - Only student_number_hash is written, and only where it is still NULL.
//  - Accounts that share a student number are NOT changed, merged or deleted: their hash stays
//    NULL and they are listed (id, email, created date; the number is masked) so an administrator
//    can decide which account is genuine. Until then, the first of them to save My Profile keeps
//    the number and the others are asked to use their own.
//  - Student numbers are decrypted in memory only and never printed in full.
//
// Uses DATABASE_URL and AES_SECRET_KEY from .env.local / .env, like the Prisma CLI.
import { config } from 'dotenv';
import postgres from 'postgres';
import { decryptStudentData, hashStudentNumber } from '../app/_lib/aes-encryption.js';
import { studentNumberKey } from '../lib/student-number.js';

config({ path: ['.env.local', '.env'], quiet: true });

const apply = process.argv.includes('--apply');
const mask = (value) => (value.length <= 4 ? '****' : `${'*'.repeat(value.length - 4)}${value.slice(-4)}`);

const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });

try {
  const rows = await sql`
    select id, email, created_at, personal_data_encrypted, student_number_hash
    from public.profiles
    where personal_data_encrypted is not null
    order by created_at`;

  // comparison key -> profiles with that student number
  const groups = new Map();
  let unreadable = 0;
  for (const row of rows) {
    const personal = decryptStudentData(row.personal_data_encrypted, row.id, null);
    if (!personal) {
      unreadable += 1;
      continue;
    }
    const key = studentNumberKey(personal.studentNumber);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...row, key, hash: hashStudentNumber(key) });
  }

  const duplicates = [...groups.values()].filter((group) => group.length > 1);
  const toFill = [...groups.values()]
    .filter((group) => group.length === 1)
    .map(([row]) => row)
    .filter((row) => row.student_number_hash !== row.hash);

  console.log(`Profiles with personal data: ${rows.length}${unreadable ? ` (${unreadable} could not be decrypted, skipped)` : ''}`);
  console.log(`Distinct student numbers:    ${groups.size}`);
  console.log(`Hashes to fill in:           ${toFill.length}`);
  console.log(`Duplicate student numbers:   ${duplicates.length}`);

  for (const group of duplicates) {
    console.log(`\n  Student number ${mask(group[0].key)} is used by ${group.length} accounts (left unchanged):`);
    for (const row of group) {
      console.log(`    - ${row.id}  ${row.email}  registered ${row.created_at.toISOString().slice(0, 10)}`);
    }
  }

  if (!apply) {
    console.log('\nReport only. Run again with --apply to fill in the hashes.');
  } else {
    let written = 0;
    let conflicts = 0;
    for (const row of toFill) {
      try {
        const result = await sql`
          update public.profiles set student_number_hash = ${row.hash}
          where id = ${row.id} and student_number_hash is null`;
        written += result.count;
      } catch (error) {
        // 23505: another account saved this student number since the report was made.
        if (error.code !== '23505') throw error;
        conflicts += 1;
        console.log(`  Skipped ${row.id} (${row.email}): student number was just taken by another account.`);
      }
    }
    console.log(`\nWrote ${written} hash(es).${conflicts ? ` ${conflicts} skipped because of a conflict.` : ''}`);
  }
} finally {
  await sql.end();
}
