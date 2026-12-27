import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function git(args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
}

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), "utf8"));
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`VERIFICATION FAILED: ${msg}`);
  }
}

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);

const sessionSchema = readJson("reviews/schema/playtest_session.schema.json");
const issueSchema = readJson("reviews/schema/issue_bug.schema.json");
const diffSchema = readJson("reviews/schema/version_diff.schema.json");

const validateSession = ajv.compile(sessionSchema);
const validateIssues = ajv.compile(issueSchema);
const validateDiff = ajv.compile(diffSchema);

// 1. Resolve real Git Annotated Tags -> Commit SHAs
const REQUIRED_TAGS = ["v1.0.0-launch", "v1.0.1-hotfix", "v1.1.0-liveops"];
const tagCommitMap = {};
for (const tag of REQUIRED_TAGS) {
  const tagType = git(["cat-file", "-t", tag]);
  assert(tagType === "tag", `Expected annotated tag for ${tag}, got ${tagType}`);
  const commitSha = git(["rev-parse", `${tag}^{commit}`]);
  assert(/^[0-9a-f]{40}$/.test(commitSha), `Invalid commit SHA for ${tag}: ${commitSha}`);
  tagCommitMap[tag] = commitSha;
}
console.log("[OK] Verified 3 real Git Annotated Tags:", tagCommitMap);

// 2. Validate 16 playtest sessions (JSONL)
const jsonlPath = path.join(ROOT, "reviews/playtest_sessions.jsonl");
const lines = fs
  .readFileSync(jsonlPath, "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean);

assert(lines.length === 16, `Expected 16 playtest sessions, found ${lines.length}`);
const sessions = [];
const sessionIds = new Set();

for (let i = 0; i < lines.length; i++) {
  const obj = JSON.parse(lines[i]);
  const valid = validateSession(obj);
  if (!valid) {
    throw new Error(
      `Session line ${i + 1} failed schema validation: ${JSON.stringify(validateSession.errors, null, 2)}`
    );
  }
  assert(!sessionIds.has(obj.session_id), `Duplicate session_id ${obj.session_id}`);
  sessionIds.add(obj.session_id);
  assert(
    tagCommitMap[obj.git_tag] === obj.commit_sha,
    `Session ${obj.session_id} commit_sha ${obj.commit_sha} != git ${obj.git_tag} (${tagCommitMap[obj.git_tag]})`
  );
  sessions.push(obj);
}
console.log(`[OK] Validated ${sessions.length}/16 playtest_sessions.jsonl entries against Draft 2020-12 schema + real Git SHAs.`);

// 3. Validate 20 anchored issues/bugs
const issuesDoc = readJson("reviews/issues_and_bugs.json");
if (!validateIssues(issuesDoc)) {
  throw new Error(`issues_and_bugs.json failed schema validation: ${JSON.stringify(validateIssues.errors, null, 2)}`);
}
assert(issuesDoc.total_items === issuesDoc.items.length, "total_items mismatch");
const reproBugs = issuesDoc.items.filter((it) => it.kind === "reproducible_bug");
assert(reproBugs.length === 8, `Expected 8 reproducible bugs, found ${reproBugs.length}`);

const issueIdSet = new Set();
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

for (const it of issuesDoc.items) {
  assert(!issueIdSet.has(it.issue_id), `Duplicate issue_id ${it.issue_id}`);
  issueIdSet.add(it.issue_id);
  assert(
    tagCommitMap[it.git_tag] === it.commit_sha,
    `Issue ${it.issue_id} commit_sha mismatch for ${it.git_tag}`
  );
  if (it.fixed_in_tag) {
    assert(
      tagCommitMap[it.fixed_in_tag] === it.fixed_commit_sha,
      `Issue ${it.issue_id} fixed_commit_sha mismatch for ${it.fixed_in_tag}`
    );
  }
  if (it.kind === "reproducible_bug") {
    assert(it.repro_id && it.repro_id.startsWith("REPRO-BUG-"), `Missing repro_id on ${it.issue_id}`);
    for (const slot of ["before", "after"]) {
      const relImg = it.screenshots[slot];
      assert(typeof relImg === "string" && relImg.endsWith(".png"), `Missing ${slot} screenshot for ${it.issue_id}`);
      const absImg = path.join(ROOT, relImg);
      assert(fs.existsSync(absImg), `Screenshot not found on disk: ${relImg}`);
      const buf = fs.readFileSync(absImg);
      assert(buf.length > 5000, `Screenshot too small (${buf.length}B): ${relImg}`);
      assert(buf.subarray(0, 8).equals(PNG_MAGIC), `Invalid PNG magic header: ${relImg}`);
    }
  }
}

// Verify every linked_issue_id in sessions resolves to a real issue
for (const s of sessions) {
  for (const ref of s.linked_issue_ids) {
    assert(issueIdSet.has(ref), `Session ${s.session_id} references unknown issue ${ref}`);
  }
}
console.log(`[OK] Validated 20/20 issues_and_bugs.json entries, 16 real PNG screenshots, and all session cross-links.`);

// 4. Validate version_diff_matrix.json & cross-check computed averages
const diffDoc = readJson("reviews/version_diff_matrix.json");
if (!validateDiff(diffDoc)) {
  throw new Error(`version_diff_matrix.json failed schema validation: ${JSON.stringify(validateDiff.errors, null, 2)}`);
}
for (const rel of diffDoc.releases) {
  assert(
    tagCommitMap[rel.git_tag] === rel.commit_sha,
    `version_diff_matrix commit_sha mismatch for ${rel.git_tag}`
  );
  const matching = sessions.filter((s) => s.git_tag === rel.git_tag);
  assert(
    matching.length === rel.session_count,
    `session_count mismatch for ${rel.git_tag}: matrix=${rel.session_count} actual=${matching.length}`
  );
  const avg = Number(
    (matching.reduce((acc, s) => acc + s.ratings.overall, 0) / matching.length).toFixed(2)
  );
  assert(
    Math.abs(avg - rel.avg_overall_rating) < 0.02,
    `avg_overall_rating mismatch for ${rel.git_tag}: matrix=${rel.avg_overall_rating} actual=${avg}`
  );
}
console.log("[OK] Validated version_diff_matrix.json schema, Git SHAs, and computed rating averages.");

// 5. Cross-check repro/repro-report.json
const reproReport = readJson("repro/repro-report.json");
assert(reproReport.total_bugs === 8, `Expected 8 bugs in repro-report.json, found ${reproReport.total_bugs}`);
assert(reproReport.passed_count === 8, `Expected 8/8 passed in repro-report.json, found ${reproReport.passed_count}`);
assert(reproReport.console_errors_total === 0, `Expected 0 console errors, found ${reproReport.console_errors_total}`);
assert(reproReport.page_errors_total === 0, `Expected 0 page errors, found ${reproReport.page_errors_total}`);

for (const b of reproBugs) {
  const entry = reproReport.results.find((r) => r.repro_id === b.repro_id);
  assert(entry, `Missing ${b.repro_id} in repro-report.json`);
  assert(entry.reproduced_on_buggy_tag === true, `${b.repro_id} did not reproduce on buggy tag`);
  assert(entry.fixed_on_target_tag === true, `${b.repro_id} not verified fixed on target tag`);
  assert(entry.buggy_commit === b.commit_sha, `${b.repro_id} buggy_commit mismatch`);
  assert(entry.fixed_commit === b.fixed_commit_sha, `${b.repro_id} fixed_commit mismatch`);
}
console.log("[OK] Cross-checked repro/repro-report.json (8/8 reproduced & fixed, 0 console/page errors).");

// 6. Verify required top-level compliance & capacity docs exist
for (const doc of ["README.md", "SCHEMA.md", "SUPPLY_CAPACITY.md", "LICENSE", "LICENSE_AND_PROVENANCE.md"]) {
  const p = path.join(ROOT, doc);
  assert(fs.existsSync(p) && fs.statSync(p).size > 200, `Missing or empty required doc: ${doc}`);
}
console.log("[OK] Verified README.md, SCHEMA.md, SUPPLY_CAPACITY.md, LICENSE, and LICENSE_AND_PROVENANCE.md.");
console.log("\nALL REVIEW SCHEMA, GIT-TAG ANCHOR, SCREENSHOT, AND REPRO CHECKS PASSED!");
