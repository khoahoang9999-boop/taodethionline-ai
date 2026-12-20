/**
 * Full-Year 4-Stage PPCT (Phân phối chương trình) Allocation Engine.
 *
 * Allows any lesson in any subject/grade to have independent period counts across all 4 exam stages
 * of the Vietnamese school year:
 *   1. hk1First  – Nửa đầu HK I (Giữa HK I / 30% Cuối HK I)
 *   2. hk1Second – Nửa sau HK I (70% Cuối HK I)
 *   3. hk2First  – Nửa đầu HK II (Giữa HK II / 30% Cuối HK II)
 *   4. hk2Second – Nửa sau HK II (70% Cuối HK II)
 *
 * Handles both:
 *   - Same-semester splits (e.g., Toán 8 Bài 12. Hình bình hành: 1t đầu HK I + 2t sau HK I)
 *   - Cross-semester splits (e.g., Tin học 6 Bài 9. An toàn thông tin trên Internet: 2t sau HK I + 1t đầu HK II)
 */

import { ALL_TEXTBOOKS, Lesson } from "../data/textbooks";
import { ALL_MATH_TEXTBOOKS } from "../data/math";
import { extractLessonKey } from "./excel-parser";
import type { CustomLessonConfig, ScopeConfigData } from "../components/ScopeConfigModal";

export interface FullYearLessonAllocation {
  id: string;
  lessonNumber: string;
  name: string;
  topicId: string;
  topicName: string;
  hk1First: number;
  hk1Second: number;
  hk2First: number;
  hk2Second: number;
}

export type PpctStageKey = "hk1First" | "hk1Second" | "hk2First" | "hk2Second";

export const FULL_YEAR_STORAGE_KEY = "TO_KTT_FULL_YEAR_PPCT_V1";

export const STANDARD_CURRICULUM_MAP: Record<
  string,
  Record<
    string,
    {
      hk1First: string[];
      hk1Second: string[];
      hk2First: string[];
      hk2Second: string[];
    }
  >
> = {
  "Tin học": {
    "6": {
      hk1First: ["g6_b1", "g6_b2", "g6_b3", "g6_b4", "g6_b5"],
      hk1Second: ["g6_b6", "g6_b7", "g6_b8", "g6_b9"],
      hk2First: ["g6_b10", "g6_b11", "g6_b12", "g6_b13"],
      hk2Second: ["g6_b14", "g6_b15", "g6_b16", "g6_b17"],
    },
    "7": {
      hk1First: ["g7_b1", "g7_b2", "g7_b3", "g7_b4", "g7_b5"],
      hk1Second: ["g7_b6", "g7_b7", "g7_b8", "g7_b9"],
      hk2First: ["g7_b10", "g7_b11", "g7_b12", "g7_b13"],
      hk2Second: ["g7_b14", "g7_b15", "g7_b16"],
    },
    "8": {
      hk1First: ["g8_b1", "g8_b2", "g8_b3", "g8_b4"],
      hk1Second: ["g8_b5", "g8_b6", "g8_b7", "g8_b8a", "g8_b9a"],
      hk2First: ["g8_b10a", "g8_b11a", "g8_b12", "g8_b13"],
      hk2Second: ["g8_b14", "g8_b15", "g8_b16"],
    },
    "9": {
      hk1First: ["g9_b1", "g9_b2", "g9_b3", "g9_b4"],
      hk1Second: ["g9_b5", "g9_b6", "g9_b7", "g9_b8"],
      hk2First: ["g9_b9a", "g9_b10a", "g9_b11a", "g9_b12a", "g9_b13a"],
      hk2Second: ["g9_b14", "g9_b15", "g9_b16", "g9_b17"],
    },
  },
  "Toán học": {
    "6": {
      hk1First: ["m6_b1", "m6_b2", "m6_b3", "m6_b4", "m6_b5", "m6_b6", "m6_b7", "m6_b8", "m6_b9", "m6_b10", "m6_b18", "m6_b19"],
      hk1Second: ["m6_b11", "m6_b12", "m6_b13", "m6_b14", "m6_b15", "m6_b16", "m6_b17", "m6_b20", "m6_b21", "m6_b22"],
      hk2First: ["m6_b23", "m6_b24", "m6_b25", "m6_b26", "m6_b27", "m6_b32", "m6_b33", "m6_b34", "m6_b35"],
      hk2Second: ["m6_b28", "m6_b29", "m6_b30", "m6_b31", "m6_b36", "m6_b37", "m6_b38", "m6_b39", "m6_b40", "m6_b41", "m6_b42", "m6_b43"],
    },
    "7": {
      hk1First: ["m7_b1", "m7_b2", "m7_b3", "m7_b4", "m7_b5", "m7_b6", "m7_b7", "m7_b8", "m7_b9", "m7_b10", "m7_b11"],
      hk1Second: ["m7_b12", "m7_b13", "m7_b14", "m7_b15", "m7_b16", "m7_b17", "m7_b18", "m7_b19"],
      hk2First: ["m7_b20", "m7_b21", "m7_b22", "m7_b23", "m7_b24", "m7_b25", "m7_b31", "m7_b32", "m7_b33"],
      hk2Second: ["m7_b26", "m7_b27", "m7_b28", "m7_b29", "m7_b30", "m7_b34", "m7_b35", "m7_b36", "m7_b37"],
    },
    "8": {
      hk1First: ["m8_b1", "m8_b2", "m8_b3", "m8_b4", "m8_b5", "m8_b6", "m8_b7", "m8_b8", "m8_b10", "m8_b11", "m8_b12"],
      hk1Second: ["m8_b9", "m8_b13", "m8_b14", "m8_b15", "m8_b16", "m8_b17", "m8_b18", "m8_b19", "m8_b20"],
      hk2First: ["m8_b21", "m8_b22", "m8_b23", "m8_b24", "m8_b33", "m8_b34", "m8_b35"],
      hk2Second: ["m8_b25", "m8_b26", "m8_b27", "m8_b28", "m8_b29", "m8_b30", "m8_b31", "m8_b32", "m8_b36", "m8_b37", "m8_b38", "m8_b39"],
    },
    "9": {
      hk1First: ["m9_b1", "m9_b2", "m9_b3", "m9_b4", "m9_b5", "m9_b6", "m9_b11", "m9_b12"],
      hk1Second: ["m9_b7", "m9_b8", "m9_b9", "m9_b10", "m9_b13", "m9_b14", "m9_b15", "m9_b16", "m9_b17"],
      hk2First: ["m9_b18", "m9_b19", "m9_b20", "m9_b21", "m9_b27", "m9_b28"],
      hk2Second: ["m9_b22", "m9_b23", "m9_b24", "m9_b25", "m9_b26", "m9_b29", "m9_b30", "m9_b31", "m9_b32"],
    },
  },
};

export function normalizeSubjectKey(subject: string): string {
  const s = (subject || "").toLowerCase().trim();
  if (s.includes("toán")) return "Toán học";
  if (s.includes("tin")) return "Tin học";
  return (subject || "Tin học").trim();
}

export function getFullYearStorageMapKey(subject: string, grade: string): string {
  return `${normalizeSubjectKey(subject)}__${String(grade || "6").trim()}`;
}

export function parsePeriodFlags(period: string): { isCuoiKy: boolean; isHk2: boolean } {
  const p = (period || "Giữa học kỳ I").trim();
  const lower = p.toLowerCase();
  const isCuoiKy = lower.includes("cuối");
  const isHk2 =
    p.includes("II") ||
    p.includes("2") ||
    lower.includes("kỳ ii") ||
    lower.includes("kì ii");
  return { isCuoiKy, isHk2 };
}

export function formatSplitBadgeText(alloc: Pick<FullYearLessonAllocation, "hk1First" | "hk1Second" | "hk2First" | "hk2Second">): string | undefined {
  const parts: string[] = [];
  if ((alloc.hk1First || 0) > 0) parts.push(`Đầu HK I: ${alloc.hk1First}t`);
  if ((alloc.hk1Second || 0) > 0) parts.push(`Sau HK I: ${alloc.hk1Second}t`);
  if ((alloc.hk2First || 0) > 0) parts.push(`Đầu HK II: ${alloc.hk2First}t`);
  if ((alloc.hk2Second || 0) > 0) parts.push(`Sau HK II: ${alloc.hk2Second}t`);
  return parts.length > 1 ? parts.join(" • ") : undefined;
}

export function buildDefaultFullYearPpct(subject: string, grade: string): FullYearLessonAllocation[] {
  const cleanSubject = normalizeSubjectKey(subject);
  const cleanGrade = String(grade || "6").trim();

  if (cleanSubject !== "Tin học" && cleanSubject !== "Toán học") {
    return [];
  }

  const tb =
    cleanSubject === "Toán học"
      ? ALL_MATH_TEXTBOOKS[cleanGrade] || ALL_MATH_TEXTBOOKS["6"] || { topics: [] }
      : ALL_TEXTBOOKS[cleanGrade] || ALL_TEXTBOOKS["6"] || { topics: [] };

  const allLessons: Lesson[] = [];
  if (tb && Array.isArray(tb.topics)) {
    tb.topics.forEach((t) => {
      if (Array.isArray(t.lessons)) {
        t.lessons.forEach((l) => allLessons.push(l));
      }
    });
  }

  const mapForGrade = STANDARD_CURRICULUM_MAP[cleanSubject]?.[cleanGrade];
  const hk1FirstSet = new Set(mapForGrade?.hk1First || []);
  const hk1SecondSet = new Set(mapForGrade?.hk1Second || []);
  const hk2FirstSet = new Set(mapForGrade?.hk2First || []);
  const hk2SecondSet = new Set(mapForGrade?.hk2Second || []);

  return allLessons.map((lesson) => {
    const p = lesson.periods || 2;
    return {
      id: lesson.id,
      lessonNumber: lesson.lessonNumber,
      name: lesson.name,
      topicId: lesson.topicId,
      topicName: lesson.topicName,
      hk1First: hk1FirstSet.has(lesson.id) ? p : 0,
      hk1Second: hk1SecondSet.has(lesson.id) ? p : 0,
      hk2First: hk2FirstSet.has(lesson.id) ? p : 0,
      hk2Second: hk2SecondSet.has(lesson.id) ? p : 0,
    };
  });
}

export function loadFullYearPpct(subject: string, grade: string): FullYearLessonAllocation[] | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(FULL_YEAR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const key = getFullYearStorageMapKey(subject, grade);
    const list = parsed?.[key];
    if (Array.isArray(list) && list.length > 0) {
      return list;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveFullYearPpct(subject: string, grade: string, lessons: FullYearLessonAllocation[]): void {
  try {
    if (typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(FULL_YEAR_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const key = getFullYearStorageMapKey(subject, grade);
    parsed[key] = lessons;
    localStorage.setItem(FULL_YEAR_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

export function clearFullYearPpct(subject: string, grade: string): void {
  try {
    if (typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(FULL_YEAR_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const key = getFullYearStorageMapKey(subject, grade);
    delete parsed[key];
    localStorage.setItem(FULL_YEAR_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

/**
 * Returns the saved full-year PPCT if present, otherwise builds the standard default
 * and overlays any custom edits currently active in `activeScope`.
 */
export function getEffectiveFullYearPpct(
  subject: string,
  grade: string,
  period?: string,
  activeScope?: ScopeConfigData | null
): FullYearLessonAllocation[] {
  const saved = loadFullYearPpct(subject, grade);
  const base = saved ? JSON.parse(JSON.stringify(saved)) as FullYearLessonAllocation[] : buildDefaultFullYearPpct(subject, grade);

  if (!activeScope || !period) return base;

  // If the user has not saved a full-year table yet, merge any activeScope custom edits into the current period's stages
  if (!saved && activeScope.mode === "custom") {
    return mergeScopeIntoFullYear(base, activeScope, period);
  }
  return base;
}

/**
 * Overlays edits from a single-period `ScopeConfigData` onto the matching stages of a full-year table
 * without touching the other semester's periods.
 */
export function mergeScopeIntoFullYear(
  fullYear: FullYearLessonAllocation[],
  scope: ScopeConfigData,
  period: string
): FullYearLessonAllocation[] {
  const { isCuoiKy, isHk2 } = parsePeriodFlags(period);
  const firstStage: PpctStageKey = isHk2 ? "hk2First" : "hk1First";
  const secondStage: PpctStageKey = isHk2 ? "hk2Second" : "hk1Second";

  const next: FullYearLessonAllocation[] = fullYear.map((row) => ({
    ...row,
    [firstStage]: 0,
    ...(isCuoiKy ? { [secondStage]: 0 } : {}),
  }));

  const findIndex = (item: CustomLessonConfig): number => {
    const cleanId = String(item.id || "").replace(/_(first|second)(_\d+)?$/, "");
    const key = extractLessonKey(item.name);
    let idx = next.findIndex((r) => r.id === cleanId || r.id === item.id);
    if (idx === -1) {
      idx = next.findIndex((r) => extractLessonKey(r.name) === key);
    }
    return idx;
  };

  const applyList = (list: CustomLessonConfig[], stageKey: PpctStageKey) => {
    (list || []).forEach((item) => {
      if (!item.selected) return;
      const periods = Math.max(1, Number(item.periods) || 1);
      const idx = findIndex(item);
      if (idx !== -1) {
        next[idx] = {
          ...next[idx],
          [stageKey]: periods,
        };
      } else {
        const cleanId = String(item.id || "").replace(/_(first|second)(_\d+)?$/, "") || `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        next.push({
          id: cleanId,
          lessonNumber: item.lessonNumber || "Bài",
          name: item.name,
          topicId: item.topicId || "custom_topic",
          topicName: item.topicName || "Chủ đề chung",
          hk1First: stageKey === "hk1First" ? periods : 0,
          hk1Second: stageKey === "hk1Second" ? periods : 0,
          hk2First: stageKey === "hk2First" ? periods : 0,
          hk2Second: stageKey === "hk2Second" ? periods : 0,
        });
      }
    });
  };

  applyList(scope.firstHalfLessons || [], firstStage);
  if (isCuoiKy) {
    applyList(scope.secondHalfLessons || [], secondStage);
  }

  return next;
}

/**
 * Derives the exact `ScopeConfigData` for any selected `period` from a 4-stage full-year PPCT table.
 */
export function deriveScopeFromFullYear(
  fullYear: FullYearLessonAllocation[],
  subject: string,
  grade: string,
  period: string,
  options?: {
    mode?: "default" | "custom";
    quickNoteText?: string;
    savedPpctName?: string;
    savedPpctId?: string;
  }
): ScopeConfigData {
  const cleanSubject = normalizeSubjectKey(subject);
  const cleanGrade = String(grade || "6").trim();
  const cleanPeriod = (period || "Giữa học kỳ I").trim();
  const { isCuoiKy, isHk2 } = parsePeriodFlags(cleanPeriod);

  const firstStage: PpctStageKey = isHk2 ? "hk2First" : "hk1First";
  const secondStage: PpctStageKey = isHk2 ? "hk2Second" : "hk1Second";

  const firstHalfLessons: CustomLessonConfig[] = [];
  const secondHalfLessons: CustomLessonConfig[] = [];

  fullYear.forEach((row) => {
    const pFirst = Math.max(0, Math.floor(Number(row[firstStage]) || 0));
    const pSecond = Math.max(0, Math.floor(Number(row[secondStage]) || 0));
    const badge = formatSplitBadgeText(row);

    if (pFirst > 0) {
      firstHalfLessons.push({
        id: `${row.id}_first`,
        lessonNumber: row.lessonNumber,
        name: row.name,
        topicId: row.topicId,
        topicName: row.topicName,
        periods: pFirst,
        selected: true,
        halfGroup: "firstHalf",
        splitNote: badge,
      });
    }

    if (isCuoiKy && pSecond > 0) {
      secondHalfLessons.push({
        id: `${row.id}_second`,
        lessonNumber: row.lessonNumber,
        name: row.name,
        topicId: row.topicId,
        topicName: row.topicName,
        periods: pSecond,
        selected: true,
        halfGroup: "secondHalf",
        splitNote: badge,
      });
    }
  });

  return {
    mode: options?.mode || "custom",
    subject: cleanSubject,
    grade: cleanGrade,
    period: cleanPeriod,
    firstHalfLessons,
    secondHalfLessons,
    quickNoteText: options?.quickNoteText || "",
    savedPpctName: options?.savedPpctName,
    savedPpctId: options?.savedPpctId,
  };
}

/**
 * Updates a single lesson's 4-stage period allocation, saves the full-year PPCT,
 * and returns the updated `ScopeConfigData` for the currently active `period`.
 */
export function updateLessonFourStageAllocation(
  subject: string,
  grade: string,
  period: string,
  activeScope: ScopeConfigData,
  lesson: Pick<CustomLessonConfig, "id" | "lessonNumber" | "name" | "topicId" | "topicName">,
  stages: { hk1First: number; hk1Second: number; hk2First: number; hk2Second: number }
): { fullYear: FullYearLessonAllocation[]; scope: ScopeConfigData } {
  const currentFullYear = getEffectiveFullYearPpct(subject, grade, period, activeScope);
  const cleanId = String(lesson.id || "").replace(/_(first|second)(_\d+)?$/, "");
  const key = extractLessonKey(lesson.name);

  let idx = currentFullYear.findIndex((r) => r.id === cleanId || r.id === lesson.id);
  if (idx === -1) {
    idx = currentFullYear.findIndex((r) => extractLessonKey(r.name) === key);
  }

  const sanitized = {
    hk1First: Math.max(0, Math.min(20, Math.floor(Number(stages.hk1First) || 0))),
    hk1Second: Math.max(0, Math.min(20, Math.floor(Number(stages.hk1Second) || 0))),
    hk2First: Math.max(0, Math.min(20, Math.floor(Number(stages.hk2First) || 0))),
    hk2Second: Math.max(0, Math.min(20, Math.floor(Number(stages.hk2Second) || 0))),
  };

  if (idx !== -1) {
    currentFullYear[idx] = {
      ...currentFullYear[idx],
      ...sanitized,
    };
  } else {
    currentFullYear.push({
      id: cleanId || `custom_${Date.now()}`,
      lessonNumber: lesson.lessonNumber || "Bài",
      name: lesson.name,
      topicId: lesson.topicId || "custom_topic",
      topicName: lesson.topicName || "Chủ đề chung",
      ...sanitized,
    });
  }

  saveFullYearPpct(subject, grade, currentFullYear);
  const scope = deriveScopeFromFullYear(currentFullYear, subject, grade, period, {
    mode: "custom",
    quickNoteText: activeScope.quickNoteText,
    savedPpctName: activeScope.savedPpctName,
    savedPpctId: activeScope.savedPpctId,
  });

  return { fullYear: currentFullYear, scope };
}
