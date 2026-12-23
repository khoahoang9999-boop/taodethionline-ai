const EXAM_LESSON_SLOT_KEY = "khaothi_exam_lesson_slot";

export function formatSchoolHeaderLine(schoolName?: string): string {
  const cleaned = (schoolName || "").trim();
  if (!cleaned) return "TRƯỜNG THCS TÂN LOAN";
  const upper = cleaned.toUpperCase();
  return upper.startsWith("TRƯỜNG") ? upper : `TRƯỜNG ${upper}`;
}

export function formatGroupHeaderLine(departmentName?: string): string {
  const cleaned = (departmentName || "").trim();
  if (!cleaned || /^(ubnd\s+)?xã\s+hàm\s+yên$/i.test(cleaned)) {
    return "TỔ: KHOA HỌC TỰ NHIÊN";
  }
  return cleaned.toUpperCase();
}

export function formatExamLessonSlotText(raw?: string): string {
  const cleaned = (raw || "").trim();
  if (!cleaned) return "Tiết ......";
  return /^tiết\b/i.test(cleaned) ? cleaned : `Tiết ${cleaned}`;
}

export function getExamLessonSlot(): string {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(EXAM_LESSON_SLOT_KEY) || "";
    }
  } catch {}
  return "";
}

export function setExamLessonSlot(val: string): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(EXAM_LESSON_SLOT_KEY, val);
    }
  } catch {}
}

export function formatExamTimeParts(time?: string): { prefix: string; note: string } {
  const t = (time || "45 phút").trim().replace(/\.$/, "");
  return {
    prefix: `Thời gian: ${t} `,
    note: "(Không kể thời gian giao đề)",
  };
}

export function formatSubjectClassLine(subject?: string, grade?: string | number): string {
  const subj = (subject || "Tin học").trim();
  const gr = String(grade || "6").trim();
  return `Môn: ${subj} - Lớp ${gr}`;
}

export function formatSchoolYearLine(schoolYear?: string): string {
  const yr = (schoolYear || "2026 - 2027").trim();
  return `NĂM HỌC: ${yr}`;
}

/**
 * Normalizes an exam paper title so the header line reads cleanly as
 * e.g. "ĐỀ KIỂM TRA CUỐI HỌC KỲ I" without repeating subject/grade
 * (which already appears on the "Môn: Toán - Lớp 8" line below).
 */
export function formatExamPaperTitle(title?: string, period?: string): string {
  if (period && period.trim()) {
    return `ĐỀ KIỂM TRA ${period.trim().toUpperCase()}`;
  }
  const t = (title || "ĐỀ KIỂM TRA").trim().toUpperCase();
  return t.replace(/\s*MÔN\s+.*$/i, "").trim() || t;
}
