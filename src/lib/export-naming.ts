export interface ShortNameMeta {
  subject?: string;
  grade?: string | number;
  period?: string;
  schoolYear?: string;
}

const sanitizeFilenameChars = (str: string): string =>
  (str || "")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function getShortSubjectName(subject?: string): string {
  const raw = sanitizeFilenameChars(subject || "Tin học");
  const lower = raw.toLowerCase();
  if (lower.includes("tin")) return "Tin";
  if (lower.includes("toán")) return "Toán";
  if (lower.includes("khoa học tự nhiên") || lower === "khtn") return "KHTN";
  if (lower.includes("lịch sử") && lower.includes("địa")) return "LS-ĐL";
  if (lower.includes("ngữ văn") || lower === "văn") return "Văn";
  if (lower.includes("tiếng anh") || lower === "anh") return "Anh";
  if (lower.includes("giáo dục công dân") || lower === "gdcd") return "GDCD";
  if (lower.includes("công nghệ")) return "CN";
  if (lower.includes("vật l")) return "Lý";
  if (lower.includes("hóa học") || lower.includes("hoá học")) return "Hóa";
  if (lower.includes("sinh học")) return "Sinh";
  return raw;
}

export function getShortPeriodCode(period?: string): string {
  const raw = sanitizeFilenameChars(period || "Cuối học kỳ I");
  const lower = raw.toLowerCase();
  const isMid = lower.includes("giữa") || lower.includes("ghk");
  const isHk2 =
    lower.includes("kỳ ii") ||
    lower.includes("kì ii") ||
    lower.includes("hk2") ||
    lower.includes("hkii") ||
    lower.includes("kỳ 2") ||
    lower.includes("kì 2");
  const isHk1 =
    lower.includes("kỳ i") ||
    lower.includes("kì i") ||
    lower.includes("hk1") ||
    lower.includes("hki") ||
    lower.includes("kỳ 1") ||
    lower.includes("kì 1");

  if (isMid && isHk2) return "GHKII";
  if (isMid && isHk1) return "GHKI";
  if (isHk2) return "HKII";
  if (isHk1) return "HKI";
  if (lower.includes("thường xuyên")) return "TX";
  return raw;
}

export function getCompactSchoolYear(schoolYear?: string): string {
  const raw = sanitizeFilenameChars(schoolYear || "2026-2027");
  return raw.replace(/\s*[-–—]\s*/g, "-").replace(/\s+/g, "-");
}

export function buildShortCoreLabel(meta: ShortNameMeta): string {
  const subj = getShortSubjectName(meta.subject);
  const grade = sanitizeFilenameChars(String(meta.grade || "")).replace(/^lớp\s*/i, "");
  const period = getShortPeriodCode(meta.period);
  const year = getCompactSchoolYear(meta.schoolYear);

  const left = [subj, grade].filter(Boolean).join(" ");
  const right = [period, year].filter(Boolean).join("-");
  return [left, right].filter(Boolean).join(" ").trim();
}

export function buildShortExamDocxName(meta: ShortNameMeta, variantCode?: string, suffix?: string): string {
  const core = buildShortCoreLabel(meta);
  const parts = [`Đề ${core}`];
  if (variantCode) parts.push(`Mã ${sanitizeFilenameChars(variantCode)}`);
  if (suffix) parts.push(sanitizeFilenameChars(suffix));
  return `${parts.join(" - ")}.docx`;
}

export function buildShortStudyGuideDocxName(meta: ShortNameMeta): string {
  const core = buildShortCoreLabel(meta);
  return `Đề cương ${core}.docx`;
}

export function buildShortBundleZipName(meta: ShortNameMeta, isStudyGuideOnly = false): string {
  const core = buildShortCoreLabel(meta);
  return isStudyGuideOnly ? `Đề cương ${core}.zip` : `Đề ${core}.zip`;
}
