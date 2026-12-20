import React, { useState, useEffect } from "react";
import { 
  X, 
  Check, 
  Plus, 
  Minus, 
  RotateCcw, 
  Sparkles, 
  BookOpen, 
  Info, 
  Sliders, 
  CheckCircle2,
  FileText,
  AlertCircle,
  Save,
  Trash2,
  FolderOpen,
  ArrowRightLeft,
  Search,
  Download,
  Upload,
  Layers,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Edit3,
  Split,
  Loader2,
  Wand2
} from "lucide-react";
import { ALL_TEXTBOOKS, Lesson } from "../data/textbooks";
import { ALL_MATH_TEXTBOOKS } from "../data/math";
import { 
  SavedPpctRecord, 
  fetchAllSavedPpct, 
  savePpctPermanently, 
  deleteSavedPpct, 
  getAllSubjectCatalogLessons,
  exportPpctAsJson
} from "../lib/ppctClient";
import { parsePpctLessonsFromExcel, parseFullYearPpctFromExcel, extractSmartTextFromExcel, extractLessonKey } from "../lib/excel-parser";
import { scanPpctClientFallback } from "../lib/client-ai-fallback";
import {
  FullYearLessonAllocation,
  PpctStageKey,
  buildDefaultFullYearPpct,
  getEffectiveFullYearPpct,
  loadFullYearPpct,
  saveFullYearPpct,
  clearFullYearPpct,
  deriveScopeFromFullYear,
  mergeScopeIntoFullYear,
  formatSplitBadgeText,
  parsePeriodFlags
} from "../lib/ppctFullYear";

export interface CustomLessonConfig {
  id: string;
  lessonNumber: string;
  name: string;
  topicId: string;
  topicName: string;
  periods: number;
  selected: boolean;
  halfGroup: "firstHalf" | "secondHalf";
  splitNote?: string;
}

export interface ScopeConfigData {
  mode: "default" | "custom";
  subject?: string;
  grade?: string;
  period?: string;
  firstHalfLessons: CustomLessonConfig[];
  secondHalfLessons: CustomLessonConfig[];
  quickNoteText?: string;
  savedPpctName?: string;
  savedPpctId?: string;
}

interface ScopeConfigModalProps {
  subject?: string;
  isOpen: boolean;
  onClose: () => void;
  grade: string;
  period: string;
  scopeConfig: ScopeConfigData;
  onSaveScope: (newConfig: ScopeConfigData) => void;
  referenceFiles?: { base64: string; mimeType: string; name: string }[];
  userApiKeys?: any[];
  userCode?: string;
}

const STANDARD_CURRICULUM_MAP: Record<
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

export function getDefaultScopeForPeriod(subject: string, grade: string, period: string): ScopeConfigData {
  const cleanSubject = subject?.toLowerCase().trim().includes("toán") ? "Toán học" : "Tin học";
  const cleanGrade = ["6", "7", "8", "9"].includes(String(grade).trim()) ? String(grade).trim() : "6";
  const cleanPeriod = (period || "Giữa học kỳ I").trim();

  const isCuoiKy = cleanPeriod.toLowerCase().includes("cuối");
  const isHk2 =
    cleanPeriod.includes("II") ||
    cleanPeriod.includes("2") ||
    cleanPeriod.toLowerCase().includes("kỳ ii") ||
    cleanPeriod.toLowerCase().includes("kì ii");
  const isHk1 = !isHk2;

  if (subject !== "Tin học" && subject !== "Toán học" && !subject?.toLowerCase().includes("toán") && !subject?.toLowerCase().includes("tin")) {
    return {
      mode: "default",
      subject,
      grade: cleanGrade,
      period: cleanPeriod,
      firstHalfLessons: [],
      secondHalfLessons: [],
      quickNoteText: ""
    };
  }

  const tb = cleanSubject === "Toán học"
    ? (ALL_MATH_TEXTBOOKS[cleanGrade] || ALL_MATH_TEXTBOOKS["6"] || { topics: [] })
    : (ALL_TEXTBOOKS[cleanGrade] || ALL_TEXTBOOKS["6"] || { topics: [] });

  const allLessons: Lesson[] = [];
  if (tb && Array.isArray(tb.topics)) {
    tb.topics.forEach(t => {
      if (Array.isArray(t.lessons)) {
        t.lessons.forEach(l => allLessons.push(l));
      }
    });
  }

  const mapForGrade = STANDARD_CURRICULUM_MAP[cleanSubject]?.[cleanGrade];
  const firstIds = new Set<string>(
    mapForGrade ? (isHk1 ? mapForGrade.hk1First : mapForGrade.hk2First) : []
  );
  const secondIds = new Set<string>(
    mapForGrade ? (isHk1 ? mapForGrade.hk1Second : mapForGrade.hk2Second) : []
  );

  const firstHalfList: CustomLessonConfig[] = [];
  const secondHalfList: CustomLessonConfig[] = [];

  allLessons.forEach((lesson) => {
    const isFirstHalf = firstIds.has(lesson.id);
    const isSecondHalf = secondIds.has(lesson.id);
    const defaultPeriods = lesson.periods || 2;

    if (!isCuoiKy) {
      if (isFirstHalf) {
        firstHalfList.push({
          id: lesson.id,
          lessonNumber: lesson.lessonNumber,
          name: lesson.name,
          topicId: lesson.topicId,
          topicName: lesson.topicName,
          periods: defaultPeriods,
          selected: true,
          halfGroup: "firstHalf"
        });
      }
    } else {
      if (isFirstHalf) {
        firstHalfList.push({
          id: lesson.id,
          lessonNumber: lesson.lessonNumber,
          name: lesson.name,
          topicId: lesson.topicId,
          topicName: lesson.topicName,
          periods: defaultPeriods,
          selected: true,
          halfGroup: "firstHalf"
        });
      }
      if (isSecondHalf) {
        secondHalfList.push({
          id: lesson.id,
          lessonNumber: lesson.lessonNumber,
          name: lesson.name,
          topicId: lesson.topicId,
          topicName: lesson.topicName,
          periods: defaultPeriods,
          selected: true,
          halfGroup: "secondHalf"
        });
      }
    }
  });

  return {
    mode: "default",
    subject: cleanSubject,
    grade: cleanGrade,
    period: cleanPeriod,
    firstHalfLessons: firstHalfList,
    secondHalfLessons: secondHalfList,
    quickNoteText: ""
  };
}

export function isScopeMatchingSelection(
  scope: ScopeConfigData | null | undefined,
  subject: string,
  grade: string,
  period: string
): boolean {
  if (!scope) return false;
  const cleanSubject = subject?.toLowerCase().trim().includes("toán") ? "Toán học" : "Tin học";
  const cleanGrade = String(grade || "6").trim();
  const cleanPeriod = (period || "Giữa học kỳ I").trim();
  const isCuoiKy = cleanPeriod.toLowerCase().includes("cuối");

  if (scope.subject && scope.subject !== cleanSubject) return false;
  if (scope.grade && String(scope.grade).trim() !== cleanGrade) return false;
  if (scope.period && scope.period.trim() !== cleanPeriod) return false;

  const firstList = scope.firstHalfLessons || [];
  const secondList = scope.secondHalfLessons || [];
  if (firstList.length === 0 && secondList.length === 0) return false;

  // Check if Cuối kỳ vs Giữa kỳ structure matches
  if (isCuoiKy && secondList.length === 0) return false;
  if (!isCuoiKy && secondList.length > 0) return false;

  // Verify standard lesson ID prefix (e.g. g6_, g7_, m6_, m7_) and semester lesson membership
  const expectedPrefix = cleanSubject === "Toán học" ? `m${cleanGrade}_` : `g${cleanGrade}_`;
  const allItems = [...firstList, ...secondList];
  for (const item of allItems) {
    const prefixMatch = String(item.id || "").match(/^([gm][6-9]_)/);
    if (prefixMatch && prefixMatch[1] !== expectedPrefix) {
      return false;
    }
  }

  // If scope has no explicit period tag, verify firstHalfLessons belong to the right semester (HK1 vs HK2)
  if (!scope.period) {
    const defScope = getDefaultScopeForPeriod(cleanSubject, cleanGrade, cleanPeriod);
    const defFirstIds = new Set(defScope.firstHalfLessons.map(l => l.id));
    const hasOverlap = firstList.some(l => {
      const rawId = String(l.id || "").replace(/_(first|second).*$/, "");
      return defFirstIds.has(rawId);
    });
    if (!hasOverlap) return false;
  }

  return true;
}

export function getMatchingScopeForSelection(
  subject: string,
  grade: string,
  period: string
): ScopeConfigData {
  const cleanSubject = subject?.toLowerCase().trim().includes("toán") ? "Toán học" : "Tin học";
  const cleanGrade = String(grade || "6").trim();
  const cleanPeriod = (period || "Giữa học kỳ I").trim();

  // 1. First check if the teacher has a saved 4-stage Full-Year PPCT for this subject & grade
  try {
    const fullYear = loadFullYearPpct(cleanSubject, cleanGrade);
    if (fullYear && fullYear.length > 0) {
      const derived = deriveScopeFromFullYear(fullYear, cleanSubject, cleanGrade, cleanPeriod, {
        mode: "custom",
      });
      if (derived.firstHalfLessons.length > 0 || derived.secondHalfLessons.length > 0) {
        return derived;
      }
    }
  } catch {}

  // 2. Fallback to permanently saved single-period PPCT preset
  try {
    const raw = localStorage.getItem("TO_KTT_SAVED_PPCT_LIST_V2");
    if (raw) {
      const savedList = JSON.parse(raw);
      if (Array.isArray(savedList)) {
        const matched = savedList.find(
          (r: any) =>
            r &&
            r.subject === cleanSubject &&
            String(r.grade).trim() === cleanGrade &&
            String(r.period).trim() === cleanPeriod &&
            r.scopeConfig &&
            Array.isArray(r.scopeConfig.firstHalfLessons) &&
            r.scopeConfig.firstHalfLessons.length > 0
        );
        if (matched) {
          return {
            ...JSON.parse(JSON.stringify(matched.scopeConfig)),
            mode: "custom",
            subject: cleanSubject,
            grade: cleanGrade,
            period: cleanPeriod,
            savedPpctName: matched.name,
            savedPpctId: matched.id,
          };
        }
      }
    }
  } catch {}

  return getDefaultScopeForPeriod(cleanSubject, cleanGrade, cleanPeriod);
}

export default function ScopeConfigModal({
  subject = "Tin học",
  isOpen,
  onClose,
  grade,
  period,
  scopeConfig,
  onSaveScope,
  referenceFiles = [],
  userApiKeys = [],
  userCode
}: ScopeConfigModalProps) {
  const isCuoiKy = period.includes("Cuối");

  const [mode, setMode] = useState<"default" | "custom">(scopeConfig.mode || "default");
  const [firstHalf, setFirstHalf] = useState<CustomLessonConfig[]>([]);
  const [secondHalf, setSecondHalf] = useState<CustomLessonConfig[]>([]);
  const [fullYearRows, setFullYearRows] = useState<FullYearLessonAllocation[]>([]);
  const [fullYearSearch, setFullYearSearch] = useState<string>("");
  const [focusedLessonKey, setFocusedLessonKey] = useState<string>("");
  const [quickInputText, setQuickInputText] = useState<string>("");
  const [currentPpctName, setCurrentPpctName] = useState<string>(scopeConfig.savedPpctName || "");
  const [currentPpctId, setCurrentPpctId] = useState<string>(scopeConfig.savedPpctId || "");

  // Tabs: "fullYear" (4-stage full-year table), "interactive" (Current period), "quickText" (Text input), "library" (Saved PPCT Presets)
  const [activeTab, setActiveTab] = useState<"fullYear" | "interactive" | "quickText" | "library">("fullYear");

  // Catalog Browser Modal / Drawer state
  const [showCatalogModal, setShowCatalogModal] = useState<boolean>(false);
  const [catalogSearch, setCatalogSearch] = useState<string>("");
  const [catalogTargetGroup, setCatalogTargetGroup] = useState<"first" | "second">("first");

  // Custom Lesson Modal state
  const [showCustomLessonModal, setShowCustomLessonModal] = useState<boolean>(false);
  const [customLessonName, setCustomLessonName] = useState<string>("");
  const [customLessonTopic, setCustomLessonTopic] = useState<string>("");
  const [customLessonPeriods, setCustomLessonPeriods] = useState<number>(2);
  const [customLessonTargetGroup, setCustomLessonTargetGroup] = useState<"first" | "second">("first");

  // Save As Permanent Modal state
  const [showSavePresetModal, setShowSavePresetModal] = useState<boolean>(false);
  const [savePresetName, setSavePresetName] = useState<string>("");
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string>("");

  // AI PPCT Scan state
  const [isAiScanningPpct, setIsAiScanningPpct] = useState<boolean>(false);
  const [aiScanError, setAiScanError] = useState<string>("");

  // Saved PPCT Library List
  const [savedPresets, setSavedPresets] = useState<SavedPpctRecord[]>([]);
  const [loadingPresets, setLoadingPresets] = useState<boolean>(false);

  // Sync state when opened or grade/period/subject changed
  useEffect(() => {
    if (isOpen) {
      let resolvedScope: ScopeConfigData;
      if (isScopeMatchingSelection(scopeConfig, subject, grade, period)) {
        resolvedScope = scopeConfig;
      } else {
        resolvedScope = getMatchingScopeForSelection(subject, grade, period);
      }
      setMode(resolvedScope.mode || "default");
      setFirstHalf(JSON.parse(JSON.stringify(resolvedScope.firstHalfLessons || [])));
      setSecondHalf(JSON.parse(JSON.stringify(resolvedScope.secondHalfLessons || [])));
      setQuickInputText(resolvedScope.quickNoteText || "");
      setCurrentPpctName(resolvedScope.savedPpctName || "");
      setCurrentPpctId(resolvedScope.savedPpctId || "");
      setFullYearRows(getEffectiveFullYearPpct(subject, grade, period, resolvedScope));
      setFocusedLessonKey("");
      loadSavedPresets();
    }
  }, [isOpen, grade, period, scopeConfig, subject]);

  const loadSavedPresets = async () => {
    setLoadingPresets(true);
    try {
      const list = await fetchAllSavedPpct({ subject, grade });
      setSavedPresets(list);
    } catch (e) {
      console.error("Error loading saved PPCTs:", e);
    } finally {
      setLoadingPresets(false);
    }
  };

  if (!isOpen) return null;

  // Helpers to update lessons
  const handleToggleLesson = (listType: "first" | "second", id: string) => {
    setMode("custom");
    if (listType === "first") {
      setFirstHalf(prev => prev.map(l => l.id === id ? { ...l, selected: !l.selected } : l));
    } else {
      setSecondHalf(prev => prev.map(l => l.id === id ? { ...l, selected: !l.selected } : l));
    }
  };

  const handlePeriodChange = (listType: "first" | "second", id: string, delta: number) => {
    setMode("custom");
    const updater = (list: CustomLessonConfig[]) => list.map(l => {
      if (l.id === id) {
        const nextP = Math.max(1, Math.min(20, (l.periods || 1) + delta));
        return { ...l, periods: nextP };
      }
      return l;
    });

    if (listType === "first") {
      setFirstHalf(updater);
    } else {
      setSecondHalf(updater);
    }
  };

  const handleSetPeriodDirect = (listType: "first" | "second", id: string, val: number) => {
    setMode("custom");
    const valid = Math.max(1, Math.min(20, Math.floor(val) || 1));
    const updater = (list: CustomLessonConfig[]) => list.map(l => l.id === id ? { ...l, periods: valid } : l);
    if (listType === "first") setFirstHalf(updater);
    else setSecondHalf(updater);
  };

  const handleRemoveLesson = (listType: "first" | "second", id: string) => {
    setMode("custom");
    if (listType === "first") {
      setFirstHalf(prev => prev.filter(l => l.id !== id));
    } else {
      setSecondHalf(prev => prev.filter(l => l.id !== id));
    }
  };

  // Helper to check if a lesson is split across both halves (e.g., Bài 12: 1t nửa đầu + 2t nửa sau)
  const getSplitPartner = (listType: "first" | "second", item: CustomLessonConfig): CustomLessonConfig | undefined => {
    const key = extractLessonKey(item.name);
    const otherList = listType === "first" ? secondHalf : firstHalf;
    return otherList.find((l) => extractLessonKey(l.name) === key || l.name.trim().toLowerCase() === item.name.trim().toLowerCase());
  };

  // Split a lesson across BOTH halves flexibly (e.g. 3 tiết -> 1 tiết nửa đầu + 2 tiết nửa sau)
  const handleSplitLessonAcrossHalves = (fromGroup: "first" | "second", item: CustomLessonConfig) => {
    setMode("custom");
    const partner = getSplitPartner(fromGroup, item);
    if (partner) {
      setSaveSuccessNotice(`"${item.name}" đã có mặt ở cả 2 nửa kỳ (${fromGroup === "first" ? item.periods : partner.periods} tiết nửa đầu + ${fromGroup === "second" ? item.periods : partner.periods} tiết nửa sau). Bạn có thể chỉnh số tiết trực tiếp ở mỗi bên.`);
      setTimeout(() => setSaveSuccessNotice(""), 4500);
      return;
    }

    const totalP = Math.max(1, item.periods || 2);
    const firstP = totalP >= 2 ? 1 : 1;
    const secondP = totalP >= 2 ? totalP - 1 : 1;
    const cleanBaseId = item.id.replace(/_(first|second)(_\d+)?$/, "");
    const ts = Date.now().toString().slice(-4);

    if (fromGroup === "first") {
      setFirstHalf((prev) =>
        prev.map((l) =>
          l.id === item.id
            ? { ...l, periods: firstP, selected: true, splitNote: `Phần nửa đầu (${firstP} tiết)` }
            : l
        )
      );
      const partnerItem: CustomLessonConfig = {
        ...item,
        id: `${cleanBaseId}_second_${ts}`,
        periods: secondP,
        selected: true,
        halfGroup: "secondHalf",
        splitNote: `Phần nửa sau (${secondP} tiết)`,
      };
      setSecondHalf((prev) => [partnerItem, ...prev]);
      setSaveSuccessNotice(`Đã chia "${item.name}" sang cả 2 nửa kỳ: ${firstP} tiết Nửa đầu + ${secondP} tiết Nửa sau!`);
    } else {
      setSecondHalf((prev) =>
        prev.map((l) =>
          l.id === item.id
            ? { ...l, periods: secondP, selected: true, splitNote: `Phần nửa sau (${secondP} tiết)` }
            : l
        )
      );
      const partnerItem: CustomLessonConfig = {
        ...item,
        id: `${cleanBaseId}_first_${ts}`,
        periods: firstP,
        selected: true,
        halfGroup: "firstHalf",
        splitNote: `Phần nửa đầu (${firstP} tiết)`,
      };
      setFirstHalf((prev) => [...prev, partnerItem]);
      setSaveSuccessNotice(`Đã chia "${item.name}" sang cả 2 nửa kỳ: ${firstP} tiết Nửa đầu + ${secondP} tiết Nửa sau!`);
    }
    setTimeout(() => setSaveSuccessNotice(""), 4500);
  };

  const handleMoveLessonToOtherGroup = (fromGroup: "first" | "second", item: CustomLessonConfig) => {
    setMode("custom");
    const key = extractLessonKey(item.name);
    if (fromGroup === "first") {
      setFirstHalf(prev => prev.filter(l => l.id !== item.id));
      const existing = secondHalf.find(l => extractLessonKey(l.name) === key || l.name === item.name);
      if (existing) {
        // Merge periods into existing second-half entry
        setSecondHalf(prev => prev.map(l => l.id === existing.id ? { ...l, periods: Math.min(20, (l.periods || 1) + (item.periods || 1)), splitNote: undefined } : l));
      } else {
        const movedItem: CustomLessonConfig = {
          ...item,
          halfGroup: "secondHalf",
          splitNote: undefined,
          id: `${item.id.replace(/_(first|second)(_\d+)?$/, "")}_second_${Date.now().toString().slice(-4)}`
        };
        setSecondHalf(prev => [...prev, movedItem]);
      }
    } else {
      setSecondHalf(prev => prev.filter(l => l.id !== item.id));
      const existing = firstHalf.find(l => extractLessonKey(l.name) === key || l.name === item.name);
      if (existing) {
        setFirstHalf(prev => prev.map(l => l.id === existing.id ? { ...l, periods: Math.min(20, (l.periods || 1) + (item.periods || 1)), splitNote: undefined } : l));
      } else {
        const movedItem: CustomLessonConfig = {
          ...item,
          halfGroup: "firstHalf",
          splitNote: undefined,
          id: `${item.id.replace(/_(first|second)(_\d+)?$/, "")}_first_${Date.now().toString().slice(-4)}`
        };
        setFirstHalf(prev => [...prev, movedItem]);
      }
    }
  };

  const handleResetToStandard = () => {
    clearFullYearPpct(subject, grade);
    const def = getDefaultScopeForPeriod(subject, grade, period);
    setMode("default");
    setFirstHalf(def.firstHalfLessons);
    setSecondHalf(def.secondHalfLessons);
    setFullYearRows(buildDefaultFullYearPpct(subject, grade));
    setQuickInputText("");
    setCurrentPpctName("");
    setCurrentPpctId("");
  };

  // Sync full-year 4-stage table edits directly into firstHalf & secondHalf for the active period
  const syncFromFullYearRows = (nextRows: FullYearLessonAllocation[]) => {
    setFullYearRows(nextRows);
    setMode("custom");
    const derived = deriveScopeFromFullYear(nextRows, subject, grade, period, {
      mode: "custom",
      quickNoteText: quickInputText,
      savedPpctName: currentPpctName,
      savedPpctId: currentPpctId,
    });
    setFirstHalf(derived.firstHalfLessons);
    setSecondHalf(derived.secondHalfLessons);
  };

  const handleUpdateFullYearStage = (rowId: string, stageKey: PpctStageKey, nextVal: number) => {
    const safeVal = Math.max(0, Math.min(20, Math.floor(nextVal) || 0));
    const nextRows = fullYearRows.map((row) =>
      row.id === rowId ? { ...row, [stageKey]: safeVal } : row
    );
    syncFromFullYearRows(nextRows);
  };

  const handleDeleteFullYearRow = (rowId: string) => {
    const nextRows = fullYearRows.filter((row) => row.id !== rowId);
    syncFromFullYearRows(nextRows);
  };

  const handleJumpToFullYearForLesson = (lesson: CustomLessonConfig) => {
    const synced = mergeScopeIntoFullYear(
      fullYearRows,
      { mode: "custom", subject, grade, period, firstHalfLessons: firstHalf, secondHalfLessons: secondHalf },
      period
    );
    setFullYearRows(synced);
    setFocusedLessonKey(extractLessonKey(lesson.name));
    setFullYearSearch("");
    setActiveTab("fullYear");
  };

  const handleSelectAll = (listType: "first" | "second", selectState: boolean) => {
    setMode("custom");
    if (listType === "first") {
      setFirstHalf(prev => prev.map(l => ({ ...l, selected: selectState })));
    } else {
      setSecondHalf(prev => prev.map(l => ({ ...l, selected: selectState })));
    }
  };

  // Add lesson from Catalog (supports adding to first, second, or split across both halves)
  const handleAddLessonFromCatalog = (lesson: Lesson, targetGroup: "first" | "second" | "both", defaultPeriods: number = 2) => {
    setMode("custom");
    const ts = Date.now().toString().slice(-4);
    if (targetGroup === "both") {
      const totalP = Math.max(2, defaultPeriods || 2);
      const firstP = 1;
      const secondP = Math.max(1, totalP - 1);
      if (!firstHalf.some(l => extractLessonKey(l.name) === extractLessonKey(lesson.name))) {
        setFirstHalf(prev => [...prev, {
          id: `${lesson.id}_first_${ts}`,
          lessonNumber: lesson.lessonNumber || "Bài học",
          name: lesson.name,
          topicId: lesson.topicId,
          topicName: lesson.topicName,
          periods: firstP,
          selected: true,
          halfGroup: "firstHalf",
          splitNote: `Phần nửa đầu (${firstP} tiết)`
        }]);
      }
      if (!secondHalf.some(l => extractLessonKey(l.name) === extractLessonKey(lesson.name))) {
        setSecondHalf(prev => [...prev, {
          id: `${lesson.id}_second_${ts}`,
          lessonNumber: lesson.lessonNumber || "Bài học",
          name: lesson.name,
          topicId: lesson.topicId,
          topicName: lesson.topicName,
          periods: secondP,
          selected: true,
          halfGroup: "secondHalf",
          splitNote: `Phần nửa sau (${secondP} tiết)`
        }]);
      }
      setSaveSuccessNotice(`Đã thêm & chia "${lesson.name}" vào cả 2 nửa kỳ (${firstP} tiết nửa đầu + ${secondP} tiết nửa sau).`);
      setTimeout(() => setSaveSuccessNotice(""), 4000);
      return;
    }

    const newItem: CustomLessonConfig = {
      id: `${lesson.id}_${targetGroup}_${ts}`,
      lessonNumber: lesson.lessonNumber || "Bài học",
      name: lesson.name,
      topicId: lesson.topicId,
      topicName: lesson.topicName,
      periods: defaultPeriods,
      selected: true,
      halfGroup: targetGroup === "first" ? "firstHalf" : "secondHalf"
    };

    if (targetGroup === "first") {
      if (!firstHalf.some(l => extractLessonKey(l.name) === extractLessonKey(lesson.name))) {
        setFirstHalf(prev => [...prev, newItem]);
      }
    } else {
      if (!secondHalf.some(l => extractLessonKey(l.name) === extractLessonKey(lesson.name))) {
        setSecondHalf(prev => [...prev, newItem]);
      }
    }
  };

  // Add custom typed lesson
  const handleCreateCustomLesson = () => {
    if (!customLessonName.trim()) return;
    setMode("custom");
    const newItem: CustomLessonConfig = {
      id: `custom_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      lessonNumber: "Bài bổ sung",
      name: customLessonName.trim(),
      topicId: "custom",
      topicName: customLessonTopic.trim() || `Chuyên đề / Ôn tập môn ${subject}`,
      periods: Math.max(1, customLessonPeriods || 1),
      selected: true,
      halfGroup: customLessonTargetGroup === "first" ? "firstHalf" : "secondHalf"
    };

    if (customLessonTargetGroup === "first") {
      setFirstHalf(prev => [...prev, newItem]);
    } else {
      setSecondHalf(prev => [...prev, newItem]);
    }

    const { isHk2 } = parsePeriodFlags(period);
    const p = Math.max(1, customLessonPeriods || 1);
    setFullYearRows((prev) => [
      ...prev,
      {
        id: newItem.id,
        lessonNumber: newItem.lessonNumber,
        name: newItem.name,
        topicId: newItem.topicId,
        topicName: newItem.topicName,
        hk1First: !isHk2 && customLessonTargetGroup === "first" ? p : 0,
        hk1Second: !isHk2 && customLessonTargetGroup === "second" ? p : 0,
        hk2First: isHk2 && customLessonTargetGroup === "first" ? p : 0,
        hk2Second: isHk2 && customLessonTargetGroup === "second" ? p : 0,
      },
    ]);

    setCustomLessonName("");
    setCustomLessonTopic("");
    setCustomLessonPeriods(2);
    setShowCustomLessonModal(false);
  };

  // Save current PPCT permanently
  const handleOpenSavePresetModal = () => {
    const defaultName = currentPpctName || `PPCT ${subject} ${grade} - ${period} (${new Date().toLocaleDateString("vi-VN")})`;
    setSavePresetName(defaultName);
    setShowSavePresetModal(true);
  };

  const handleConfirmSavePreset = async () => {
    if (!savePresetName.trim()) return;
    const record: SavedPpctRecord = {
      id: currentPpctId || `ppct_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: savePresetName.trim(),
      subject,
      grade,
      period,
      isPermanent: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      scopeConfig: {
        mode: "custom",
        subject,
        grade,
        period,
        firstHalfLessons: firstHalf,
        secondHalfLessons: secondHalf,
        quickNoteText: quickInputText
      }
    };

    const saved = await savePpctPermanently(record);
    setCurrentPpctName(saved.name);
    setCurrentPpctId(saved.id);
    setMode("custom");
    setShowSavePresetModal(false);
    setSaveSuccessNotice(`Đã lưu vĩnh viễn bản PPCT "${saved.name}" lên ứng dụng thành công!`);
    loadSavedPresets();
    setTimeout(() => setSaveSuccessNotice(""), 4000);
  };

  // Apply a saved preset
  const handleApplyPreset = (preset: SavedPpctRecord) => {
    setMode("custom");
    if (preset.scopeConfig) {
      setFirstHalf(JSON.parse(JSON.stringify(preset.scopeConfig.firstHalfLessons || [])));
      setSecondHalf(JSON.parse(JSON.stringify(preset.scopeConfig.secondHalfLessons || [])));
      setQuickInputText(preset.scopeConfig.quickNoteText || "");
    }
    setCurrentPpctName(preset.name);
    setCurrentPpctId(preset.id);
    setActiveTab("interactive");
    setSaveSuccessNotice(`Đã nạp bản PPCT "${preset.name}".`);
    setTimeout(() => setSaveSuccessNotice(""), 3000);
  };

  // Delete a saved preset
  const handleDeletePreset = async (id: string, name: string) => {
    if (window.confirm(`Bạn có chắc chắn muốn xóa bản PPCT "${name}" khỏi danh sách lưu vĩnh viễn?`)) {
      await deleteSavedPpct(id);
      if (currentPpctId === id) {
        setCurrentPpctId("");
        setCurrentPpctName("");
      }
      loadSavedPresets();
    }
  };

  // Handle JSON Import
  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const parsed = JSON.parse(evt.target?.result as string);
        if (parsed.scopeConfig) {
          const saved = await savePpctPermanently({
            ...parsed,
            id: `ppct_import_${Date.now()}`,
            name: parsed.name ? `${parsed.name} (Nhập)` : `PPCT Nhập ${subject} ${grade}`
          });
          handleApplyPreset(saved);
          loadSavedPresets();
        } else {
          alert("File JSON không đúng định dạng cấu hình PPCT.");
        }
      } catch (err) {
        alert("Không thể đọc file JSON. Vui lòng kiểm tra lại.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // AI Smart Scan PPCT from uploaded file(s) (.xlsx, .docx, .pdf, .txt) or pasted text
  const runAiScanPpct = async (filesToScan: { base64: string; mimeType: string; name: string }[], rawTextToScan = "") => {
    if ((!filesToScan || filesToScan.length === 0) && !rawTextToScan.trim()) {
      setAiScanError("Chưa có tệp PPCT hoặc văn bản để AI quét.");
      return;
    }
    setIsAiScanningPpct(true);
    setAiScanError("");
    try {
      const payload = {
        subject,
        grade,
        period,
        referenceFiles: filesToScan,
        rawText: rawTextToScan,
        userApiKeys,
        userCode,
      };
      let data: any = null;
      try {
        const res = await fetch("/api/scan-ppct", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const text = await res.text();
        let parsed: any = null;
        try {
          parsed = text ? JSON.parse(text) : null;
        } catch {
          parsed = null;
        }
        if (res.ok && parsed && (parsed.firstHalfLessons?.length > 0 || parsed.secondHalfLessons?.length > 0)) {
          data = parsed;
        } else {
          data = await scanPpctClientFallback(payload);
        }
      } catch {
        data = await scanPpctClientFallback(payload);
      }

      if (data && ((Array.isArray(data.fullYearLessons) && data.fullYearLessons.length > 0) || data.firstHalfLessons?.length > 0 || data.secondHalfLessons?.length > 0)) {
        if (Array.isArray(data.fullYearLessons) && data.fullYearLessons.length > 0) {
          const fyList: FullYearLessonAllocation[] = data.fullYearLessons;
          saveFullYearPpct(subject, grade, fyList);
          setFullYearRows(fyList);
          const derived = deriveScopeFromFullYear(fyList, subject, grade, period, { mode: "custom" });
          setMode("custom");
          setFirstHalf(derived.firstHalfLessons);
          setSecondHalf(derived.secondHalfLessons);
          const multiStageCount = fyList.filter(
            (r) => [r.hk1First, r.hk1Second, r.hk2First, r.hk2Second].filter((v) => v > 0).length > 1
          ).length;
          const splitSuffix = multiStageCount > 0 ? ` (phát hiện ${multiStageCount} bài chia tiết qua mốc kiểm tra)` : "";
          setSaveSuccessNotice(`✨ ${data.summary || `AI đã quét chuẩn ${fyList.length} bài học theo 4 giai đoạn cả năm`}${splitSuffix}`);
          setActiveTab("fullYear");
          setTimeout(() => setSaveSuccessNotice(""), 8000);
        } else {
          const nextFirst = data.firstHalfLessons || [];
          const nextSecond = isCuoiKy ? (data.secondHalfLessons || []) : [];
          setMode("custom");
          setFirstHalf(nextFirst);
          setSecondHalf(nextSecond);
          const synced = mergeScopeIntoFullYear(
            fullYearRows,
            { mode: "custom", subject, grade, period, firstHalfLessons: nextFirst, secondHalfLessons: nextSecond },
            period
          );
          setFullYearRows(synced);
          setSaveSuccessNotice(`✨ ${data.summary || `AI đã quét chuẩn ${nextFirst.length + nextSecond.length} mục bài học`}`);
          setActiveTab("interactive");
          setTimeout(() => setSaveSuccessNotice(""), 7000);
        }
      } else {
        setAiScanError("AI không trích xuất được danh sách bài học từ tài liệu này. Thầy/cô vui lòng kiểm tra lại file.");
      }
    } catch (err: any) {
      setAiScanError(err?.message || "Có lỗi khi AI quét tệp PPCT. Vui lòng kiểm tra API Key hoặc thử lại.");
    } finally {
      setIsAiScanningPpct(false);
    }
  };

  const handleAiScanFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const buffer = evt.target?.result as ArrayBuffer;
        if (!buffer) return;
        const base64 = btoa(
          new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), "")
        );
        await runAiScanPpct([{ base64, mimeType: file.type || "application/octet-stream", name: file.name }]);
      } catch {
        setAiScanError("Không đọc được file PPCT vừa chọn.");
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  // Handle Excel (.xlsx / .xls) Smart Import (Full-year 4-stage parser preserving both cross-half and cross-semester splits)
  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const buffer = evt.target?.result as ArrayBuffer;
        if (!buffer) return;

        const fyRes = parseFullYearPpctFromExcel(buffer, subject, grade);
        const parseRes = parsePpctLessonsFromExcel(buffer, subject, grade, period);

        if (fyRes.lessons.length === 0 && parseRes.totalLessons === 0) {
          setAiScanError("Không nhận diện được cấu trúc bảng Excel trực tiếp. Hãy thử nút 'AI Quét PPCT chuẩn' để AI đọc hiểu tự động!");
          return;
        }

        const fileNameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
        let nextFirst = parseRes.firstHalfLessons;
        let nextSecond = parseRes.secondHalfLessons;

        if (fyRes.lessons.length > 0) {
          saveFullYearPpct(subject, grade, fyRes.lessons);
          setFullYearRows(fyRes.lessons);
          const derived = deriveScopeFromFullYear(fyRes.lessons, subject, grade, period, {
            mode: "custom",
            savedPpctName: `PPCT Excel: ${fileNameWithoutExt}`,
          });
          if (derived.firstHalfLessons.length > 0 || derived.secondHalfLessons.length > 0) {
            nextFirst = derived.firstHalfLessons;
            nextSecond = derived.secondHalfLessons;
          }
        }

        const totalLessonsCount = nextFirst.length + nextSecond.length;
        const totalPeriodsCount =
          nextFirst.reduce((s, l) => s + (l.periods || 1), 0) +
          nextSecond.reduce((s, l) => s + (l.periods || 1), 0);
        const newPresetName = `PPCT Excel: ${fileNameWithoutExt} (${totalLessonsCount} bài - ${totalPeriodsCount} tiết)`;

        const saved = await savePpctPermanently({
          name: newPresetName,
          subject: parseRes.detectedSubject || subject,
          grade: parseRes.detectedGrade || grade,
          period: period,
          schoolYear: "2026 - 2027",
          id: `ppct_excel_imp_${Date.now()}`,
          scopeConfig: {
            mode: "custom",
            subject: parseRes.detectedSubject || subject,
            grade: parseRes.detectedGrade || grade,
            period: period,
            firstHalfLessons: nextFirst,
            secondHalfLessons: nextSecond,
            savedPpctName: newPresetName
          }
        });

        handleApplyPreset(saved);
        loadSavedPresets();
        setActiveTab(fyRes.lessons.length > 0 ? "fullYear" : "interactive");
        const splitNames = fyRes.splitLessonNames.length > 0 ? fyRes.splitLessonNames : parseRes.splitLessonNames;
        const splitInfo =
          splitNames && splitNames.length > 0
            ? ` • Phát hiện bài chia tiết qua mốc kỳ: ${splitNames.join(", ")}`
            : "";
        setSaveSuccessNotice(
          `Đã trích xuất ${fyRes.lessons.length || totalLessonsCount} bài học theo 4 giai đoạn từ ${file.name}${splitInfo}`
        );
        setTimeout(() => setSaveSuccessNotice(""), 7000);
      } catch (err) {
        console.error("Lỗi import Excel:", err);
        setAiScanError("Có lỗi khi đọc file Excel. Thầy/cô có thể dùng nút 'AI Quét PPCT chuẩn' để AI phân tích.");
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const handleSaveAndApply = () => {
    let finalFirst = firstHalf;
    let finalSecond = secondHalf;

    if (mode === "custom") {
      const syncedFullYear =
        activeTab === "fullYear"
          ? fullYearRows
          : mergeScopeIntoFullYear(
              fullYearRows,
              { mode: "custom", subject, grade, period, firstHalfLessons: firstHalf, secondHalfLessons: secondHalf },
              period
            );
      saveFullYearPpct(subject, grade, syncedFullYear);
      const derived = deriveScopeFromFullYear(syncedFullYear, subject, grade, period, {
        mode: "custom",
        quickNoteText: quickInputText,
        savedPpctName: currentPpctName,
        savedPpctId: currentPpctId,
      });
      if (activeTab === "fullYear" || derived.firstHalfLessons.length > 0 || derived.secondHalfLessons.length > 0) {
        finalFirst = derived.firstHalfLessons;
        finalSecond = derived.secondHalfLessons;
      }
    } else {
      clearFullYearPpct(subject, grade);
    }

    onSaveScope({
      mode,
      subject,
      grade,
      period,
      firstHalfLessons: finalFirst,
      secondHalfLessons: finalSecond,
      quickNoteText: quickInputText,
      savedPpctName: currentPpctName,
      savedPpctId: currentPpctId
    });
    onClose();
  };

  const selectedFirstCount = firstHalf.filter(l => l.selected).length;
  const totalFirstPeriods = firstHalf.filter(l => l.selected).reduce((sum, l) => sum + (l.periods || 1), 0);

  const selectedSecondCount = secondHalf.filter(l => l.selected).length;
  const totalSecondPeriods = secondHalf.filter(l => l.selected).reduce((sum, l) => sum + (l.periods || 1), 0);

  const catalogTopics = getAllSubjectCatalogLessons(subject, grade);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Modal Header */}
        <div className="bg-[#0f172a] text-white px-5 py-4 flex items-center justify-between border-b border-slate-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-xl flex items-center justify-center font-bold text-white shadow-md shadow-blue-500/20">
              <Sliders className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-100">
                  Tạo & Quản lý Phân phối chương trình (PPCT)
                </h3>
                <span className="text-[11px] bg-blue-500/20 text-blue-300 font-semibold px-2.5 py-0.5 rounded-full border border-blue-400/30">
                  {subject} {grade} • {period}
                </span>
                {currentPpctName && (
                  <span className="text-[11px] bg-amber-500/20 text-amber-300 font-semibold px-2 py-0.5 rounded border border-amber-400/30 flex items-center gap-1">
                    <Save className="w-3 h-3" />
                    <span>Đang dùng: {currentPpctName}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Tự do chọn bài trong Phụ lục môn học, điền số tiết và lưu vĩnh viễn trên ứng dụng để sử dụng mọi lúc.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            title="Đóng cửa sổ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Alert Banner */}
        {saveSuccessNotice && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-5 py-2.5 text-emerald-900 text-xs font-semibold flex items-center justify-between shrink-0 animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{saveSuccessNotice}</span>
            </div>
            <button
              onClick={() => setSaveSuccessNotice("")}
              className="text-emerald-700 hover:text-emerald-900 text-xs font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* AI Scan Error Banner */}
        {aiScanError && (
          <div className="bg-rose-50 border-b border-rose-200 px-5 py-2.5 text-rose-900 text-xs font-semibold flex items-center justify-between shrink-0 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{aiScanError}</span>
            </div>
            <button
              onClick={() => setAiScanError("")}
              className="text-rose-700 hover:text-rose-900 text-xs font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Sub-Header Actions & Tabs */}
        <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Mode Switchers */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setMode("default");
                const def = getDefaultScopeForPeriod(subject, grade, period);
                setFirstHalf(def.firstHalfLessons);
                setSecondHalf(def.secondHalfLessons);
                setCurrentPpctName("");
                setCurrentPpctId("");
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                mode === "default"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-white text-slate-700 border border-slate-300 hover:bg-slate-100"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Chuẩn GDPT 2018 (Mặc định)</span>
            </button>

            <button
              type="button"
              onClick={() => setMode("custom")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                mode === "custom"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-white text-slate-700 border border-slate-300 hover:bg-slate-100"
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>PPCT Tùy chỉnh (Thủ công)</span>
            </button>

            <button
              type="button"
              onClick={handleOpenSavePresetModal}
              className="px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              title="Lưu bản phân phối chương trình này vào kho vĩnh viễn"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Lưu PPCT vĩnh viễn</span>
            </button>
          </div>

          {/* Navigation View Tabs */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="bg-white border border-slate-200 rounded-lg p-0.5 flex items-center text-xs shadow-2xs flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const synced = mergeScopeIntoFullYear(
                    fullYearRows,
                    { mode, subject, grade, period, firstHalfLessons: firstHalf, secondHalfLessons: secondHalf },
                    period
                  );
                  setFullYearRows(synced);
                  setActiveTab("fullYear");
                }}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  activeTab === "fullYear" ? "bg-indigo-100 text-indigo-900 font-bold" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Bảng 4 giai đoạn cả năm</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("interactive")}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  activeTab === "interactive" ? "bg-blue-100 text-blue-900 font-bold" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Kỳ hiện tại ({period})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("library")}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  activeTab === "library" ? "bg-blue-100 text-blue-900 font-bold" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Kho PPCT ({savedPresets.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("quickText")}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  activeTab === "quickText" ? "bg-blue-100 text-blue-900 font-bold" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Nhập nhanh text</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetToStandard}
              className="text-slate-600 hover:text-blue-700 bg-white border border-slate-200 hover:border-slate-300 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
              title="Đặt lại theo phân phối chương trình mặc định"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Mặc định</span>
            </button>
          </div>
        </div>

        {/* Modal Main Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 bg-slate-50/50">

          {/* TAB 0: FULL-YEAR 4-STAGE PPCT SPREADSHEET */}
          {activeTab === "fullYear" && (() => {
            const { isCuoiKy: isCurCuoi, isHk2: isCurHk2 } = parsePeriodFlags(period);
            const filteredRows = fullYearRows.filter((r) => {
              if (!fullYearSearch.trim()) return true;
              const q = fullYearSearch.toLowerCase().trim();
              return r.name.toLowerCase().includes(q) || r.topicName.toLowerCase().includes(q);
            });
            const sumHk1First = fullYearRows.reduce((s, r) => s + (r.hk1First || 0), 0);
            const sumHk1Second = fullYearRows.reduce((s, r) => s + (r.hk1Second || 0), 0);
            const sumHk2First = fullYearRows.reduce((s, r) => s + (r.hk2First || 0), 0);
            const sumHk2Second = fullYearRows.reduce((s, r) => s + (r.hk2Second || 0), 0);

            const stageCols: { key: PpctStageKey; title: string; sub: string; active: boolean; activeRing: string; headBg: string }[] = [
              {
                key: "hk1First",
                title: "1. Nửa đầu HK I",
                sub: !isCurHk2 ? (isCurCuoi ? "Đang dùng (30%)" : "Đang dùng (100%)") : "Giữa HK I",
                active: !isCurHk2,
                activeRing: "bg-blue-50/80 text-blue-950",
                headBg: !isCurHk2 ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700",
              },
              {
                key: "hk1Second",
                title: "2. Nửa sau HK I",
                sub: !isCurHk2 && isCurCuoi ? "Đang dùng (70%)" : "Cuối HK I",
                active: !isCurHk2 && isCurCuoi,
                activeRing: "bg-indigo-50/80 text-indigo-950",
                headBg: !isCurHk2 && isCurCuoi ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700",
              },
              {
                key: "hk2First",
                title: "3. Nửa đầu HK II",
                sub: isCurHk2 ? (isCurCuoi ? "Đang dùng (30%)" : "Đang dùng (100%)") : "Giữa HK II",
                active: isCurHk2,
                activeRing: "bg-emerald-50/80 text-emerald-950",
                headBg: isCurHk2 ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700",
              },
              {
                key: "hk2Second",
                title: "4. Nửa sau HK II",
                sub: isCurHk2 && isCurCuoi ? "Đang dùng (70%)" : "Cuối HK II",
                active: isCurHk2 && isCurCuoi,
                activeRing: "bg-teal-50/80 text-teal-950",
                headBg: isCurHk2 && isCurCuoi ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-700",
              },
            ];

            return (
              <div className="space-y-3">
                {/* Action Toolbar */}
                <div className="bg-white border border-indigo-200 rounded-xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className={`px-3 py-1.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 ${isAiScanningPpct ? "opacity-60 pointer-events-none" : ""}`}>
                      {isAiScanningPpct ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                      <span>{isAiScanningPpct ? "AI đang quét PPCT..." : "✨ AI Quét PPCT cả năm (.xlsx, .docx, .pdf)"}</span>
                      <input type="file" accept=".xlsx,.xls,.docx,.pdf,.txt,.csv" onChange={handleAiScanFileInput} className="hidden" />
                    </label>

                    {referenceFiles.length > 0 && (
                      <button
                        type="button"
                        disabled={isAiScanningPpct}
                        onClick={() => runAiScanPpct(referenceFiles)}
                        className="px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-900 border border-violet-300 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-violet-700" />
                        <span>Quét lại tệp đã tải ({referenceFiles.length})</span>
                      </button>
                    )}

                    <label className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Nhập nhanh Excel (4 giai đoạn)</span>
                      <input type="file" accept=".xlsx,.xls" onChange={handleImportExcel} className="hidden" />
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setCustomLessonTargetGroup("first");
                        setShowCustomLessonModal(true);
                      }}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm bài mới</span>
                    </button>
                  </div>

                  <div className="relative min-w-[180px] flex-1 sm:flex-initial">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={fullYearSearch}
                      onChange={(e) => setFullYearSearch(e.target.value)}
                      placeholder="Tìm nhanh bài học..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none bg-slate-50 focus:bg-white"
                    />
                  </div>
                </div>

                {/* Clear Explainer Banner */}
                <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl px-3.5 py-2.5 text-[11px] text-indigo-950 flex items-start gap-2">
                  <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <strong>Phân bổ PPCT chuẩn theo 4 giai đoạn cả năm:</strong> Nhập trực tiếp số tiết của mỗi bài vào đúng cột giai đoạn giảng dạy (để <strong>0</strong> nếu không dạy ở giai đoạn đó).
                    Hệ thống hỗ trợ linh hoạt mọi bài vắt qua mốc kiểm tra: VD <em>Bài 9 (Tin 6)</em>: <strong>Sau HK I = 2, Đầu HK II = 1</strong>; hoặc <em>Bài 12 (Toán 8)</em>: <strong>Đầu HK I = 1, Sau HK I = 2</strong> — tự đồng bộ chính xác cho cả 4 kỳ kiểm tra!
                  </div>
                </div>

                {/* 4-Stage Spreadsheet Table */}
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="max-h-[48vh] overflow-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 z-10 shadow-2xs">
                        <tr>
                          <th className="py-2.5 px-2.5 bg-slate-100 text-slate-700 font-bold text-center w-10 border-b border-r border-slate-200">STT</th>
                          <th className="py-2.5 px-3 bg-slate-100 text-slate-800 font-bold border-b border-r border-slate-200 min-w-[220px]">Bài học / Chương - Chủ đề</th>
                          {stageCols.map((col) => (
                            <th key={col.key} className={`py-2 px-2 font-bold text-center w-28 border-b border-r border-slate-200 ${col.headBg}`}>
                              <div className="text-[11px] leading-tight">{col.title}</div>
                              <div className={`text-[9.5px] font-semibold mt-0.5 ${col.active ? "text-white/90" : "text-slate-500"}`}>{col.sub}</div>
                            </th>
                          ))}
                          <th className="py-2.5 px-2 bg-slate-100 text-slate-700 font-bold text-center w-14 border-b border-r border-slate-200">Tổng</th>
                          <th className="py-2.5 px-2 bg-slate-100 text-slate-700 font-bold text-center w-10 border-b border-slate-200">Xóa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-slate-500 text-xs">
                              Chưa có bài học nào. Bấm <strong>AI Quét PPCT cả năm</strong>, <strong>Nhập Excel</strong> hoặc <strong>Thêm bài mới</strong>.
                            </td>
                          </tr>
                        ) : (
                          filteredRows.map((row, idx) => {
                            const rowTotal = (row.hk1First || 0) + (row.hk1Second || 0) + (row.hk2First || 0) + (row.hk2Second || 0);
                            const splitBadge = formatSplitBadgeText(row);
                            const isFocused = focusedLessonKey && extractLessonKey(row.name) === focusedLessonKey;
                            return (
                              <tr
                                key={row.id}
                                className={
                                  isFocused
                                    ? "bg-amber-50 ring-2 ring-inset ring-amber-400"
                                    : splitBadge
                                    ? "bg-violet-50/40 hover:bg-violet-50/70"
                                    : "hover:bg-slate-50/80"
                                }
                              >
                                <td className="py-2 px-2 text-center text-slate-500 font-medium border-r border-slate-100">{idx + 1}</td>
                                <td className="py-2 px-3 border-r border-slate-100">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-slate-800">{row.name}</span>
                                    {splitBadge && (
                                      <span className="text-[9.5px] font-bold bg-violet-100 text-violet-800 border border-violet-300 px-1.5 py-0.2 rounded">
                                        {splitBadge}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate max-w-xs">{row.topicName}</div>
                                </td>
                                {stageCols.map((col) => {
                                  const val = row[col.key] || 0;
                                  return (
                                    <td
                                      key={col.key}
                                      className={`py-1.5 px-1.5 text-center border-r border-slate-100 ${col.active ? col.activeRing : ""}`}
                                    >
                                      <div className="inline-flex items-center justify-center gap-0.5 bg-white border border-slate-300 rounded-md px-0.5 py-0.5 shadow-2xs">
                                        <button
                                          type="button"
                                          disabled={val <= 0}
                                          onClick={() => handleUpdateFullYearStage(row.id, col.key, val - 1)}
                                          className="w-5 h-5 rounded text-slate-600 hover:bg-slate-100 font-bold text-xs disabled:opacity-25 cursor-pointer"
                                        >
                                          -
                                        </button>
                                        <input
                                          type="number"
                                          min={0}
                                          max={20}
                                          value={val}
                                          onChange={(e) => handleUpdateFullYearStage(row.id, col.key, parseInt(e.target.value, 10) || 0)}
                                          className={`w-7 text-center text-xs font-extrabold outline-none ${val > 0 ? "text-indigo-900" : "text-slate-300"}`}
                                        />
                                        <button
                                          type="button"
                                          disabled={val >= 20}
                                          onClick={() => handleUpdateFullYearStage(row.id, col.key, val + 1)}
                                          className="w-5 h-5 rounded text-slate-600 hover:bg-slate-100 font-bold text-xs disabled:opacity-25 cursor-pointer"
                                        >
                                          +
                                        </button>
                                      </div>
                                    </td>
                                  );
                                })}
                                <td className="py-2 px-2 text-center font-extrabold text-slate-800 border-r border-slate-100">
                                  {rowTotal}t
                                </td>
                                <td className="py-2 px-1 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteFullYearRow(row.id)}
                                    className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    title="Xóa bài này khỏi bảng PPCT"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-xs sticky bottom-0">
                        <tr>
                          <td colSpan={2} className="py-2 px-3 text-right text-slate-700 border-r border-slate-200">
                            Tổng số tiết mỗi giai đoạn:
                          </td>
                          <td className="py-2 px-2 text-center text-blue-800 border-r border-slate-200">{sumHk1First} tiết</td>
                          <td className="py-2 px-2 text-center text-indigo-800 border-r border-slate-200">{sumHk1Second} tiết</td>
                          <td className="py-2 px-2 text-center text-emerald-800 border-r border-slate-200">{sumHk2First} tiết</td>
                          <td className="py-2 px-2 text-center text-teal-800 border-r border-slate-200">{sumHk2Second} tiết</td>
                          <td className="py-2 px-2 text-center text-slate-900 border-r border-slate-200">
                            {sumHk1First + sumHk1Second + sumHk2First + sumHk2Second}t
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 1: SAVED PPCT LIBRARY */}
          {activeTab === "library" && (
            <div className="space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-blue-600" />
                    <span>Kho Phân phối chương trình đã lưu vĩnh viễn</span>
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Các bản PPCT do thầy/cô đã tạo và lưu trên hệ thống cho môn <strong>{subject} {grade}</strong>. Dùng vĩnh viễn trên mọi thiết bị.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5 shadow-xs">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Nhập từ file Excel (.xlsx)</span>
                    <input type="file" accept=".xlsx,.xls" onChange={handleImportExcel} className="hidden" />
                  </label>
                  <label className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Nhập từ JSON</span>
                    <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
                  </label>
                </div>
              </div>

              {loadingPresets ? (
                <div className="py-10 text-center text-xs text-slate-500">Đang tải danh sách PPCT...</div>
              ) : savedPresets.length === 0 ? (
                <div className="text-center py-10 px-4 bg-slate-50 border border-dashed border-slate-300 rounded-xl space-y-2">
                  <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">Chưa có bản PPCT nào được lưu vĩnh viễn cho môn {subject} {grade}</p>
                  <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                    Thầy/cô hãy quay lại tab <strong>"Danh sách bài"</strong>, tự chọn các bài học trong Phụ lục, điền số tiết và bấm nút <strong>"Lưu PPCT vĩnh viễn"</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("interactive")}
                    className="mt-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tạo bản PPCT mới ngay</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {savedPresets.map((preset) => {
                    const firstCount = (preset.scopeConfig?.firstHalfLessons || []).filter(l => l.selected).length;
                    const secondCount = (preset.scopeConfig?.secondHalfLessons || []).filter(l => l.selected).length;
                    const totalLessons = firstCount + secondCount;
                    const totalP = (preset.scopeConfig?.firstHalfLessons || []).filter(l => l.selected).reduce((s, l) => s + (l.periods || 1), 0) +
                                   (preset.scopeConfig?.secondHalfLessons || []).filter(l => l.selected).reduce((s, l) => s + (l.periods || 1), 0);
                    const isSelected = currentPpctId === preset.id;

                    return (
                      <div
                        key={preset.id}
                        className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                          isSelected
                            ? "bg-blue-50/80 border-blue-400 ring-2 ring-blue-500/20 shadow-xs"
                            : "bg-white border-slate-200 hover:border-slate-300 shadow-2xs"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <h5 className="text-xs font-bold text-slate-800 line-clamp-1">{preset.name}</h5>
                            <span className="text-[10px] bg-blue-100 text-blue-800 font-semibold px-2 py-0.5 rounded-full shrink-0">
                              {preset.period}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Gồm <strong>{totalLessons} bài học</strong> • Tổng <strong>{totalP} tiết</strong>
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Cập nhật: {new Date(preset.updatedAt || preset.createdAt).toLocaleString("vi-VN")}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => exportPpctAsJson(preset)}
                              className="p-1.5 text-slate-500 hover:text-blue-600 rounded bg-slate-100 hover:bg-blue-50 transition-colors cursor-pointer"
                              title="Tải về file JSON dự phòng"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePreset(preset.id, preset.name)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded bg-slate-100 hover:bg-red-50 transition-colors cursor-pointer"
                              title="Xóa bản PPCT này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleApplyPreset(preset)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                              isSelected
                                ? "bg-emerald-600 text-white"
                                : "bg-blue-600 hover:bg-blue-700 text-white"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isSelected ? "Đang áp dụng" : "Nạp bản này"}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: QUICK TEXT MODE */}
          {activeTab === "quickText" && (
            <div className="space-y-3 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
              <div>
                <label className="text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>Nhập nhanh danh sách bài học & số tiết:</span>
                </label>
                <p className="text-[11px] text-slate-500 mb-2">
                  Thầy/cô có thể gõ hoặc dán nội dung phân phối thực tế. Ví dụ: <br />
                  <span className="font-medium text-blue-950 bg-blue-50 px-1.5 py-0.5 rounded inline-block mt-1">
                    {isCuoiKy 
                      ? "Nửa đầu kỳ: Bài 1 số tiết 2, Bài 4 số tiết 1. Nửa cuối kỳ: Bài 5 (2 tiết), Bài 6 (2 tiết), Bài 7 (1 tiết), Bài 8a (2 tiết)"
                      : "Giữa kỳ: Bài 1 (2 tiết), Bài 2 (1 tiết), Bài 4 (2 tiết)"}
                  </span>
                </p>
                <textarea
                  value={quickInputText}
                  onChange={(e) => {
                    setQuickInputText(e.target.value);
                    setMode("custom");
                  }}
                  rows={6}
                  placeholder={
                    isCuoiKy
                      ? "Ví dụ:\n- Nửa đầu kỳ (30%): Bài 1 (2 tiết), Bài 4 (1 tiết)\n- Nửa cuối kỳ (70%): Bài 5 (2 tiết), Bài 6 (2 tiết), Bài 7 (1 tiết), Bài 8a (2 tiết)"
                      : "Ví dụ:\n- Bài 1 (2 tiết)\n- Bài 2 (1 tiết)\n- Bài 4 (2 tiết)"
                  }
                  className="w-full text-xs font-mono p-3.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none leading-relaxed bg-slate-50/50"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 p-2.5 rounded-xl flex items-center gap-2 flex-1">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>Gợi ý: Có thể ghi rõ bài chia tiết như <strong>"Bài 12. Hình bình hành: 1 tiết nửa đầu, 2 tiết nửa sau"</strong> rồi bấm AI Quét để tự động chia bảng!</span>
                </div>
                <button
                  type="button"
                  disabled={isAiScanningPpct || !quickInputText.trim()}
                  onClick={() => runAiScanPpct([], quickInputText)}
                  className="px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                >
                  {isAiScanningPpct ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                  <span>{isAiScanningPpct ? "AI đang phân tích..." : "AI Quét văn bản vào bảng PPCT"}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: INTERACTIVE CHECKLIST MODE */}
          {activeTab === "interactive" && (
            <div className="space-y-4">
              
              {/* Action Toolbar to Add Lessons & AI Scan PPCT */}
              <div className="bg-white border border-blue-200/80 rounded-xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-blue-600" />
                    <span>Bố trí bài & Quét PPCT:</span>
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <label className={`px-3 py-1.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 ${isAiScanningPpct ? "opacity-60 pointer-events-none" : ""}`}>
                    {isAiScanningPpct ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                    <span>{isAiScanningPpct ? "AI đang quét PPCT..." : "✨ AI Quét PPCT chuẩn (.xlsx, .docx, .pdf)"}</span>
                    <input type="file" accept=".xlsx,.xls,.docx,.pdf,.txt,.csv" onChange={handleAiScanFileInput} className="hidden" />
                  </label>

                  {referenceFiles.length > 0 && (
                    <button
                      type="button"
                      disabled={isAiScanningPpct}
                      onClick={() => runAiScanPpct(referenceFiles)}
                      className="px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-900 border border-violet-300 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                      title="Dùng AI phân tích lại tệp PPCT đã tải ở màn hình Cấu hình"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-violet-700" />
                      <span>Quét lại tệp đã tải ({referenceFiles.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setCatalogTargetGroup("first");
                      setShowCatalogModal(true);
                    }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Chọn bài từ Phụ lục SGK</span>
                  </button>

                  <label className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Nhập nhanh Excel</span>
                    <input type="file" accept=".xlsx,.xls" onChange={handleImportExcel} className="hidden" />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setCustomLessonTargetGroup("first");
                      setShowCustomLessonModal(true);
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-slate-600" />
                    <span>Tự gõ bài mới</span>
                  </button>
                </div>
              </div>

              {isCuoiKy && (
                <div className="bg-violet-50/80 border border-violet-200 rounded-xl px-3.5 py-2 text-[11px] text-violet-900 flex items-center gap-2">
                  <Split className="w-4 h-4 text-violet-600 shrink-0" />
                  <span>
                    <strong>Bố trí linh động bài học chia 2 nửa kỳ:</strong> Nếu 1 bài có tiết ở cả Nửa đầu và Nửa sau (VD: <em>Bài 12. Hình bình hành</em>: 1 tiết nửa đầu + 2 tiết nửa sau), bấm biểu tượng <strong className="inline-flex items-center gap-0.5 px-1 py-0.2 bg-violet-100 rounded border border-violet-300">Chia 2 kỳ</strong> trên dòng bài đó hoặc dùng <strong>AI Quét PPCT chuẩn</strong> để tự động tách đúng số tiết từng nửa.
                  </span>
                </div>
              )}

              {/* Scope Columns */}
              {!isCuoiKy ? (
                /* GIỮA KỲ: 1 Column (100%) */
                <div className="border border-blue-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                  <div className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white px-4 py-3 flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-blue-200" />
                      <span className="text-xs font-bold uppercase tracking-wide">
                        Danh sách bài thi Giữa kỳ (100% thời lượng)
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="bg-blue-900/90 px-2.5 py-1 rounded-md font-bold border border-blue-400/30">
                        Đã chọn: {selectedFirstCount} bài ({totalFirstPeriods} tiết)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectAll("first", true)}
                        className="text-[11px] bg-white/20 hover:bg-white/30 px-2 py-0.5 rounded cursor-pointer transition-colors"
                      >
                        Chọn hết
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectAll("first", false)}
                        className="text-[11px] bg-white/20 hover:bg-white/30 px-2 py-0.5 rounded cursor-pointer transition-colors"
                      >
                        Bỏ hết
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 space-y-2 max-h-[52vh] overflow-y-auto">
                    {firstHalf.length === 0 ? (
                      <div className="text-center py-10 px-4 bg-slate-50 border border-dashed border-blue-200 rounded-xl space-y-3">
                        <AlertCircle className="w-8 h-8 text-blue-500 mx-auto" />
                        <div className="space-y-1">
                          <p className="text-xs text-slate-800 font-bold">Chưa có bài học nào trong danh sách kiểm tra Giữa kỳ</p>
                          <p className="text-[11.5px] text-slate-600 max-w-md mx-auto">
                            Thầy/cô vui lòng bấm nút <strong>"➕ Chọn bài từ Phụ lục SGK"</strong> ở trên để tự chọn bất kỳ bài học nào hoặc tự gõ bài mới.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCatalogTargetGroup("first");
                            setShowCatalogModal(true);
                          }}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Mở Phụ lục bài học SGK {subject} {grade}</span>
                        </button>
                      </div>
                    ) : (
                      firstHalf.map((lesson) => (
                        <div
                          key={lesson.id}
                          className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                            lesson.selected
                              ? "bg-blue-50/70 border-blue-300 text-blue-950 shadow-2xs"
                              : "bg-slate-50 border-slate-200 text-slate-400 opacity-60 hover:opacity-100"
                          }`}
                        >
                          <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={lesson.selected}
                              onChange={() => handleToggleLesson("first", lesson.id)}
                              className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">
                                {lesson.name}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {lesson.topicName}
                              </p>
                            </div>
                          </label>

                          <div className="flex items-center gap-2 shrink-0">
                            {/* Number of periods stepper */}
                            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2 py-1 shadow-2xs">
                              <span className="text-[10.5px] text-slate-500 font-medium">Số tiết:</span>
                              <button
                                type="button"
                                disabled={!lesson.selected || lesson.periods <= 1}
                                onClick={() => handlePeriodChange("first", lesson.id, -1)}
                                className="w-5 h-5 flex items-center justify-center rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs disabled:opacity-30 cursor-pointer"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={1}
                                max={20}
                                disabled={!lesson.selected}
                                value={lesson.periods || 1}
                                onChange={(e) => handleSetPeriodDirect("first", lesson.id, parseInt(e.target.value) || 1)}
                                className="w-8 text-center text-xs font-bold text-blue-900 outline-none"
                              />
                              <button
                                type="button"
                                disabled={!lesson.selected || lesson.periods >= 20}
                                onClick={() => handlePeriodChange("first", lesson.id, 1)}
                                className="w-5 h-5 flex items-center justify-center rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs disabled:opacity-30 cursor-pointer"
                              >
                                +
                              </button>
                              <span className="text-[10.5px] text-slate-500">tiết</span>
                            </div>

                            {/* Delete button */}
                            <button
                              type="button"
                              onClick={() => handleRemoveLesson("first", lesson.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                              title="Xóa bài này khỏi danh sách"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                /* CUỐI KỲ: 2 Columns (30% Nửa đầu & 70% Nửa cuối) */
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Column 1: Nửa đầu kỳ (30%) */}
                  <div className="border border-blue-300 rounded-2xl overflow-hidden bg-white shadow-xs flex flex-col">
                    <div className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white px-3.5 py-2.5 flex items-center justify-between shrink-0 flex-wrap gap-1.5">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="bg-blue-400/30 text-blue-200 text-[10px] font-extrabold px-1.5 py-0.5 rounded border border-blue-300/30">
                            30% THỜI LƯỢNG
                          </span>
                          <span className="text-xs font-bold uppercase tracking-wide">
                            Nửa đầu học kỳ
                          </span>
                        </div>
                        <p className="text-[10px] text-blue-200 mt-0.5">
                          Từ đầu năm đến mốc Giữa kì
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold bg-blue-900/90 px-2 py-0.5 rounded block">
                          {selectedFirstCount} bài ({totalFirstPeriods}t)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCatalogTargetGroup("first");
                            setShowCatalogModal(true);
                          }}
                          className="p-1 bg-white/20 hover:bg-white/30 rounded text-[11px] font-bold cursor-pointer"
                          title="Thêm bài vào Nửa đầu kỳ"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 space-y-2 max-h-[46vh] overflow-y-auto flex-1">
                      {firstHalf.length === 0 ? (
                        <div className="text-center py-6 px-3 bg-slate-50 border border-dashed border-blue-200 rounded-xl space-y-1.5">
                          <AlertCircle className="w-5 h-5 text-blue-500 mx-auto" />
                          <p className="text-xs text-slate-700 font-bold">Chưa có bài nửa đầu kỳ</p>
                          <button
                            type="button"
                            onClick={() => {
                              setCatalogTargetGroup("first");
                              setShowCatalogModal(true);
                            }}
                            className="text-[11px] text-blue-600 font-bold hover:underline cursor-pointer"
                          >
                            ➕ Chọn bài từ Phụ lục
                          </button>
                        </div>
                      ) : (
                        firstHalf.map((lesson) => {
                          const partner = getSplitPartner("first", lesson);
                          const totalSplitPeriods = partner ? (lesson.periods || 1) + (partner.periods || 1) : 0;
                          return (
                          <div
                            key={lesson.id}
                            className={`p-2 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                              lesson.selected
                                ? partner
                                  ? "bg-violet-50/70 border-violet-300 text-blue-950 shadow-2xs"
                                  : "bg-blue-50/80 border-blue-300 text-blue-950 shadow-2xs"
                                : "bg-slate-50 border-slate-200 text-slate-400 opacity-60 hover:opacity-100"
                            }`}
                          >
                            <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={lesson.selected}
                                onChange={() => handleToggleLesson("first", lesson.id)}
                                className="w-3.5 h-3.5 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-xs font-bold truncate">
                                    {lesson.name}
                                  </p>
                                  {partner && (
                                    <span
                                      className="text-[9.5px] font-bold bg-violet-100 text-violet-800 border border-violet-300 px-1.5 py-0.2 rounded shrink-0"
                                      title={`Bài chia 2 nửa kỳ: ${lesson.periods} tiết nửa đầu + ${partner.periods} tiết nửa sau = ${totalSplitPeriods} tiết`}
                                    >
                                      Chia 2 kỳ ({lesson.periods}+{partner.periods}t)
                                    </span>
                                  )}
                                </div>
                                <p className="text-[9.5px] text-slate-500 truncate">
                                  {lesson.topicName}{lesson.splitNote ? ` • ${lesson.splitNote}` : ""}
                                </p>
                              </div>
                            </label>

                            <div className="flex items-center gap-1 shrink-0">
                              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded px-1.5 py-0.5">
                                <button
                                  type="button"
                                  disabled={!lesson.selected || lesson.periods <= 1}
                                  onClick={() => handlePeriodChange("first", lesson.id, -1)}
                                  className="w-4 h-4 flex items-center justify-center rounded bg-slate-100 text-slate-700 font-bold text-[10px] disabled:opacity-30 cursor-pointer"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  disabled={!lesson.selected}
                                  value={lesson.periods || 1}
                                  onChange={(e) => handleSetPeriodDirect("first", lesson.id, parseInt(e.target.value) || 1)}
                                  className="w-6 text-center text-xs font-bold text-blue-900 outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={!lesson.selected || lesson.periods >= 20}
                                  onClick={() => handlePeriodChange("first", lesson.id, 1)}
                                  className="w-4 h-4 flex items-center justify-center rounded bg-slate-100 text-slate-700 font-bold text-[10px] disabled:opacity-30 cursor-pointer"
                                >
                                  +
                                </button>
                                <span className="text-[10px] text-slate-500">tiết</span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleJumpToFullYearForLesson(lesson)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                  partner || lesson.splitNote
                                    ? "text-violet-800 bg-violet-100 border border-violet-300"
                                    : "text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200"
                                }`}
                                title="Mở bảng 4 giai đoạn cả năm để chia số tiết bài này vào đúng kỳ (Đầu HK I • Sau HK I • Đầu HK II • Sau HK II)"
                              >
                                Phân 4 kỳ
                              </button>

                              <button
                                type="button"
                                onClick={() => handleMoveLessonToOtherGroup("first", lesson)}
                                className="p-1 text-slate-400 hover:text-emerald-700 rounded bg-slate-100 hover:bg-emerald-50 transition-colors cursor-pointer"
                                title={partner ? "Gộp toàn bộ tiết sang Nửa sau kỳ" : "Chuyển hẳn sang Nửa sau kỳ (70%)"}
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRemoveLesson("first", lesson.id)}
                                className="p-1 text-slate-400 hover:text-red-600 rounded bg-slate-100 hover:bg-red-50 transition-colors cursor-pointer"
                                title="Xóa bài khỏi Nửa đầu kỳ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Column 2: Nửa cuối kỳ (70%) */}
                  <div className="border border-emerald-300 rounded-2xl overflow-hidden bg-white shadow-xs flex flex-col">
                    <div className="bg-gradient-to-r from-emerald-700 to-teal-800 text-white px-3.5 py-2.5 flex items-center justify-between shrink-0 flex-wrap gap-1.5">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="bg-emerald-400/30 text-emerald-200 text-[10px] font-extrabold px-1.5 py-0.5 rounded border border-emerald-300/30">
                            70% THỜI LƯỢNG
                          </span>
                          <span className="text-xs font-bold uppercase tracking-wide">
                            Nửa cuối học kỳ
                          </span>
                        </div>
                        <p className="text-[10px] text-emerald-200 mt-0.5">
                          Sau mốc Giữa kì đến Cuối kì
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold bg-emerald-900/90 px-2 py-0.5 rounded block">
                          {selectedSecondCount} bài ({totalSecondPeriods}t)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCatalogTargetGroup("second");
                            setShowCatalogModal(true);
                          }}
                          className="p-1 bg-white/20 hover:bg-white/30 rounded text-[11px] font-bold cursor-pointer"
                          title="Thêm bài vào Nửa sau kỳ"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 space-y-2 max-h-[46vh] overflow-y-auto flex-1">
                      {secondHalf.length === 0 ? (
                        <div className="text-center py-6 px-3 bg-slate-50 border border-dashed border-emerald-200 rounded-xl space-y-1.5">
                          <AlertCircle className="w-5 h-5 text-emerald-500 mx-auto" />
                          <p className="text-xs text-slate-700 font-bold">Chưa có bài nửa sau kỳ</p>
                          <button
                            type="button"
                            onClick={() => {
                              setCatalogTargetGroup("second");
                              setShowCatalogModal(true);
                            }}
                            className="text-[11px] text-emerald-600 font-bold hover:underline cursor-pointer"
                          >
                            ➕ Chọn bài từ Phụ lục
                          </button>
                        </div>
                      ) : (
                        secondHalf.map((lesson) => {
                          const partner = getSplitPartner("second", lesson);
                          const totalSplitPeriods = partner ? (partner.periods || 1) + (lesson.periods || 1) : 0;
                          return (
                          <div
                            key={lesson.id}
                            className={`p-2 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                              lesson.selected
                                ? partner
                                  ? "bg-violet-50/70 border-violet-300 text-emerald-950 shadow-2xs"
                                  : "bg-emerald-50/80 border-emerald-300 text-emerald-950 shadow-2xs"
                                : "bg-slate-50 border-slate-200 text-slate-400 opacity-60 hover:opacity-100"
                            }`}
                          >
                            <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={lesson.selected}
                                onChange={() => handleToggleLesson("second", lesson.id)}
                                className="w-3.5 h-3.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-xs font-bold truncate">
                                    {lesson.name}
                                  </p>
                                  {partner && (
                                    <span
                                      className="text-[9.5px] font-bold bg-violet-100 text-violet-800 border border-violet-300 px-1.5 py-0.2 rounded shrink-0"
                                      title={`Bài chia 2 nửa kỳ: ${partner.periods} tiết nửa đầu + ${lesson.periods} tiết nửa sau = ${totalSplitPeriods} tiết`}
                                    >
                                      Chia 2 kỳ ({partner.periods}+{lesson.periods}t)
                                    </span>
                                  )}
                                </div>
                                <p className="text-[9.5px] text-slate-500 truncate">
                                  {lesson.topicName}{lesson.splitNote ? ` • ${lesson.splitNote}` : ""}
                                </p>
                              </div>
                            </label>

                            <div className="flex items-center gap-1 shrink-0">
                              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded px-1.5 py-0.5">
                                <button
                                  type="button"
                                  disabled={!lesson.selected || lesson.periods <= 1}
                                  onClick={() => handlePeriodChange("second", lesson.id, -1)}
                                  className="w-4 h-4 flex items-center justify-center rounded bg-slate-100 text-slate-700 font-bold text-[10px] disabled:opacity-30 cursor-pointer"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  disabled={!lesson.selected}
                                  value={lesson.periods || 1}
                                  onChange={(e) => handleSetPeriodDirect("second", lesson.id, parseInt(e.target.value) || 1)}
                                  className="w-6 text-center text-xs font-bold text-emerald-900 outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={!lesson.selected || lesson.periods >= 20}
                                  onClick={() => handlePeriodChange("second", lesson.id, 1)}
                                  className="w-4 h-4 flex items-center justify-center rounded bg-slate-100 text-slate-700 font-bold text-[10px] disabled:opacity-30 cursor-pointer"
                                >
                                  +
                                </button>
                                <span className="text-[10px] text-slate-500">tiết</span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleJumpToFullYearForLesson(lesson)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                  partner || lesson.splitNote
                                    ? "text-violet-800 bg-violet-100 border border-violet-300"
                                    : "text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200"
                                }`}
                                title="Mở bảng 4 giai đoạn cả năm để chia số tiết bài này vào đúng kỳ (VD: Sau HK I 2t + Đầu HK II 1t)"
                              >
                                Phân 4 kỳ
                              </button>

                              <button
                                type="button"
                                onClick={() => handleMoveLessonToOtherGroup("second", lesson)}
                                className="p-1 text-slate-400 hover:text-blue-700 rounded bg-slate-100 hover:bg-blue-50 transition-colors cursor-pointer"
                                title={partner ? "Gộp toàn bộ tiết sang Nửa đầu kỳ" : "Chuyển hẳn sang Nửa đầu kỳ (30%)"}
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRemoveLesson("second", lesson.id)}
                                className="p-1 text-slate-400 hover:text-red-600 rounded bg-slate-100 hover:bg-red-50 transition-colors cursor-pointer"
                                title="Xóa bài khỏi Nửa sau kỳ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-100 px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600">
            {mode === "custom" ? (
              <span className="font-semibold text-amber-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-amber-600" />
                <span>
                  Đang dùng PPCT Tùy chỉnh ({selectedFirstCount + selectedSecondCount} bài, {totalFirstPeriods + totalSecondPeriods} tiết)
                </span>
              </span>
            ) : (
              <span className="font-medium text-slate-600 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>Áp dụng phân bổ chuẩn GDPT 2018 (SGK Kết nối tri thức)</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={handleSaveAndApply}
              className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Áp dụng cấu hình này</span>
            </button>
          </div>
        </div>

      </div>

      {/* MODAL 1: BROWSE CATALOG FROM TEXTBOOK APPENDIX */}
      {showCatalogModal && (
        <div className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-blue-900 text-white px-5 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-blue-300" />
                <div>
                  <h4 className="text-sm font-bold">Phụ lục Toàn bộ bài học SGK {subject} {grade}</h4>
                  <p className="text-xs text-blue-200">Chọn bài bất kỳ để đưa vào {catalogTargetGroup === "first" ? (isCuoiKy ? "Nửa đầu kỳ (30%)" : "Bài kiểm tra Giữa kỳ") : "Nửa sau kỳ (70%)"}</p>
                </div>
              </div>
              <button
                onClick={() => setShowCatalogModal(false)}
                className="text-blue-200 hover:text-white p-1 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Bar */}
            <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 shrink-0">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Tìm kiếm bài theo số bài, tên bài, chương..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              {isCuoiKy && (
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-slate-500 font-medium">Đích đến:</span>
                  <select
                    value={catalogTargetGroup}
                    onChange={(e) => setCatalogTargetGroup(e.target.value as any)}
                    className="p-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-blue-900 outline-none"
                  >
                    <option value="first">Nửa đầu kỳ (30%)</option>
                    <option value="second">Nửa sau kỳ (70%)</option>
                  </select>
                </div>
              )}
            </div>

            {/* Catalog Lesson List */}
            <div className="p-4 overflow-y-auto flex-1 space-y-4 max-h-[60vh]">
              {catalogTopics.map((topic) => {
                const filteredLessons = (topic.lessons || []).filter(l => {
                  if (!catalogSearch.trim()) return true;
                  const q = catalogSearch.toLowerCase();
                  return l.name.toLowerCase().includes(q) || topic.topicName.toLowerCase().includes(q);
                });

                if (filteredLessons.length === 0) return null;

                return (
                  <div key={topic.topicId || topic.topicName} className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                    <div className="bg-slate-100 px-3.5 py-2 border-b border-slate-200 text-xs font-bold text-slate-800 flex items-center justify-between">
                      <span>{topic.topicName}</span>
                      <span className="text-[10.5px] text-slate-500 font-normal">{filteredLessons.length} bài</span>
                    </div>

                    <div className="divide-y divide-slate-100 p-1">
                      {filteredLessons.map((lesson) => {
                        const lessonKey = extractLessonKey(lesson.name);
                        const inFirst = firstHalf.some(l => extractLessonKey(l.name) === lessonKey);
                        const inSecond = secondHalf.some(l => extractLessonKey(l.name) === lessonKey);

                        return (
                          <div key={lesson.id} className="p-2.5 flex items-center justify-between gap-3 hover:bg-blue-50/40 rounded-lg transition-colors">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800">{lesson.name}</p>
                              <p className="text-[10px] text-slate-500 line-clamp-1">
                                {lesson.learningOutcomes?.recognition?.[0] || lesson.keyConcepts?.join(", ") || "Chuẩn GDPT 2018"}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                                {lesson.periods || 2} tiết
                              </span>

                              {!isCuoiKy ? (
                                <button
                                  type="button"
                                  onClick={() => handleAddLessonFromCatalog(lesson, "first", lesson.periods || 2)}
                                  disabled={inFirst}
                                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                                    inFirst
                                      ? "bg-slate-200 text-slate-500 cursor-not-allowed"
                                      : "bg-blue-600 hover:bg-blue-700 text-white"
                                  }`}
                                >
                                  {inFirst ? "Đã có" : "➕ Thêm vào"}
                                </button>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleAddLessonFromCatalog(lesson, "first", lesson.periods || 2)}
                                    disabled={inFirst}
                                    className={`px-2 py-1 text-[11px] font-bold rounded transition-all cursor-pointer ${
                                      inFirst
                                        ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                                        : "bg-blue-600 hover:bg-blue-700 text-white"
                                    }`}
                                    title="Thêm vào Nửa đầu kỳ"
                                  >
                                    {inFirst ? "✓ Nửa đầu" : "+ Nửa đầu"}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleAddLessonFromCatalog(lesson, "second", lesson.periods || 2)}
                                    disabled={inSecond}
                                    className={`px-2 py-1 text-[11px] font-bold rounded transition-all cursor-pointer ${
                                      inSecond
                                        ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                                        : "bg-emerald-600 hover:bg-emerald-700 text-white"
                                    }`}
                                    title="Thêm vào Nửa sau kỳ"
                                  >
                                    {inSecond ? "✓ Nửa sau" : "+ Nửa sau"}
                                  </button>

                                  {(!inFirst || !inSecond) && (
                                    <button
                                      type="button"
                                      onClick={() => handleAddLessonFromCatalog(lesson, "both", lesson.periods || 2)}
                                      className="px-2 py-1 text-[11px] font-bold rounded transition-all cursor-pointer bg-violet-600 hover:bg-violet-700 text-white flex items-center gap-1"
                                      title="Chia bài này vào cả 2 nửa kỳ (VD: 1 tiết nửa đầu + phần còn lại ở nửa sau)"
                                    >
                                      <Split className="w-3 h-3" />
                                      <span>Chia 2 kỳ</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-slate-100 px-5 py-3 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowCatalogModal(false)}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                Xong
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD CUSTOM TYPED LESSON */}
      {showCustomLessonModal && (
        <div className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-[#0f172a] text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="text-sm font-bold flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-400" />
                <span>Tự thêm bài học / Chuyên đề tùy chỉnh</span>
              </h4>
              <button onClick={() => setShowCustomLessonModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">Tên bài học hoặc chuyên đề:</label>
                <input
                  type="text"
                  value={customLessonName}
                  onChange={(e) => setCustomLessonName(e.target.value)}
                  placeholder="Ví dụ: Ôn tập chương I và hình học thực hành"
                  className="w-full p-2.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">Tên chương / chủ đề (tùy chọn):</label>
                <input
                  type="text"
                  value={customLessonTopic}
                  onChange={(e) => setCustomLessonTopic(e.target.value)}
                  placeholder="Ví dụ: Chương I. Số tự nhiên hoặc Chuyên đề trường"
                  className="w-full p-2.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-800 block mb-1">Số tiết dạy:</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={customLessonPeriods}
                    onChange={(e) => setCustomLessonPeriods(parseInt(e.target.value) || 1)}
                    className="w-full p-2.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-bold text-blue-900"
                  />
                </div>

                {isCuoiKy && (
                  <div>
                    <label className="text-xs font-bold text-slate-800 block mb-1">Phân vào kỳ:</label>
                    <select
                      value={customLessonTargetGroup}
                      onChange={(e) => setCustomLessonTargetGroup(e.target.value as any)}
                      className="w-full p-2 text-xs border border-slate-300 rounded-lg outline-none font-semibold text-slate-800"
                    >
                      <option value="first">Nửa đầu kỳ (30%)</option>
                      <option value="second">Nửa sau kỳ (70%)</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-slate-50 px-5 py-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomLessonModal(false)}
                className="px-3.5 py-1.5 text-xs text-slate-600 bg-white border border-slate-300 rounded-lg"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleCreateCustomLesson}
                disabled={!customLessonName.trim()}
                className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-40 cursor-pointer"
              >
                Thêm bài vào danh sách
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: SAVE PRESET PERMANENTLY */}
      {showSavePresetModal && (
        <div className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-emerald-800 text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="text-sm font-bold flex items-center gap-2">
                <Save className="w-4 h-4 text-emerald-300" />
                <span>Lưu Phân phối chương trình vĩnh viễn</span>
              </h4>
              <button onClick={() => setShowSavePresetModal(false)} className="text-emerald-200 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">Đặt tên bản PPCT:</label>
                <input
                  type="text"
                  value={savePresetName}
                  onChange={(e) => setSavePresetName(e.target.value)}
                  placeholder="Ví dụ: PPCT Toán 7 - HK1 - THCS Chu Văn An"
                  className="w-full p-2.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 font-semibold text-slate-800"
                />
              </div>

              <div className="text-[11px] text-slate-600 bg-emerald-50 border border-emerald-200 p-3 rounded-xl space-y-1">
                <p className="font-bold text-emerald-900">Thông tin lưu trữ vĩnh viễn:</p>
                <p>• Môn học: <strong>{subject} {grade}</strong> ({period})</p>
                <p>• Số bài học đã chọn: <strong>{selectedFirstCount + selectedSecondCount} bài</strong></p>
                <p>• Tổng số tiết: <strong>{totalFirstPeriods + totalSecondPeriods} tiết</strong></p>
                <p className="text-emerald-700 pt-1">Bản PPCT này sẽ được lưu trữ vĩnh viễn trên tài khoản và máy chủ ứng dụng.</p>
              </div>
            </div>

            <div className="bg-slate-50 px-5 py-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSavePresetModal(false)}
                className="px-3.5 py-1.5 text-xs text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmSavePreset}
                disabled={!savePresetName.trim()}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Xác nhận Lưu vĩnh viễn</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
