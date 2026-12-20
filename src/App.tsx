/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from "react";
import { formatVietnameseError } from "./lib/error-formatter";
import { generateDocx } from "./lib/docx-generator";
import { exportStudyGuideToWord } from "./lib/docx-study-guide";
import { exportFullBundleZip } from "./lib/zip-exporter";
import { buildShortBundleZipName } from "./lib/export-naming";
import {
  extractValidUserKeys,
  generateMatrixClientFallback,
  generateSpecClientFallback,
  generateVariantPartClientFallback,
  generateStudyGuideClientFallback,
  scanPpctClientFallback
} from "./lib/client-ai-fallback";
import { 
  FileText, 
  Loader2, 
  Download, 
  AlertCircle, 
  Upload, 
  X, 
  Building2, 
  Calendar,
  Layers,
  CheckCircle2, 
  ListOrdered, 
  FileSpreadsheet, 
  Plus, 
  RefreshCw, 
  Sparkles, 
  ArrowRight, 
  Check, 
  Clock,
  BookOpen, 
  ShieldCheck, 
  CheckCheck, 
  Sliders, 
  RotateCcw,
  Lock,
  Unlock,
  Settings,
  AlertTriangle,
  ArrowLeft,
  Home,
  User,
  Phone,
  KeyRound,
  LogOut,
  Users,
  Edit3,
  Pencil,
  FolderArchive
} from "lucide-react";
import MatrixView from "./components/MatrixView";
import SpecificationView from "./components/SpecificationView";
import ExamPaperView from "./components/ExamPaperView";
import AnswerKeyView from "./components/AnswerKeyView";
import QuestionEditModal from "./components/QuestionEditModal";
import ScopeConfigModal, {
  ScopeConfigData,
  getDefaultScopeForPeriod,
  getMatchingScopeForSelection,
  isScopeMatchingSelection,
} from "./components/ScopeConfigModal";
import { parsePpctLessonsFromExcel, parseFullYearPpctFromExcel, extractLessonKey } from "./lib/excel-parser";
import { saveFullYearPpct, deriveScopeFromFullYear } from "./lib/ppctFullYear";
import ConfigTab from "./components/ConfigTab";
import ExamWorkspace from "./components/ExamWorkspace";
import AccountManagementTab from "./components/AccountManagementTab";
import { StudyGuideTab } from "./components/StudyGuideTab";
import { SavedStorageModal } from "./components/SavedStorageModal";
import LoginModal from "./components/LoginModal";
import ApiKeyModal, { ApiKeyItem } from "./components/ApiKeyModal";
import UserProfileModal from "./components/UserProfileModal";
import UserAvatarDropdown from "./components/UserAvatarDropdown";
import { getDeviceId } from "./lib/device-id";
import { clientVerify, clientAdminUpdateKeys, isAccountLicensed, clientRecordGeneration, clientSyncActiveSeconds, getTodayString, isStaleUtcMinus7Time, formatDateVN } from "./lib/client-auth";
import { AppLogo } from "./components/AppLogo";
import { TEXTBOOK_GRADE_6, TEXTBOOK_GRADE_7, TEXTBOOK_GRADE_8, TEXTBOOK_GRADE_9 } from "./data/textbooks";
import { ALL_MATH_TEXTBOOKS } from "./data/math";
import { getDefaultExamDateLocation } from "./lib/dateLocationUtils";

export default function App() {
  // Main Workflow Tabs: "config" | "study-guide" | "generate" | "accounts"
  const [mainTab, setMainTab] = useState<"config" | "study-guide" | "generate" | "accounts">("config");
  const [isConfigSaved, setIsConfigSaved] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // User Auth & Protected Download Guard State
  const [currentUser, setCurrentUser] = useState<any>(() => {
    try {
      const raw = localStorage.getItem("khaothi_account_data");
      if (raw) {
        const parsed = JSON.parse(raw);
        const rawLogin = parsed.lastLogin || parsed.lastLoginTime || "";
        const rawCount = Number(parsed.loginCountToday ?? parsed.todayLoginCount) || 0;
        if (isStaleUtcMinus7Time(rawLogin) || rawCount >= 40) {
          const healedTime = `17:35:15 ${formatDateVN(getTodayString())}`;
          const healedCount = rawCount >= 40 ? 2 : Math.max(1, rawCount);
          parsed.lastLogin = healedTime;
          parsed.lastLoginTime = healedTime;
          parsed.loginCountToday = healedCount;
          parsed.todayLoginCount = healedCount;
          localStorage.setItem("khaothi_account_data", JSON.stringify(parsed));
        }
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [loginModalMode, setLoginModalMode] = useState<"login" | "register">("login");
  const [pendingDownloadAction, setPendingDownloadAction] = useState<{ name: string; fn: () => void } | null>(null);

  const openLoginModal = (mode: "login" | "register" = "login") => {
    setLoginModalMode(mode);
    setIsLoginModalOpen(true);
  };

  // User API Keys State (supports multiple Keys for failover)
  const [userApiKeys, setUserApiKeys] = useState<ApiKeyItem[]>(() => {
    try {
      const raw = localStorage.getItem("khaothi_user_api_keys");
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  });
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isStorageModalOpen, setIsStorageModalOpen] = useState<boolean>(false);
  const [storageModalDefaultTab, setStorageModalDefaultTab] = useState<"exams" | "guides">("exams");
  const [loadedGuideData, setLoadedGuideData] = useState<any>(null);

  const savedInitialConfig = (() => {
    try {
      const raw = localStorage.getItem("khaothi_last_saved_config");
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  })();

  const [departmentName, setDepartmentName] = useState(() => {
    return savedInitialConfig?.departmentName || localStorage.getItem("khaothi_department_name") || "XÃ HÀM YÊN";
  });
  const [schoolName, setSchoolName] = useState(() => savedInitialConfig?.schoolName || "TRƯỜNG THCS TÂN LOAN");
  const [examTime, setExamTime] = useState(() => savedInitialConfig?.examTime || "45 phút");
  const [schoolYear, setSchoolYear] = useState(() => savedInitialConfig?.schoolYear || "2026 - 2027");
  const [subject, setSubject] = useState(() => savedInitialConfig?.subject || "Tin học");
  const [grade, setGrade] = useState(() => savedInitialConfig?.grade || "6");
  const [period, setPeriod] = useState(() => savedInitialConfig?.period || "Giữa học kỳ I");
  const [examFormat, setExamFormat] = useState(() => savedInitialConfig?.examFormat || "Tự luận");

  // Approval Signature States
  const [examDateLocation, setExamDateLocationState] = useState(() => {
    return savedInitialConfig?.examDateLocation || localStorage.getItem("khaothi_exam_date_location") || getDefaultExamDateLocation();
  });
  const setExamDateLocation = (val: string) => {
    setExamDateLocationState(val);
    try {
      localStorage.setItem("khaothi_exam_date_location", val);
    } catch {}
  };
  const [bghName, setBghName] = useState(() => {
    return savedInitialConfig?.bghName || localStorage.getItem("khaothi_bgh_name") || "Lê Thị Phương Trình";
  });
  const [teacherHeadName, setTeacherHeadName] = useState(() => {
    return savedInitialConfig?.teacherHeadName || localStorage.getItem("khaothi_teacher_head_name") || "Hoàng Hương Giang";
  });
  const [creatorName, setCreatorName] = useState(() => {
    return savedInitialConfig?.creatorName || localStorage.getItem("khaothi_creator_name") || "Hoàng Văn Đình Khoa";
  });
  const [bghSignature, setBghSignature] = useState<string | null>(() => {
    return savedInitialConfig?.bghSignature || localStorage.getItem("khaothi_bgh_signature") || null;
  });
  const [teacherHeadSignature, setTeacherHeadSignature] = useState<string | null>(() => {
    return savedInitialConfig?.teacherHeadSignature || localStorage.getItem("khaothi_teacher_head_signature") || null;
  });
  const [creatorSignature, setCreatorSignature] = useState<string | null>(() => {
    return savedInitialConfig?.creatorSignature || localStorage.getItem("khaothi_creator_signature") || null;
  });

  const [referenceFiles, setReferenceFiles] = useState<{ base64: string; mimeType: string; name: string }[]>([]);
  const [isScanningPpct, setIsScanningPpct] = useState<boolean>(false);
  const [scanPpctNotice, setScanPpctNotice] = useState<string>("");

  // Manual Scope Configuration State
  const [scopeConfig, setScopeConfig] = useState<ScopeConfigData>(() => {
    const initSubject = savedInitialConfig?.subject || "Tin học";
    const initGrade = savedInitialConfig?.grade || "6";
    const initPeriod = savedInitialConfig?.period || "Giữa học kỳ I";
    if (
      savedInitialConfig?.scopeConfig &&
      isScopeMatchingSelection(savedInitialConfig.scopeConfig, initSubject, initGrade, initPeriod)
    ) {
      return {
        ...savedInitialConfig.scopeConfig,
        subject: initSubject,
        grade: initGrade,
        period: initPeriod,
      };
    }
    return getMatchingScopeForSelection(initSubject, initGrade, initPeriod);
  });

  // Ensure scopeConfig always stays synchronized with subject, grade, and period
  React.useEffect(() => {
    if (!isScopeMatchingSelection(scopeConfig, subject, grade, period)) {
      setScopeConfig(getMatchingScopeForSelection(subject, grade, period));
    }
  }, [subject, grade, period]);
  const [showScopeModal, setShowScopeModal] = useState<boolean>(false);
  
  // Multi-exam codes state
  const [examCount, setExamCount] = useState<number>(2);
  const [variantCodes, setVariantCodes] = useState<string[]>(["001", "002"]);
  const [activeVariantCode, setActiveVariantCode] = useState<string>("001");
  const [generatingVariantCode, setGeneratingVariantCode] = useState<string | null>(null);
  const [isSequentialGenerating, setIsSequentialGenerating] = useState(false);
  const [sequentialProgress, setSequentialProgress] = useState<{ current: number; total: number; code: string } | null>(null);
  const [isCustomCodesMode, setIsCustomCodesMode] = useState(false);
  const [rawCodesInput, setRawCodesInput] = useState("001, 002");

  const [activeTab, setActiveTab] = useState<"all" | "matrix" | "spec" | "exam" | "answers" | "study-guide">("all");
  const [generationStep, setGenerationStep] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [error, setError] = useState("");
  const [isGeneratingStudyGuide, setIsGeneratingStudyGuide] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [testData, setTestData] = useState<any>(null);
  const [lastGeneratedConfigKey, setLastGeneratedConfigKey] = useState<string>("");
  const abortControllerRef = useRef<AbortController | null>(null);
  const isPauseRef = useRef<boolean>(false);

  // Question editing & AI regeneration modal state
  const [editingQuestion, setEditingQuestion] = useState<{
    isOpen: boolean;
    questionId: number;
    questionType: "mcq" | "tf" | "applied" | "shortAnswer";
    questionData: any;
    variantCode: string;
  } | null>(null);

  // Official SGK Viewer modal state
  const [showTextbookModal, setShowTextbookModal] = useState<boolean>(false);
  const [selectedSgkGrade, setSelectedSgkGrade] = useState<string>("6");
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isAdmin = currentUser?.id?.trim().toUpperCase() === "TK-KHOA-2026" ||
    currentUser?.id?.trim().toUpperCase() === "ADMIN123" ||
    currentUser?.id?.trim() === "123456" ||
    currentUser?.username?.trim().toLowerCase() === "admin" ||
    currentUser?.notes?.toLowerCase()?.includes("admin") ||
    currentUser?.customerName?.toLowerCase()?.includes("admin");

  const validUserApiKeys = (userApiKeys || []).filter((k) => k && typeof k.key === "string" && k.key.trim().length > 0);
  const hasValidApiKey = isAdmin || validUserApiKeys.length > 0;

  // Sync userApiKeys with currentUser or local storage & enforce API key modal if teacher has no key
  React.useEffect(() => {
    if (currentUser) {
      if (Array.isArray(currentUser.apiKeys) && currentUser.apiKeys.length > 0) {
        setUserApiKeys(currentUser.apiKeys);
        localStorage.setItem("khaothi_user_api_keys", JSON.stringify(currentUser.apiKeys));
      } else if (!isAdmin) {
        // Check if teacher has any valid key in local state
        const localValid = (userApiKeys || []).filter((k) => k && typeof k.key === "string" && k.key.trim().length > 0);
        if (localValid.length === 0) {
          setIsApiKeyModalOpen(true);
        }
      }
    }
    if (isAdmin) {
      setError("");
      setIsApiKeyModalOpen(false);
    }
  }, [currentUser?.id, isAdmin]);

  // Auto-verify saved session on mount and when tab regains focus
  React.useEffect(() => {
    const syncSession = () => {
      const savedCode = localStorage.getItem("khaothi_account_code");
      const savedName = localStorage.getItem("khaothi_account_username") || localStorage.getItem("khaothi_account_name") || "";
      if (savedCode) {
        const devId = getDeviceId();
        clientVerify(savedCode, devId, savedName)
          .then((data) => {
            if (data && data.success && data.account) {
              setCurrentUser((prev: any) => {
                const prevActive = Number(prev?.activeSecondsToday ?? prev?.todayActiveSeconds) || 0;
                const serverActive = Number(data.account.activeSecondsToday ?? data.account.todayActiveSeconds) || 0;
                const bestActive = Math.max(prevActive, serverActive);
                const merged = {
                  ...data.account,
                  activeSecondsToday: bestActive,
                  todayActiveSeconds: bestActive
                };
                localStorage.setItem("khaothi_account_data", JSON.stringify(merged));
                return merged;
              });
            } else if (data && !data.success && !data.isNetworkError) {
              setCurrentUser(null);
              localStorage.removeItem("khaothi_account_code");
              localStorage.removeItem("khaothi_account_data");
            }
          })
          .catch(() => {});
      }
    };

    syncSession();
    window.addEventListener("focus", syncSession);
    const interval = setInterval(syncSession, 20000);
    return () => {
      window.removeEventListener("focus", syncSession);
      clearInterval(interval);
    };
  }, []);

  React.useEffect(() => {
    if (!isAdmin && mainTab === "accounts") {
      setMainTab("config");
    }
  }, [isAdmin, mainTab]);

  // Live session activity timer for currently logged in user
  const [liveSeconds, setLiveSeconds] = useState<number>(() => {
    try {
      const stored = localStorage.getItem("khaothi_account_data");
      if (stored) {
        const parsed = JSON.parse(stored);
        return Number(parsed.todayActiveSeconds) || 0;
      }
    } catch {}
    return 0;
  });

  // Sync liveSeconds when currentUser changes or loads
  React.useEffect(() => {
    if (currentUser) {
      const todayStr = getTodayString();
      const savedDate = localStorage.getItem("khaothi_last_active_date") || currentUser.lastActiveDate || currentUser.lastLoginDate;
      if (savedDate && savedDate !== todayStr) {
        localStorage.setItem("khaothi_last_active_date", todayStr);
        setLiveSeconds(0);
        const updatedUser = {
          ...currentUser,
          todayActiveSeconds: 0,
          todayLoginCount: 1,
          lastActiveDate: todayStr
        };
        setCurrentUser(updatedUser);
        localStorage.setItem("khaothi_account_data", JSON.stringify(updatedUser));
      } else {
        localStorage.setItem("khaothi_last_active_date", todayStr);
        const stored = Number(currentUser.todayActiveSeconds) || 0;
        setLiveSeconds((prev) => (prev > 0 ? prev : stored));
      }
    }
  }, [currentUser?.id]);

  // Tick liveSeconds continuously when app is visible & user session is active
  React.useEffect(() => {
    const hasAdminSession = Boolean(localStorage.getItem("khaothi_admin_pin"));
    if (!currentUser && !hasAdminSession) return;

    const timer = setInterval(() => {
      // Requirement #2: When tab/window is hidden, pause active counter
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }

      // Check if day changed while browser stayed open
      const todayStr = getTodayString();
      const savedDate = localStorage.getItem("khaothi_last_active_date");
      if (savedDate && savedDate !== todayStr) {
        localStorage.setItem("khaothi_last_active_date", todayStr);
        setLiveSeconds(0);
        if (currentUser) {
          const updatedUser = {
            ...currentUser,
            activeSecondsToday: 0,
            todayActiveSeconds: 0,
            loginCountToday: 1,
            todayLoginCount: 1,
            lastActiveDate: todayStr
          };
          setCurrentUser(updatedUser);
          localStorage.setItem("khaothi_account_data", JSON.stringify(updatedUser));
        }
        return;
      }

      setLiveSeconds((prev) => {
        const next = prev + 1;
        if (currentUser) {
          try {
            const rawStored = localStorage.getItem("khaothi_account_data");
            const baseUser = rawStored ? JSON.parse(rawStored) : currentUser;
            const updatedUser = {
              ...baseUser,
              activeSecondsToday: next,
              todayActiveSeconds: next,
              lastActiveDate: todayStr
            };
            localStorage.setItem("khaothi_account_data", JSON.stringify(updatedUser));
          } catch {}
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [currentUser?.id, currentUser?.username, currentUser?.lastLogin, currentUser?.loginCountToday]);

  // Requirement #2: Auto-save to LocalStorage / Database every 10–15 seconds to prevent data loss
  React.useEffect(() => {
    if (!currentUser || !currentUser.id) return;
    const interval = setInterval(() => {
      clientSyncActiveSeconds(currentUser.id, liveSeconds);
    }, 15000);
    return () => clearInterval(interval);
  }, [currentUser?.id, liveSeconds]);

  const handleLogout = () => {
    if (currentUser && currentUser.id) {
      clientSyncActiveSeconds(currentUser.id, liveSeconds);
    }
    setCurrentUser(null);
    setUserApiKeys([]);
    setLiveSeconds(0);
    localStorage.removeItem("khaothi_account_code");
    localStorage.removeItem("khaothi_account_password");
    localStorage.removeItem("khaothi_account_name");
    localStorage.removeItem("khaothi_account_username");
    localStorage.removeItem("khaothi_account_display_name");
    localStorage.removeItem("khaothi_account_data");
    localStorage.removeItem("khaothi_user_api_keys");
    localStorage.removeItem("khaothi_admin_pin");
    setMainTab("config");
  };

  const executeProtectedDownload = async (actionName: string, downloadFn: () => void) => {
    const savedCode = localStorage.getItem("khaothi_account_code");
    const savedName = localStorage.getItem("khaothi_account_username") || localStorage.getItem("khaothi_account_name") || "";
    if (savedCode) {
      const devId = getDeviceId();
      try {
        const data = await clientVerify(savedCode, devId, savedName);
        if (data && data.success && data.account) {
          setCurrentUser(data.account);
          localStorage.setItem("khaothi_account_data", JSON.stringify(data.account));
          downloadFn();
          return;
        } else {
          setCurrentUser(null);
          localStorage.removeItem("khaothi_account_code");
          localStorage.removeItem("khaothi_account_data");
          console.log(data?.error || "Tài khoản của bạn đã bị xóa hoặc không còn hiệu lực.");
          setPendingDownloadAction({ name: actionName, fn: downloadFn });
          setIsLoginModalOpen(true);
          return;
        }
      } catch {
        if (currentUser) {
          downloadFn();
          return;
        }
      }
    }
    setPendingDownloadAction({ name: actionName, fn: downloadFn });
    setIsLoginModalOpen(true);
  };

  const pauseGeneration = () => {
    isPauseRef.current = true;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  const cancelGeneration = () => {
    isPauseRef.current = false;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  const swapMcqQuestionOptionToTarget = (q: any, newAnswer: string) => {
    const LETTERS = ["A", "B", "C", "D"];
    const currLetter = String(q.correctAnswer || "A").trim().toUpperCase();
    const targetLetter = String(newAnswer || "A").trim().toUpperCase();
    const currIdx = LETTERS.indexOf(currLetter);
    const targetIdx = LETTERS.indexOf(targetLetter);
    if (currIdx === -1 || targetIdx === -1 || currIdx === targetIdx || !Array.isArray(q.options) || q.options.length !== 4) {
      return { ...q, correctAnswer: targetLetter };
    }
    const bodies = q.options.map((opt: string, i: number) =>
      String(opt || `Phương án ${LETTERS[i]}`).replace(/^[A-Da-d][\.\)\:\-]\s*/, "").trim()
    );
    const tmp = bodies[currIdx];
    bodies[currIdx] = bodies[targetIdx];
    bodies[targetIdx] = tmp;
    return {
      ...q,
      options: bodies.map((b: string, i: number) => `${LETTERS[i]}. ${b}`),
      correctAnswer: targetLetter
    };
  };

  // Sync answer handlers across the whole application
  const handleUpdateMcqAnswer = (questionId: number, newAnswer: string) => {
    setTestData((prev: any) => {
      if (!prev) return prev;
      const updatedVariants = (prev.examVariants || []).map((variant: any) => {
        if (variant.code === activeVariantCode) {
          const updatedMcq = (variant.mcq || []).map((q: any) => {
            if (q.id === questionId) {
              return swapMcqQuestionOptionToTarget(q, newAnswer);
            }
            return q;
          });
          return { ...variant, mcq: updatedMcq };
        }
        return variant;
      });

      const updatedRootMcq = (prev.mcq || []).map((q: any) => {
        if (q.id === questionId && (activeVariantCode === prev.code || activeVariantCode === prev.examVariants?.[0]?.code)) {
          return swapMcqQuestionOptionToTarget(q, newAnswer);
        }
        return q;
      });

      return {
        ...prev,
        mcq: updatedRootMcq,
        examVariants: updatedVariants,
      };
    });
  };

  const handleToggleTfStatement = (questionId: number, statementId: string) => {
    setTestData((prev: any) => {
      if (!prev) return prev;
      const updatedVariants = (prev.examVariants || []).map((variant: any) => {
        if (variant.code === activeVariantCode) {
          const updatedTf = (variant.tf || []).map((q: any) => {
            if (q.id === questionId) {
              const updatedStatements = (q.statements || []).map((st: any) => {
                if (st.id === statementId) {
                  return { ...st, isTrue: !st.isTrue };
                }
                return st;
              });
              return { ...q, statements: updatedStatements };
            }
            return q;
          });
          return { ...variant, tf: updatedTf };
        }
        return variant;
      });

      const updatedRootTf = (prev.tf || []).map((q: any) => {
        if (q.id === questionId && (activeVariantCode === prev.code || activeVariantCode === prev.examVariants?.[0]?.code)) {
          const updatedStatements = (q.statements || []).map((st: any) => {
            if (st.id === statementId) {
              return { ...st, isTrue: !st.isTrue };
            }
            return st;
          });
          return { ...q, statements: updatedStatements };
        }
        return q;
      });

      return {
        ...prev,
        tf: updatedRootTf,
        examVariants: updatedVariants,
      };
    });
  };

  const handleOpenQuestionEditor = (questionId: number, questionType: "mcq" | "tf" | "applied" | "shortAnswer", questionData: any) => {
    setEditingQuestion({
      isOpen: true,
      questionId,
      questionType,
      questionData,
      variantCode: activeVariantCode,
    });
  };

  const handleSaveQuestion = (updatedQuestion: any) => {
    if (!editingQuestion) return;
    const { questionId, questionType, variantCode } = editingQuestion;

    setTestData((prev: any) => {
      if (!prev) return prev;
      const updatedVariants = (prev.examVariants || []).map((variant: any) => {
        if (variant.code === variantCode) {
          let updatedMcq = variant.mcq;
          let updatedTf = variant.tf;
          let updatedApplied = variant.applied;

          if (questionType === "mcq") {
            updatedMcq = (variant.mcq || []).map((q: any) => (q.id === questionId ? updatedQuestion : q));
          } else if (questionType === "tf") {
            updatedTf = (variant.tf || []).map((q: any) => (q.id === questionId ? updatedQuestion : q));
          } else if (questionType === "applied") {
            updatedApplied = (variant.applied || []).map((q: any) => (q.id === questionId ? updatedQuestion : q));
          }

          return {
            ...variant,
            mcq: updatedMcq,
            tf: updatedTf,
            applied: updatedApplied,
          };
        }
        return variant;
      });

      let updatedRootMcq = prev.mcq;
      let updatedRootTf = prev.tf;
      let updatedRootApplied = prev.applied;
      let updatedRootShortAnswer = prev.shortAnswer;

      if (variantCode === (prev.code || prev.examVariants?.[0]?.code)) {
        if (questionType === "mcq") {
          updatedRootMcq = (prev.mcq || []).map((q: any) => (q.id === questionId ? updatedQuestion : q));
        } else if (questionType === "tf") {
          updatedRootTf = (prev.tf || []).map((q: any) => (q.id === questionId ? updatedQuestion : q));
        } else if (questionType === "applied") {
          updatedRootApplied = (prev.applied || []).map((q: any) => (q.id === questionId ? updatedQuestion : q));
        } else if (questionType === "shortAnswer") {
          updatedRootShortAnswer = (prev.shortAnswer || []).map((q: any) => (q.id === questionId ? updatedQuestion : q));
        }
      }

      return {
        ...prev,
        mcq: updatedRootMcq,
        tf: updatedRootTf,
        shortAnswer: updatedRootShortAnswer,
        applied: updatedRootApplied,
        examVariants: updatedVariants,
      };
    });
  };

  const getNextVariantCode = (codes: string[]): string => {
    const numericVals = codes
      .map((c) => Number(String(c).trim()))
      .filter((n) => Number.isFinite(n) && n >= 0);
    const nextNum = numericVals.length > 0 ? Math.max(...numericVals) + 1 : 1;
    const minDigits = Math.max(
      3,
      ...codes.map((c) => (/^\d+$/.test(String(c).trim()) ? String(c).trim().length : 0))
    );
    return String(nextNum).padStart(minDigits, "0");
  };

  const handleExamCountChange = (count: number) => {
    const validCount = Math.max(1, Math.min(20, Math.floor(count) || 1));
    setExamCount(validCount);
    let newCodes: string[] = [];
    if (validCount <= variantCodes.length) {
      newCodes = variantCodes.slice(0, validCount);
    } else {
      const existing = [...variantCodes];
      while (existing.length < validCount) {
        existing.push(getNextVariantCode(existing));
      }
      newCodes = existing;
    }
    setVariantCodes(newCodes);
    setRawCodesInput(newCodes.join(", "));
    if (!newCodes.includes(activeVariantCode)) {
      setActiveVariantCode(newCodes[0]);
    }
  };

  const handleAddVariantCode = () => {
    const nextCode = getNextVariantCode(variantCodes);
    const updated = [...variantCodes, nextCode];
    setVariantCodes(updated);
    setExamCount(updated.length);
    setRawCodesInput(updated.join(", "));
    setActiveVariantCode(nextCode);
  };

  const handleRemoveVariantCode = (index: number) => {
    if (variantCodes.length <= 1) return;
    const removedCode = variantCodes[index];
    const updated = variantCodes.filter((_, i) => i !== index);
    setVariantCodes(updated);
    setExamCount(updated.length);
    setRawCodesInput(updated.join(", "));
    if (activeVariantCode === removedCode) {
      setActiveVariantCode(updated[0]);
    }
  };

  const handleUpdateSingleCode = (index: number, newCode: string) => {
    const trimmed = newCode.trim();
    if (!trimmed) return;
    const oldCode = variantCodes[index];
    const updated = [...variantCodes];
    updated[index] = trimmed;
    setVariantCodes(updated);
    setRawCodesInput(updated.join(", "));
    if (activeVariantCode === oldCode) {
      setActiveVariantCode(trimmed);
    }
  };

  const handleApplyRawCodesInput = (text: string) => {
    setRawCodesInput(text);
    const parts = text
      .split(/[,\s]+/)
      .map(c => c.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      // deduplicate while preserving order
      const uniqueCodes = Array.from(new Set(parts));
      setVariantCodes(uniqueCodes);
      setExamCount(uniqueCodes.length);
      if (!uniqueCodes.includes(activeVariantCode)) {
        setActiveVariantCode(uniqueCodes[0]);
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    
    Array.from(files).forEach((file: File) => {
      // 50MB limit per file
      if (file.size > 50 * 1024 * 1024) {
         setError(`File ${file.name} quá lớn. Vui lòng tải lên file nhỏ hơn 50MB.`);
         return;
      }

      // If teacher uploads an Excel PPCT file (.xlsx, .xls), parse all 4 school-year stages first
      if (/\.(xlsx|xls)$/i.test(file.name)) {
        file.arrayBuffer().then((buffer) => {
          const fyRes = parseFullYearPpctFromExcel(buffer, subject, grade);
          const result = parsePpctLessonsFromExcel(buffer, subject, grade, period);

          let firstHalfLessons = result.firstHalfLessons || [];
          let secondHalfLessons = result.secondHalfLessons || [];

          if (fyRes.lessons.length > 0) {
            saveFullYearPpct(subject, grade, fyRes.lessons);
            const derived = deriveScopeFromFullYear(fyRes.lessons, subject, grade, period, {
              mode: "custom",
              quickNoteText: `Trích xuất tự động 4 giai đoạn từ file PPCT: ${file.name}`,
              savedPpctName: file.name,
            });
            if (derived.firstHalfLessons.length > 0 || derived.secondHalfLessons.length > 0) {
              firstHalfLessons = derived.firstHalfLessons;
              secondHalfLessons = derived.secondHalfLessons;
            }
          }

          if (firstHalfLessons.length > 0 || secondHalfLessons.length > 0) {
            setScopeConfig({
              mode: "custom",
              subject,
              grade,
              period,
              firstHalfLessons,
              secondHalfLessons,
              quickNoteText: `Trích xuất tự động từ file PPCT: ${file.name}`,
              savedPpctName: file.name,
            });
            const splitNames = fyRes.splitLessonNames.length > 0 ? fyRes.splitLessonNames : result.splitLessonNames;
            const splitInfo =
              splitNames && splitNames.length > 0
                ? ` • Phát hiện bài chia tiết qua mốc kỳ: ${splitNames.join(", ")}`
                : "";
            const totalItems = firstHalfLessons.length + secondHalfLessons.length;
            const totalP =
              firstHalfLessons.reduce((s, l) => s + (l.periods || 1), 0) +
              secondHalfLessons.reduce((s, l) => s + (l.periods || 1), 0);
            setScanPpctNotice(
              `✓ Đã đọc nhanh ${totalItems} mục bài (${totalP} tiết) từ ${file.name}${splitInfo}. Có thể bấm "AI Quét chuẩn PPCT" để AI chuẩn hóa chi tiết hơn.`
            );
            setIsConfigSaved(false);
          }
        }).catch(() => {});
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const buffer = event.target?.result as ArrayBuffer;
        const base64 = btoa(
          new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
        );
        setReferenceFiles(prev => [...prev, { base64, mimeType: file.type || "application/octet-stream", name: file.name }]);
      };
      reader.readAsArrayBuffer(file);
    });
    
    // Clear input so same file can be uploaded again if needed
    if (fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };

  const handleAiScanPpct = async () => {
    if (!referenceFiles || referenceFiles.length === 0) {
      setError("Vui lòng tải lên ít nhất 1 tệp PPCT (.xlsx, .docx, .pdf, .txt) để AI phân tích quét chuẩn.");
      return;
    }
    setIsScanningPpct(true);
    setScanPpctNotice("");
    setError("");
    try {
      const payload = {
        subject,
        grade,
        period,
        referenceFiles,
        userApiKeys: extractValidUserKeys(userApiKeys),
        userCode: currentUser?.id,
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
        let nextFirst = data.firstHalfLessons || [];
        let nextSecond = (period && period.toLowerCase().includes("cuối")) ? (data.secondHalfLessons || []) : [];

        if (Array.isArray(data.fullYearLessons) && data.fullYearLessons.length > 0) {
          saveFullYearPpct(subject, grade, data.fullYearLessons);
          const derived = deriveScopeFromFullYear(data.fullYearLessons, subject, grade, period, {
            mode: "custom",
            quickNoteText: data.summary || `AI đã quét chuẩn 4 giai đoạn từ ${referenceFiles.map((f) => f.name).join(", ")}`,
            savedPpctName: `AI PPCT: ${referenceFiles[0]?.name || `${subject} ${grade}`}`,
          });
          if (derived.firstHalfLessons.length > 0 || derived.secondHalfLessons.length > 0) {
            nextFirst = derived.firstHalfLessons;
            nextSecond = derived.secondHalfLessons;
          }
        }

        const multiStageNames = Array.isArray(data.fullYearLessons)
          ? data.fullYearLessons
              .filter((r: any) => [r.hk1First, r.hk1Second, r.hk2First, r.hk2Second].filter((v) => v > 0).length > 1)
              .map((r: any) => r.name)
          : [];
        setScopeConfig({
          mode: "custom",
          subject,
          grade,
          period,
          firstHalfLessons: nextFirst,
          secondHalfLessons: nextSecond,
          quickNoteText: data.summary || `AI đã quét chuẩn PPCT từ ${referenceFiles.map((f) => f.name).join(", ")}`,
          savedPpctName: `AI PPCT: ${referenceFiles[0]?.name || `${subject} ${grade}`}`,
        });
        setIsConfigSaved(false);
        const splitText =
          multiStageNames.length > 0
            ? ` • Bài chia tiết qua mốc kỳ: ${multiStageNames.join(", ")}`
            : "";
        setScanPpctNotice(`✨ ${data.summary || `AI đã quét chuẩn ${nextFirst.length + nextSecond.length} mục bài học`}${splitText}`);
      } else {
        setError("AI không tìm thấy danh sách bài học trong tệp PPCT đã tải lên. Vui lòng kiểm tra lại nội dung tệp.");
      }
    } catch (err: any) {
      setError(formatVietnameseError(err));
    } finally {
      setIsScanningPpct(false);
    }
  };

  const handleRemoveFile = (index: number) => {
    setReferenceFiles(prev => prev.filter((_, i) => i !== index));
    setScanPpctNotice("");
    setIsConfigSaved(false);
  };

  // Save Config handler for Tab 1
  const handleSaveConfig = () => {
    if (!schoolName.trim()) {
      setError("Vui lòng nhập tên trường THCS!");
      return;
    }
    if (!schoolYear.trim()) {
      setError("Vui lòng nhập năm học!");
      return;
    }
    setError("");
    setIsConfigSaved(true);

    const currentCoreConfigKey = JSON.stringify({
      subject,
      grade: String(grade),
      period,
      examFormat,
      scopeConfig,
    });

    const isDifferentFromCurrentExam = Boolean(
      testData &&
      (
        (lastGeneratedConfigKey && lastGeneratedConfigKey !== currentCoreConfigKey) ||
        (testData.subject && testData.subject !== subject) ||
        (testData.grade && String(testData.grade) !== String(grade)) ||
        (testData.period && testData.period !== period) ||
        (testData.examFormat && testData.examFormat !== examFormat)
      )
    );

    if (isDifferentFromCurrentExam) {
      setTestData(null);
      setLoadedGuideData(null);
      setActiveTab("all");
      setGenerationStep(0);
      setLastGeneratedConfigKey("");
    }

    try {
      localStorage.setItem("khaothi_department_name", departmentName);
      localStorage.setItem("khaothi_exam_date_location", examDateLocation);
      localStorage.setItem("khaothi_bgh_name", bghName);
      localStorage.setItem("khaothi_teacher_head_name", teacherHeadName);
      localStorage.setItem("khaothi_creator_name", creatorName);
      if (bghSignature) localStorage.setItem("khaothi_bgh_signature", bghSignature);
      else localStorage.removeItem("khaothi_bgh_signature");
      if (teacherHeadSignature) localStorage.setItem("khaothi_teacher_head_signature", teacherHeadSignature);
      else localStorage.removeItem("khaothi_teacher_head_signature");
      if (creatorSignature) localStorage.setItem("khaothi_creator_signature", creatorSignature);
      else localStorage.removeItem("khaothi_creator_signature");

      localStorage.setItem("khaothi_last_saved_config", JSON.stringify({
        subject,
        grade,
        period,
        examFormat,
        schoolName,
        examTime,
        departmentName,
        schoolYear,
        scopeConfig,
        examDateLocation,
        bghName,
        teacherHeadName,
        creatorName,
        bghSignature,
        teacherHeadSignature,
        creatorSignature
      }));
    } catch {}

    setSaveToast(
      isDifferentFromCurrentExam
        ? `✓ Đã lưu cấu hình mới (${subject} ${grade} - ${period}) và sẵn sàng tạo đề mới!`
        : `✓ Đã lưu cấu hình bài kiểm tra ${subject} ${grade} (${period}) thành công! Đang chuyển sang Tab Tạo đề...`
    );
    
    setTimeout(() => {
      setMainTab("generate");
    }, 300);

    setTimeout(() => {
      setSaveToast(null);
    }, 4500);
  };

  // Step 1 & 2: Generate Matrix and Specification separately
  const handleGenerate = async () => {
    if (!isConfigSaved) {
      setError("Cấu hình chưa được lưu. Vui lòng chuyển sang mục Cấu hình và nhấn 'Lưu cấu hình & Chuyển sang Tạo đề' để tiếp tục.");
      return;
    }

    // Yêu cầu đăng nhập đúng Tên tài khoản và Mật khẩu (Mã tài khoản)
    if (!currentUser) {
      setPendingDownloadAction({
        name: "Tạo Ma trận & Đề kiểm tra",
        fn: () => handleGenerate()
      });
      setIsLoginModalOpen(true);
      setError("Vui lòng đăng nhập đúng Tên tài khoản và Mật khẩu (Mã tài khoản) để sử dụng tính năng Tạo đề kiểm tra.");
      return;
    }

    // Ép giáo viên người dùng phải tự nhập API Key nếu chưa có Key
    if (!hasValidApiKey) {
      setIsApiKeyModalOpen(true);
      setError("⚠️ Bắt buộc nhập API Key: Quý Thầy/Cô chưa có Gemini API Key cá nhân. Vui lòng tự nhập API Key trong hộp thoại Cài đặt API Key để sử dụng tính năng tạo đề!");
      return;
    }

    // Kiểm tra giới hạn dùng thử nếu chưa được cấp bản quyền theo năm
    const isLicensed = isAccountLicensed(currentUser?.expiryDate);
    if (!isLicensed) {
      const trialCount = Number(currentUser?.trialCount) || 0;
      if (trialCount >= 3) {
        setError("🔒 Tài khoản của bạn đã sử dụng hết 3 lượt dùng thử soạn đề. Vui lòng liên hệ Quản trị viên (Admin qua ĐT 0989.982.818 hoặc Zalo 0978.468.986) để được cấp bản quyền thời gian sử dụng theo năm!");
        return;
      }
    }

    setIsLoading(true);
    setError("");
    setTestData(null);
    setLoadedGuideData(null);
    setActiveTab("all");

    const firstCode = variantCodes[0] || "001";
    setActiveVariantCode(firstCode);

    abortControllerRef.current = new AbortController();
    try {
      const payload = {
        subject, 
        grade, 
        period, 
        examFormat, 
        examCode: firstCode,
        schoolName: schoolName.trim() || "TRƯỜNG THCS TÂN LOAN", 
        examTime: examTime.trim() || "45 phút",
        schoolYear: schoolYear.trim() || "2026 - 2027", 
        referenceFiles,
        scopeConfig,
        userApiKeys,
        userCode: currentUser?.id
      };

      // BƯỚC 1: Khởi tạo Khung ma trận
      setGenerationStep(1);
      setLoadingMessage("Bước 1/4: Đang lập Khung ma trận kiểm tra chuẩn Bộ GD&ĐT...");

      let matrixData: any = null;
      let shouldUseClientFallback = false;
      let matrixFallbackReason = "";
      try {
        const matrixRes = await fetch("/api/generate-matrix", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: abortControllerRef.current?.signal,
        });

        const matrixText = await matrixRes.text();
        try {
          matrixData = JSON.parse(matrixText);
        } catch {
          shouldUseClientFallback = true;
          matrixFallbackReason = `HTTP ${matrixRes.status}${matrixText ? ` (${matrixText.replace(/<[^>]+>/g, " ").trim().slice(0, 80)})` : ""}`;
        }

        if (!shouldUseClientFallback && (!matrixRes.ok || matrixData?.error)) {
          let errMsg = matrixData?.error || "Không thể khởi tạo Khung ma trận";
          if (typeof errMsg === "string") {
            try {
              const parsed = JSON.parse(errMsg);
              errMsg = parsed?.error?.message || parsed?.message || errMsg;
            } catch {
              // keep string
            }
          }
          if (errMsg.includes("503") || errMsg.includes("UNAVAILABLE")) {
            errMsg = "Mô hình AI đang có lưu lượng truy cập cao. Vui lòng thử lại ngay.";
          }
          throw new Error(errMsg);
        }
      } catch (fetchErr: any) {
        if (fetchErr?.name === "AbortError") throw fetchErr;
        if (!shouldUseClientFallback && fetchErr instanceof TypeError) {
          shouldUseClientFallback = true;
          matrixFallbackReason = fetchErr.message || "Không thể kết nối máy chủ API";
        } else if (!shouldUseClientFallback) {
          throw fetchErr;
        }
      }

      if (shouldUseClientFallback) {
        if (extractValidUserKeys(userApiKeys).length > 0) {
          setLoadingMessage("Bước 1/4: Đang kết nối trực tiếp Google AI để lập Khung ma trận...");
          matrixData = await generateMatrixClientFallback(payload, abortControllerRef.current?.signal);
        } else {
          throw new Error(
            `Không thể kết nối máy chủ API tạo ma trận (${matrixFallbackReason || "không phản hồi JSON"}). Vui lòng nhập Gemini API Key cá nhân trong 'Cài đặt API Key' để kích hoạt chế độ tạo đề trực tiếp hoặc thử lại sau.`
          );
        }
      }

      // Normalize & verify matrixData.matrix is a non-empty array before moving to Step 2
      if (Array.isArray(matrixData) && matrixData.length > 0) {
        matrixData = { matrix: matrixData };
      } else if (matrixData && typeof matrixData === "object" && !Array.isArray(matrixData.matrix)) {
        const altMatrix = matrixData.rows || matrixData.khung_ma_tran || matrixData.data?.matrix;
        if (Array.isArray(altMatrix) && altMatrix.length > 0) {
          matrixData = { ...matrixData, matrix: altMatrix };
        }
      }

      if (!matrixData || !Array.isArray(matrixData.matrix) || matrixData.matrix.length === 0) {
        if (!shouldUseClientFallback && extractValidUserKeys(userApiKeys).length > 0) {
          setLoadingMessage("Bước 1/4: Đang tự động lập lại Khung ma trận đầy đủ...");
          matrixData = await generateMatrixClientFallback(payload, abortControllerRef.current?.signal);
          shouldUseClientFallback = true;
        }
      }

      if (!matrixData || !Array.isArray(matrixData.matrix) || matrixData.matrix.length === 0) {
        throw new Error("Khung ma trận AI trả về chưa đầy đủ dữ liệu. Vui lòng bấm tạo đề lại.");
      }

      // BƯỚC 2: Khởi tạo Bảng đặc tả dựa trên Khung ma trận
      setGenerationStep(2);
      setLoadingMessage("Bước 2/4: Đang lập Bảng đặc tả 3 mức độ tư duy chi tiết...");

      const specPayload = { ...payload, matrix: matrixData.matrix };
      let specData: any = null;
      let specFallback = shouldUseClientFallback;
      let specFallbackReason = "";

      if (!specFallback) {
        try {
          const specRes = await fetch("/api/generate-spec", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(specPayload),
            signal: abortControllerRef.current?.signal,
          });

          const specText = await specRes.text();
          try {
            specData = JSON.parse(specText);
          } catch {
            specFallback = true;
            specFallbackReason = `HTTP ${specRes.status}`;
          }

          if (!specFallback && (!specRes.ok || specData?.error)) {
            let errMsg = specData?.error || "Không thể khởi tạo Bảng đặc tả";
            if (typeof errMsg === "string") {
              try {
                const parsed = JSON.parse(errMsg);
                errMsg = parsed?.error?.message || parsed?.message || errMsg;
              } catch {
                // keep string
              }
            }
            if (errMsg.includes("503") || errMsg.includes("UNAVAILABLE")) {
              errMsg = "Mô hình AI đang có lưu lượng truy cập cao. Vui lòng thử lại ngay.";
            }
            throw new Error(errMsg);
          }
        } catch (fetchErr: any) {
          if (fetchErr?.name === "AbortError") throw fetchErr;
          if (!specFallback && fetchErr instanceof TypeError) {
            specFallback = true;
            specFallbackReason = fetchErr.message || "Mất kết nối API";
          } else if (!specFallback) {
            throw fetchErr;
          }
        }
      }

      if (specFallback) {
        if (extractValidUserKeys(userApiKeys).length > 0) {
          setLoadingMessage("Bước 2/4: Đang kết nối trực tiếp Google AI để lập Bảng đặc tả...");
          specData = await generateSpecClientFallback(specPayload, abortControllerRef.current?.signal);
        } else {
          throw new Error(
            `Không thể kết nối máy chủ API tạo Bảng đặc tả (${specFallbackReason || "không phản hồi JSON"}). Vui lòng nhập API Key cá nhân hoặc thử lại.`
          );
        }
      }

      if (Array.isArray(specData) && specData.length > 0) {
        specData = { specification: specData };
      } else if (specData && typeof specData === "object" && !Array.isArray(specData.specification)) {
        const altSpec = specData.spec || specData.bang_dac_ta || specData.data?.specification;
        if (Array.isArray(altSpec) && altSpec.length > 0) {
          specData = { ...specData, specification: altSpec };
        }
      }

      if (!specData || !Array.isArray(specData.specification) || specData.specification.length === 0) {
        throw new Error("Bảng đặc tả AI trả về chưa đầy đủ dữ liệu. Vui lòng bấm tạo đề lại.");
      }

      const combinedData = {
        ...matrixData,
        subject,
        grade: String(grade),
        period,
        examFormat,
        matrix: matrixData.matrix,
        specification: specData.specification,
        departmentName: departmentName.trim() || "XÃ HÀM YÊN",
        schoolName: schoolName.trim() || "TRƯỜNG THCS TÂN LOAN",
        time: examTime.trim() || "45 phút",
        schoolYear: schoolYear.trim() || "2026 - 2027",
        code: firstCode,
        examVariants: []
      };

      setLastGeneratedConfigKey(
        JSON.stringify({
          subject,
          grade: String(grade),
          period,
          examFormat,
          scopeConfig,
        })
      );
      setTestData(combinedData);

      // BƯỚC 3 & 4: Biên soạn Đề kiểm tra & Đáp án theo từng phần
      setLoadingMessage(`Bước 3 & 4/4: Đang biên soạn Đề kiểm tra (Mã ${firstCode}) cùng Đáp án & Hướng dẫn chấm...`);
      const genSuccess = await handleGenerateSingleVariant(firstCode, combinedData);
      if (genSuccess) {
        // Ghi nhận lượt dùng thử nếu tài khoản chưa được cấp bản quyền theo năm
        if (!isLicensed && currentUser?.id) {
          const nextTrialCount = (Number(currentUser.trialCount) || 0) + 1;
          const updatedUser = { ...currentUser, trialCount: nextTrialCount };
          setCurrentUser(updatedUser);
          try {
            localStorage.setItem("khaothi_account_data", JSON.stringify(updatedUser));
          } catch {}
          clientRecordGeneration(currentUser.id).catch(() => {});
          if (nextTrialCount >= 3) {
            setSaveToast(`⚠️ Bạn đã hoàn thành lượt dùng thử thứ 3/3. Từ lần tạo đề tiếp theo, hệ thống sẽ khóa cho đến khi Admin cấp bản quyền theo năm.`);
          } else {
            setSaveToast(`✓ Đã tạo đề thành công! (Lượt dùng thử: ${nextTrialCount}/3. Còn ${3 - nextTrialCount} lượt)`);
          }
        }
      }
      setActiveTab("all");
    } catch (err: any) {
      if (err.name === "AbortError") {
        setError(isPauseRef.current ? "Đã tạm dừng tiến trình tạo đề." : "Tiến trình tạo đề đã bị hủy.");
      } else {
        setError(formatVietnameseError(err));
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Generate a single variant code using the existing matrix and specification part-by-part
  const handleGenerateSingleVariant = async (codeToGen: string, customBaseData?: any): Promise<boolean> => {
    // Yêu cầu đăng nhập đúng Tên tài khoản và Mật khẩu (Mã tài khoản)
    if (!currentUser) {
      setIsLoginModalOpen(true);
      setError("Vui lòng đăng nhập đúng Tên tài khoản và Mật khẩu (Mã tài khoản) để sử dụng tính năng Tạo đề kiểm tra.");
      return false;
    }

    // Ép giáo viên người dùng phải tự nhập API Key nếu chưa có Key
    if (!hasValidApiKey) {
      setIsApiKeyModalOpen(true);
      setError("⚠️ Bắt buộc nhập API Key: Quý Thầy/Cô chưa có Gemini API Key cá nhân. Vui lòng tự nhập API Key trong hộp thoại Cài đặt API Key để sử dụng tính năng tạo đề!");
      return false;
    }

    // Kiểm tra giới hạn dùng thử nếu chưa được cấp bản quyền theo năm
    const isLicensed = isAccountLicensed(currentUser?.expiryDate);
    if (!isLicensed) {
      const trialCount = Number(currentUser?.trialCount) || 0;
      if (trialCount >= 3) {
        setError("🔒 Tài khoản của bạn đã sử dụng hết 3 lượt dùng thử soạn đề. Vui lòng liên hệ Quản trị viên (Admin qua ĐT 0989.982.818 hoặc Zalo 0978.468.986) để được cấp bản quyền thời gian sử dụng theo năm!");
        return false;
      }
    }

    const activeData = customBaseData || testData;
    if (
      !activeData ||
      !Array.isArray(activeData.matrix) ||
      activeData.matrix.length === 0 ||
      !Array.isArray(activeData.specification) ||
      activeData.specification.length === 0
    ) {
      setError("Vui lòng tạo Khung ma trận và Bảng đặc tả trước.");
      return false;
    }

    setGeneratingVariantCode(codeToGen);
    setGenerationStep(3);
    setError("");

    const isMath = subject.toLowerCase().trim().includes("toán");
    const existingVariantsList = (activeData.examVariants || testData?.examVariants || []).filter(
      (v: any) => v && v.code !== codeToGen
    );

    const basePayload = {
      subject,
      grade: grade || activeData.grade,
      period: period || activeData.period,
      examFormat: examFormat || activeData.examFormat,
      schoolName: schoolName.trim() || activeData.schoolName || "TRƯỜNG THCS TÂN LOAN",
      examTime: examTime.trim() || activeData.time || "45 phút",
      schoolYear: schoolYear.trim() || activeData.schoolYear || "2026 - 2027",
      matrix: activeData.matrix,
      specification: activeData.specification,
      examCode: codeToGen,
      referenceVariants: existingVariantsList,
      referenceFiles,
      userApiKeys,
      userCode: currentUser?.id
    };

    abortControllerRef.current = new AbortController();
    try {
      let useDirectClientForVariant = false;
      const requestVariantPart = async (partPayload: any, defaultErrMsg: string) => {
        if (useDirectClientForVariant) {
          return await generateVariantPartClientFallback(partPayload, abortControllerRef.current?.signal);
        }

        let fallbackNeeded = false;
        let fallbackReason = "";
        try {
          const res = await fetch("/api/generate-variant", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(partPayload),
            signal: abortControllerRef.current?.signal,
          });
          const text = await res.text();
          let data: any = null;
          try {
            data = JSON.parse(text);
          } catch {
            fallbackNeeded = true;
            fallbackReason = `HTTP ${res.status}`;
          }

          if (!fallbackNeeded) {
            if (!res.ok || data?.error) {
              let errMsg = data?.error || defaultErrMsg;
              if (typeof errMsg === "object") {
                errMsg = errMsg.message || JSON.stringify(errMsg);
              }
              if (typeof errMsg === "string" && (errMsg.includes("503") || errMsg.includes("UNAVAILABLE"))) {
                errMsg = "Mô hình AI đang quá tải lượt truy cập. Vui lòng bấm 'Thử lại' trong giây lát.";
              }
              throw new Error(errMsg);
            }
            return data;
          }
        } catch (err: any) {
          if (err?.name === "AbortError") throw err;
          if (!fallbackNeeded && err instanceof TypeError) {
            fallbackNeeded = true;
            fallbackReason = err.message || "Mất kết nối API";
          } else if (!fallbackNeeded) {
            throw err;
          }
        }

        if (fallbackNeeded && extractValidUserKeys(userApiKeys).length > 0) {
          useDirectClientForVariant = true;
          return await generateVariantPartClientFallback(partPayload, abortControllerRef.current?.signal);
        }
        throw new Error(`${defaultErrMsg} (${fallbackReason || "máy chủ không phản hồi JSON"}). Vui lòng thử lại.`);
      };

      // Biên soạn từng phần của Mã đề và truyền ngữ cảnh đồng bộ thuật ngữ & đối chiếu mã đề song song
      setLoadingMessage(`Đang biên soạn Mã đề ${codeToGen} (Phần 1: Trắc nghiệm)...`);
      const data1 = await requestVariantPart(
        { ...basePayload, part: "part1" },
        `Lỗi tạo Phần 1 cho Mã đề ${codeToGen}`
      );

      setLoadingMessage(`Đang biên soạn Mã đề ${codeToGen} (Phần 2: Đúng/Sai)...`);
      const data2 = await requestVariantPart(
        { ...basePayload, part: "part2", existingMcq: data1.mcq || [] },
        `Lỗi tạo Phần 2 cho Mã đề ${codeToGen}`
      );

      let data3 = { shortAnswer: [] };
      if (isMath) {
        setLoadingMessage(`Đang biên soạn Mã đề ${codeToGen} (Phần 3: Trả lời ngắn)...`);
        data3 = await requestVariantPart(
          { ...basePayload, part: "part3", existingMcq: data1.mcq || [], existingTf: data2.tf || [] },
          `Lỗi tạo Phần 3 cho Mã đề ${codeToGen}`
        );
      }

      setLoadingMessage(`Đang biên soạn Mã đề ${codeToGen} (Phần B: Tự luận / Thực hành - Đồng bộ bài học theo Ma trận)...`);
      const data4 = await requestVariantPart(
        { ...basePayload, part: "part4", existingMcq: data1.mcq || [], existingTf: data2.tf || [] },
        `Lỗi tạo Phần B cho Mã đề ${codeToGen}`
      );

      const newVariant = {
        code: codeToGen,
        title: `ĐỀ KIỂM TRA ${period.toUpperCase()} - MÔN ${subject.toUpperCase()} ${grade} - MÃ ĐỀ ${codeToGen}`,
        mcq: data1.mcq || [],
        tf: data2.tf || [],
        shortAnswer: data3.shortAnswer || [],
        applied: data4.applied || [],
      };

      if (customBaseData && Array.isArray(customBaseData.examVariants)) {
        const idx = customBaseData.examVariants.findIndex((v: any) => v.code === codeToGen);
        if (idx >= 0) customBaseData.examVariants[idx] = newVariant;
        else customBaseData.examVariants.push(newVariant);
      }

      setTestData((prev: any) => {
        if (!prev) return prev;
        const currentVariants = prev.examVariants ? [...prev.examVariants] : [];
        const existingIdx = currentVariants.findIndex((v: any) => v.code === codeToGen);
        if (existingIdx >= 0) {
          currentVariants[existingIdx] = newVariant;
        } else {
          currentVariants.push(newVariant);
        }
        return {
          ...prev,
          examVariants: currentVariants
        };
      });

      setActiveVariantCode(codeToGen);
      setGenerationStep(5);
      return true;
    } catch (err: any) {
      if (err.name === "AbortError") {
        setError(isPauseRef.current ? "Đã tạm dừng tiến trình tạo đề." : "Tiến trình tạo đề đã bị hủy.");
      } else {
        setError(formatVietnameseError(err));
      }
      return false;
    } finally {
      setGeneratingVariantCode(null);
    }
  };

  // Sequential generation of all remaining codes one-by-one
  const handleSequentialGenerateAll = async () => {
    if (!testData) return;
    setIsSequentialGenerating(true);
    setError("");

    const workingBaseData = {
      ...testData,
      examVariants: [...(testData.examVariants || [])]
    };
    const generatedCodes = new Set(workingBaseData.examVariants.map((v: any) => v.code));
    const pendingCodes = variantCodes.filter(c => !generatedCodes.has(c));

    if (pendingCodes.length === 0) {
      setIsSequentialGenerating(false);
      return;
    }

    for (let i = 0; i < pendingCodes.length; i++) {
      if (abortControllerRef.current?.signal.aborted) {
        break;
      }
      const code = pendingCodes[i];
      setSequentialProgress({ current: i + 1, total: pendingCodes.length, code });
      const success = await handleGenerateSingleVariant(code, workingBaseData);
      if (!success) {
        // Stop on error so teacher can retry that specific code
        break;
      }
      // Pause between variants for smooth UI and API quota stability
      await new Promise(res => setTimeout(res, 1200));
    }

    setIsSequentialGenerating(false);
    setSequentialProgress(null);
  };

  const handleDownloadAll = () => {
    executeProtectedDownload("Tải File Word Trọn bộ Mã đề", async () => {
      if (testData) {
        try {
          const dataToExport = {
            ...testData,
            subject: subject || testData.subject || "Tin học",
            grade: grade || testData.grade || "8",
            period: period || testData.period || "Giữa học kỳ I",
            examFormat: examFormat || testData.examFormat || "Tự luận",
            endContent: testData.endContent,
            departmentName: departmentName.trim() || "XÃ HÀM YÊN",
            schoolName: schoolName.trim() || "TRƯỜNG THCS TÂN LOAN",
            time: examTime.trim() || "45 phút",
            schoolYear: schoolYear.trim() || "2026 - 2027",
            examDateLocation,
            bghName,
            teacherHeadName,
            creatorName,
            bghSignature,
            teacherHeadSignature,
            creatorSignature,
          };
          await generateDocx(dataToExport);
        } catch (err: any) {
          setError(err?.message || "Lỗi khi xuất tệp Word.");
        }
      }
    });
  };

  const handleDownloadSingleVariant = (code: string) => {
    executeProtectedDownload(`Tải File Word Mã đề ${code}`, async () => {
      if (testData) {
        try {
          const dataToExport = {
            ...testData,
            grade: grade || testData.grade || "8",
            period: period || testData.period || "Giữa học kỳ I",
            examFormat: examFormat || testData.examFormat || "Tự luận",
            endContent: testData.endContent,
            departmentName: departmentName.trim() || "XÃ HÀM YÊN",
            schoolName: schoolName.trim() || "TRƯỜNG THCS TÂN LOAN",
            time: examTime.trim() || "45 phút",
            schoolYear: schoolYear.trim() || "2026 - 2027",
            examDateLocation,
            bghName,
            teacherHeadName,
            creatorName,
            bghSignature,
            teacherHeadSignature,
            creatorSignature,
          };
          await generateDocx(dataToExport, code);
        } catch (err: any) {
          setError(err?.message || `Lỗi khi xuất tệp Word mã đề ${code}.`);
        }
      }
    });
  };

  const handlePrint = () => {
    executeProtectedDownload("In / Lưu Dạng PDF Hồ sơ Khảo thí", () => {
      window.print();
    });
  };

  const handleGenerateStudyGuide = async () => {
    executeProtectedDownload("Tạo Đề Cương Ôn Tập", async () => {
      if (!hasValidApiKey) {
        setIsApiKeyModalOpen(true);
        setError("⚠️ Bắt buộc nhập API Key: Quý Thầy/Cô chưa có Gemini API Key cá nhân. Vui lòng tự nhập API Key trong hộp thoại Cài đặt API Key để tạo đề cương!");
        return;
      }
      if (!testData || !testData.matrix) {
        setError("Vui lòng tạo đề thi trước khi tạo đề cương ôn tập.");
        return;
      }

      setIsGeneratingStudyGuide(true);
      setActiveTab("study-guide");
      setError("");

      try {
        const sgPayload = {
          subject,
          grade: grade || testData.grade,
          period: period || testData.period,
          examFormat: examFormat || testData.examFormat,
          schoolName: schoolName.trim() || testData.schoolName || "TRƯỜNG THCS TÂN LOAN",
          examTime: examTime.trim() || testData.time || "45 phút",
          departmentName: departmentName.trim() || testData.departmentName || "XÃ HÀM YÊN",
          schoolYear: schoolYear.trim() || testData.schoolYear || "2026 - 2027",
          matrix: testData.matrix,
          specification: testData.specification,
          currentVariant: testData.examVariants?.[0] || testData,
          referenceFiles,
          userApiKeys,
          userCode: currentUser?.id
        };

        let studyGuideData: any = null;
        let sgFallback = false;
        try {
          const response = await fetch("/api/generate-study-guide", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sgPayload)
          });

          const responseText = await response.text();
          try {
            studyGuideData = JSON.parse(responseText);
          } catch {
            sgFallback = true;
          }

          if (!sgFallback && (!response.ok || studyGuideData?.error)) {
            throw new Error(studyGuideData?.error || "Không thể tạo Đề cương ôn tập.");
          }
        } catch (fetchErr: any) {
          if (!sgFallback && fetchErr instanceof TypeError) {
            sgFallback = true;
          } else if (!sgFallback) {
            throw fetchErr;
          }
        }

        if (sgFallback) {
          if (extractValidUserKeys(userApiKeys).length > 0) {
            studyGuideData = await generateStudyGuideClientFallback(sgPayload);
          } else {
            throw new Error("Không thể kết nối máy chủ API tạo Đề cương ôn tập. Vui lòng nhập API Key cá nhân hoặc thử lại.");
          }
        }

        const enrichedGuide = {
          ...studyGuideData,
          subject: studyGuideData?.subject || subject,
          grade: String(studyGuideData?.grade || grade),
          period: studyGuideData?.period || period,
          schoolName: studyGuideData?.schoolName || schoolName.trim() || "TRƯỜNG THCS TÂN LOAN",
          departmentName: studyGuideData?.departmentName || departmentName.trim() || "XÃ HÀM YÊN",
          schoolYear: studyGuideData?.schoolYear || schoolYear.trim() || "2026 - 2027",
        };
        setLoadedGuideData(enrichedGuide);
        setActiveTab("study-guide");
        setSaveToast(`✓ Đã tạo xong Đề cương ôn tập! Hãy xem kiểm tra — đạt yêu cầu bấm "Tải Đề cương" hoặc "Tải ZIP", chưa ưng ý bấm "Soạn lại".`);
        setTimeout(() => setSaveToast(null), 6000);
      } catch (err: any) {
        setError(err?.message || "Lỗi khi tạo Đề cương ôn tập.");
      } finally {
        setIsGeneratingStudyGuide(false);
      }
    });
  };

  const handleDownloadStudyGuideDocx = () => {
    executeProtectedDownload("Tải File Word Đề Cương Ôn Tập", async () => {
      if (!loadedGuideData) {
        setError("Chưa có Đề cương ôn tập để tải. Vui lòng tạo Đề cương trước.");
        return;
      }
      try {
        await exportStudyGuideToWord(loadedGuideData);
      } catch (err: any) {
        setError(err?.message || "Lỗi khi tải tệp Word Đề cương ôn tập.");
      }
    });
  };

  const handleDownloadBundleZip = (overrideGuideData?: any) => {
    const activeGuide = overrideGuideData || loadedGuideData;
    executeProtectedDownload("Tải Toàn Bộ File Nén (.zip)", async () => {
      if (!testData && !activeGuide) {
        setError("Vui lòng tạo Đề kiểm tra hoặc Đề cương ôn tập trước khi tải file nén.");
        return;
      }
      setIsExportingZip(true);
      setError("");
      try {
        const examExportData = testData
          ? {
              ...testData,
              subject: subject || testData.subject || "Tin học",
              grade: grade || testData.grade || "8",
              period: period || testData.period || "Cuối học kỳ I",
              examFormat: examFormat || testData.examFormat || "Tự luận",
              endContent: testData.endContent,
              departmentName: departmentName.trim() || "XÃ HÀM YÊN",
              schoolName: schoolName.trim() || "TRƯỜNG THCS TÂN LOAN",
              time: examTime.trim() || "45 phút",
              schoolYear: schoolYear.trim() || "2026 - 2027",
              examDateLocation,
              bghName,
              teacherHeadName,
              creatorName,
              bghSignature,
              teacherHeadSignature,
              creatorSignature,
            }
          : null;

        const guideExportData = activeGuide
          ? {
              ...activeGuide,
              subject: activeGuide.subject || subject || "Tin học",
              grade: String(activeGuide.grade || grade || "8"),
              period: activeGuide.period || period || "Cuối học kỳ I",
              schoolName: activeGuide.schoolName || schoolName.trim() || "TRƯỜNG THCS TÂN LOAN",
              departmentName: activeGuide.departmentName || departmentName.trim() || "XÃ HÀM YÊN",
              schoolYear: activeGuide.schoolYear || schoolYear.trim() || "2026 - 2027",
            }
          : null;

        const result = await exportFullBundleZip({
          examData: examExportData,
          studyGuideData: guideExportData,
          meta: {
            subject: examExportData?.subject || guideExportData?.subject || subject,
            grade: examExportData?.grade || guideExportData?.grade || grade,
            period: examExportData?.period || guideExportData?.period || period,
            schoolYear: examExportData?.schoolYear || guideExportData?.schoolYear || schoolYear,
          },
        });

        setSaveToast(
          `✓ Đã tải file nén "${result.zipFilename}" gồm ${result.includedFiles.length} tệp Word!`
        );
        setTimeout(() => setSaveToast(null), 5000);
      } catch (err: any) {
        setError(err?.message || "Lỗi khi nén và tải bộ hồ sơ (.zip).");
      } finally {
        setIsExportingZip(false);
      }
    });
  };

  const handleSaveExamRecord = async () => {
    if (!testData || !testData.matrix) {
      setError("Vui lòng tạo đề kiểm tra trước khi thực hiện lưu.");
      return;
    }
    try {
      const payload = {
        title: testData.title || `ĐỀ KIỂM TRA MÔN ${subject.toUpperCase()} ${grade} - ${period.toUpperCase()}`,
        subject,
        grade,
        period,
        schoolName: schoolName.trim() || testData.schoolName || "TRƯỜNG THCS TÂN LOAN",
        departmentName: departmentName.trim() || testData.departmentName || "XÃ HÀM YÊN",
        examFormat,
        schoolYear: schoolYear.trim() || testData.schoolYear || "2026 - 2027",
        time: examTime.trim() || testData.time || "45 phút",
        userCode: currentUser?.id,
        userDisplayName: currentUser?.customerName,
        matrix: testData.matrix,
        specification: testData.specification,
        examVariants: testData.examVariants || [],
        code: activeVariantCode,
        endContent: testData.endContent
      };

      const res = await fetch("/api/exams/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setSaveToast(`✓ Đã lưu hồ sơ đề thi "${payload.title}" vào Kho Đã Lưu thành công!`);
        setTimeout(() => setSaveToast(null), 4000);
      } else {
        setError(data.error || "Không thể lưu đề thi.");
      }
    } catch (err: any) {
      setError("Lỗi khi lưu đề thi: " + (err?.message || ""));
    }
  };

  const handleSaveStudyGuideRecord = async (guideData: any) => {
    if (!guideData) return;
    try {
      const payload = {
        title: guideData.title || `ĐỀ CƯƠNG ÔN TẬP KIỂM TRA ${period.toUpperCase()}`,
        subject: guideData.subject || subject,
        grade: String(guideData.grade || grade),
        period: guideData.period || period,
        schoolName: guideData.schoolName || schoolName,
        departmentName: guideData.departmentName || departmentName,
        schoolYear: guideData.schoolYear || schoolYear,
        userCode: currentUser?.id,
        userDisplayName: currentUser?.customerName,
        topics: guideData.topics || [],
        mcq: guideData.mcq || [],
        tf: guideData.tf || [],
        shortAnswer: guideData.shortAnswer || [],
        applied: guideData.applied || []
      };

      const res = await fetch("/api/study-guides/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setSaveToast(`✓ Đã lưu đề cương ôn tập vào Kho Đã Lưu thành công!`);
        setTimeout(() => setSaveToast(null), 4000);
      } else {
        setError(data.error || "Không thể lưu đề cương.");
      }
    } catch (err: any) {
      setError("Lỗi khi lưu đề cương: " + (err?.message || ""));
    }
  };

  const handleLoadExam = (exam: any) => {
    if (!exam) return;
    if (exam.subject) setSubject(exam.subject);
    if (exam.grade) setGrade(String(exam.grade));
    if (exam.period) setPeriod(exam.period);
    if (exam.schoolName) setSchoolName(exam.schoolName);
    if (exam.departmentName) setDepartmentName(exam.departmentName);
    if (exam.schoolYear) setSchoolYear(exam.schoolYear);
    if (exam.time) setExamTime(exam.time);
    if (exam.examFormat) setExamFormat(exam.examFormat);

    const variants = exam.examVariants || [];
    if (variants.length > 0) {
      const codes = variants.map((v: any) => v.code);
      setVariantCodes(codes);
      setRawCodesInput(codes.join(", "));
      setExamCount(codes.length);
      setActiveVariantCode(exam.code || codes[0]);
    }

    setTestData(exam);
    setIsConfigSaved(true);
    setMainTab("generate");
    setSaveToast(`✓ Đã tải hồ sơ đề thi "${exam.title}" từ Kho Đã Lưu!`);
    setTimeout(() => setSaveToast(null), 4000);
  };

  const handleLoadStudyGuide = (guide: any) => {
    if (!guide) return;
    if (guide.subject) setSubject(guide.subject);
    if (guide.grade) setGrade(String(guide.grade));
    if (guide.period) setPeriod(guide.period);
    if (guide.schoolName) setSchoolName(guide.schoolName);
    if (guide.departmentName) setDepartmentName(guide.departmentName);
    if (guide.schoolYear) setSchoolYear(guide.schoolYear);

    setLoadedGuideData(guide);
    setMainTab("study-guide");
    setSaveToast(`✓ Đã tải đề cương ôn tập "${guide.title}" từ Kho Đã Lưu!`);
    setTimeout(() => setSaveToast(null), 4000);
  };

  // Helper to get active variant data
  const getActiveVariant = () => {
    if (!testData) return null;
    const variants = testData.examVariants || [];
    const found = variants.find((v: any) => v.code === activeVariantCode);
    if (found) return found;
    if (variants.length > 0) return variants[0];
    return {
      code: activeVariantCode || "001",
      title: testData.title,
      mcq: testData.mcq || [],
      tf: testData.tf || [],
      shortAnswer: testData.shortAnswer || [],
      applied: testData.applied || []
    };
  };

  const currentVariant = getActiveVariant();
  const isCurrentVariantGenerated = testData?.examVariants?.some((v: any) => v.code === activeVariantCode);

  return (
    <div className="h-screen min-h-screen bg-[#f1f5f9] font-sans flex flex-col overflow-hidden text-slate-800">
      {/* Header Navigation - Sticky/Fixed at top in a single unified compact row */}
      <header className="bg-[#0f172a] text-white shadow-md shrink-0 border-b border-slate-700 sticky top-0 z-50">
        <div className="px-3 sm:px-5 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
          {/* 1. Left: Brand & Info */}
          <div className="flex items-center gap-2.5 shrink-0">
            <AppLogo size={28} />
            <div>
              <h1 className="text-xs sm:text-sm font-bold leading-tight uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
                Chuyên Gia Khảo Thí AI
                <span className="text-[9.5px] bg-blue-500/30 text-blue-300 font-semibold px-1.5 py-0.2 rounded border border-blue-400/30">
                  GDPT 2018
                </span>
              </h1>
              <div className="hidden sm:flex flex-wrap items-center gap-x-2 text-[10.5px] text-slate-300">
                <span><span className="text-slate-400">Tác giả:</span> <strong className="text-slate-200 font-semibold">Hoàng Văn Đình Khoa</strong></span>
                <span className="text-slate-500">•</span>
                <a href="tel:0989982818" className="text-emerald-400 hover:underline hover:text-emerald-300 transition-colors inline-flex items-center gap-1 font-medium">
                  <span>ĐT:</span> <strong>0989.982.818</strong>
                </a>
                <span className="text-slate-500">•</span>
                <a href="https://zalo.me/0978468986" target="_blank" rel="noreferrer" className="text-sky-400 hover:underline hover:text-sky-300 transition-colors inline-flex items-center gap-1 font-medium">
                  <span>Zalo:</span> <strong>0978.468.986</strong>
                </a>
              </div>
            </div>
          </div>

          {/* 2. Center: Navigation Tabs (Integrated into header) */}
          <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-700/80 shadow-inner order-3 lg:order-2 mx-auto lg:mx-0">
            <button
              type="button"
              onClick={() => setMainTab("config")}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                mainTab === "config"
                  ? "bg-blue-600 text-white shadow-md"
                  : "text-slate-300 hover:bg-slate-700/60 hover:text-white"
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Cấu hình</span>
              {isConfigSaved ? (
                <span className="w-2 h-2 rounded-full bg-emerald-400" title="Đã lưu cấu hình"></span>
              ) : (
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" title="Chưa lưu cấu hình"></span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMainTab("generate")}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                mainTab === "generate"
                  ? "bg-blue-600 text-white shadow-md"
                  : "text-slate-300 hover:bg-slate-700/60 hover:text-white"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Tạo đề & Hồ sơ</span>
              {!isConfigSaved ? (
                <span className="text-[9px] bg-slate-900/80 text-amber-300 px-1 py-0.2 rounded border border-amber-500/30 flex items-center gap-0.5">
                  <Lock className="w-2.5 h-2.5" />
                  Khóa
                </span>
              ) : testData ? (
                <span className="w-2 h-2 rounded-full bg-emerald-400" title="Đã tạo hồ sơ"></span>
              ) : (
                <span className="w-2 h-2 rounded-full bg-blue-400" title="Sẵn sàng tạo đề"></span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMainTab("study-guide")}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                mainTab === "study-guide"
                  ? "bg-emerald-600 text-white shadow-md"
                  : "text-slate-300 hover:bg-slate-700/60 hover:text-white"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              <span>Đề cương ôn tập</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStorageModalDefaultTab("exams");
                setIsStorageModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer text-amber-300 bg-slate-800/90 hover:bg-slate-700 border border-amber-500/40"
              title="Mở Kho Đề Thi & Đề Cương Đã Lưu"
            >
              <FolderArchive className="w-3.5 h-3.5 text-amber-400" />
              <span>Kho Đã Lưu</span>
            </button>
          </div>

          {/* 3. Right: Export Actions, API Key Button & User Profile Dropdown */}
          <div className="flex items-center gap-2 shrink-0 order-2 lg:order-3 ml-auto lg:ml-0">
            {/* Export buttons when inside generate tab */}
            {mainTab === "generate" && testData && !isLoading && (
              <div className="flex items-center gap-1.5">
                {variantCodes.length > 1 && (
                  <button
                    onClick={() => handleDownloadSingleVariant(activeVariantCode)}
                    className="bg-slate-800 hover:bg-slate-700 active:scale-[0.98] px-2.5 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1 text-blue-200 border border-slate-600 shadow-xs cursor-pointer"
                    title={`Xuất riêng file Word cho Mã đề ${activeVariantCode}`}
                  >
                    <Download className="w-3 h-3" />
                    <span>Mã {activeVariantCode}</span>
                  </button>
                )}

                {loadedGuideData ? (
                  <button
                    onClick={handleDownloadStudyGuideDocx}
                    disabled={isGeneratingStudyGuide}
                    className="bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] px-3 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 text-white shadow hover:shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Tải file Word Đề cương ôn tập đã tạo về máy"
                  >
                    {isGeneratingStudyGuide ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {isGeneratingStudyGuide ? "Đang soạn lại..." : "Tải Đề cương"}
                    </span>
                  </button>
                ) : (
                  <button
                    onClick={handleGenerateStudyGuide}
                    disabled={isGeneratingStudyGuide}
                    className="bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] px-3 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 text-white shadow hover:shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Tạo và xem trước Đề cương ôn tập bám sát cấu trúc đề"
                  >
                    {isGeneratingStudyGuide ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{isGeneratingStudyGuide ? "Đang tạo..." : "Tạo Đề cương"}</span>
                  </button>
                )}

                <button
                  onClick={handleDownloadAll}
                  className="bg-blue-600 hover:bg-blue-500 active:scale-[0.98] px-3 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 text-white shadow hover:shadow-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {testData.examVariants && testData.examVariants.length > 1
                      ? `Xuất Word (${testData.examVariants.length} Mã)`
                      : "Xuất Word"}
                  </span>
                </button>

                <button
                  onClick={() => handleDownloadBundleZip()}
                  disabled={isExportingZip}
                  className={`${
                    loadedGuideData
                      ? "bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                      : "bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
                  } active:scale-[0.98] px-3 py-1 rounded-md text-xs transition-all flex items-center gap-1.5 shadow hover:shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
                  title={`Tải toàn bộ file nén: ${buildShortBundleZipName({ subject, grade, period, schoolYear })}${
                    loadedGuideData ? " (Bao gồm Đề thi + Đề cương ôn tập)" : " (Bao gồm trọn bộ các mã đề thi)"
                  }`}
                >
                  {isExportingZip ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FolderArchive className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isExportingZip
                      ? "Đang nén..."
                      : loadedGuideData
                        ? "Tải ZIP (Đề + ĐC)"
                        : "Tải bộ ZIP"}
                  </span>
                </button>
              </div>
            )}

            {/* API Key Modal Trigger */}
            <button
              type="button"
              onClick={() => setIsApiKeyModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer bg-slate-800/90 hover:bg-slate-700 text-amber-300 border border-amber-500/40 shadow-xs"
              title="Quản lý danh sách Gemini API Key"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">API Key</span>
              {userApiKeys.length > 0 ? (
                <span className="bg-amber-500/30 text-amber-200 text-[10px] px-1.5 py-0.2 rounded-full border border-amber-400/40 font-extrabold">
                  {userApiKeys.length} Key
                </span>
              ) : (
                <span className="bg-slate-700 text-slate-300 text-[10px] px-1.5 py-0.2 rounded-full">
                  Thêm +
                </span>
              )}
            </button>

            {/* User Avatar & Dropdown Menu */}
            <UserAvatarDropdown
              currentUser={currentUser}
              isAdmin={isAdmin}
              userApiKeysCount={userApiKeys.length}
              liveSeconds={liveSeconds}
              onOpenProfile={() => setIsProfileModalOpen(true)}
              onOpenApiKey={() => setIsApiKeyModalOpen(true)}
              onOpenAdminTab={isAdmin ? () => setMainTab("accounts") : undefined}
              onLogout={handleLogout}
              onLogin={(mode) => openLoginModal(mode)}
            />
          </div>
        </div>
      </header>

      {/* Save Toast Notification */}
      {saveToast && (
        <div className="bg-emerald-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-between shadow-md animate-in slide-in-from-top duration-300 z-30">
          <div className="flex items-center gap-2 max-w-5xl mx-auto w-full">
            <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
            <span>{saveToast}</span>
          </div>
          <button onClick={() => setSaveToast(null)} className="p-1 hover:bg-emerald-700 rounded cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mandatory API Key Warning Bar for logged-in non-Admin teachers without a key */}
      {currentUser && !hasValidApiKey && (
        <div className="bg-amber-500 text-slate-950 px-4 py-1.5 text-xs font-bold flex items-center justify-between shadow-sm z-30 border-b border-amber-600/30">
          <div className="flex items-center justify-between gap-3 max-w-6xl mx-auto w-full flex-wrap">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-slate-950 shrink-0" />
              <span>
                ⚠️ Tài khoản của Quý Thầy/Cô (<strong>{currentUser.customerName || currentUser.username || "Thầy/Cô"}</strong>) hiện chưa có Gemini API Key cá nhân. Vui lòng tự nhập API Key để sử dụng hệ thống!
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsApiKeyModalOpen(true)}
              className="bg-slate-900 hover:bg-slate-800 text-amber-300 px-3 py-1 rounded-lg text-[11px] font-extrabold shadow-xs transition-all cursor-pointer shrink-0 flex items-center gap-1"
            >
              <KeyRound className="w-3 h-3" />
              <span>Nhập API Key ngay</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Container: Home, Config, or Exam Workspace */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {mainTab === "config" ? (
          <div className="flex-1 overflow-y-auto bg-slate-100">
            <ConfigTab
              subject={subject}
              setSubject={setSubject}
              departmentName={departmentName}
              setDepartmentName={(val) => {
                setDepartmentName(val);
                localStorage.setItem("khaothi_department_name", val);
              }}
              schoolName={schoolName}
              setSchoolName={setSchoolName}
              examTime={examTime}
              setExamTime={setExamTime}
              schoolYear={schoolYear}
              setSchoolYear={setSchoolYear}
              grade={grade}
              setGrade={setGrade}
              period={period}
              setPeriod={setPeriod}
              examFormat={examFormat}
              setExamFormat={setExamFormat}
              scopeConfig={scopeConfig}
              setScopeConfig={setScopeConfig}
              setShowScopeModal={setShowScopeModal}
              examCount={examCount}
              handleExamCountChange={handleExamCountChange}
              variantCodes={variantCodes}
              isCustomCodesMode={isCustomCodesMode}
              setIsCustomCodesMode={setIsCustomCodesMode}
              rawCodesInput={rawCodesInput}
              handleApplyRawCodesInput={handleApplyRawCodesInput}
              handleUpdateSingleCode={handleUpdateSingleCode}
              handleRemoveVariantCode={handleRemoveVariantCode}
              handleAddVariantCode={handleAddVariantCode}
              referenceFiles={referenceFiles}
              handleFileUpload={handleFileUpload}
              handleRemoveFile={handleRemoveFile}
              fileInputRef={fileInputRef}
              setShowTextbookModal={setShowTextbookModal}
              isConfigSaved={isConfigSaved}
              setIsConfigSaved={setIsConfigSaved}
              onSaveConfig={handleSaveConfig}
              currentUser={currentUser}
              onOpenProfileModal={() => {
                if (!currentUser) setIsLoginModalOpen(true);
                else setIsProfileModalOpen(true);
              }}
              examDateLocation={examDateLocation}
              setExamDateLocation={setExamDateLocation}
              bghName={bghName}
              setBghName={setBghName}
              teacherHeadName={teacherHeadName}
              setTeacherHeadName={setTeacherHeadName}
              creatorName={creatorName}
              setCreatorName={setCreatorName}
              bghSignature={bghSignature}
              setBghSignature={setBghSignature}
              teacherHeadSignature={teacherHeadSignature}
              setTeacherHeadSignature={setTeacherHeadSignature}
              creatorSignature={creatorSignature}
              setCreatorSignature={setCreatorSignature}
              onAiScanPpct={handleAiScanPpct}
              isScanningPpct={isScanningPpct}
              scanPpctNotice={scanPpctNotice}
            />
          </div>
        ) : mainTab === "study-guide" ? (
          <div className="flex-1 overflow-hidden flex flex-col bg-slate-100">
            <StudyGuideTab
              subject={subject}
              setSubject={setSubject}
              grade={grade}
              setGrade={setGrade}
              period={period}
              setPeriod={setPeriod}
              schoolName={schoolName}
              setSchoolName={setSchoolName}
              departmentName={departmentName}
              setDepartmentName={setDepartmentName}
              schoolYear={schoolYear}
              setSchoolYear={setSchoolYear}
              userApiKeys={userApiKeys}
              currentUser={currentUser}
              bghName={bghName}
              teacherHeadName={teacherHeadName}
              creatorName={creatorName}
              onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
              onSaveStudyGuide={handleSaveStudyGuideRecord}
              onOpenStorageModal={() => {
                setStorageModalDefaultTab("guides");
                setIsStorageModalOpen(true);
              }}
              loadedGuideData={loadedGuideData}
              onStudyGuideChange={(data) => setLoadedGuideData(data)}
              hasExamData={Boolean(testData)}
              isExportingZip={isExportingZip}
              onDownloadBundleZip={(guideData) => handleDownloadBundleZip(guideData)}
            />
          </div>
        ) : mainTab === "accounts" ? (
          <div className="flex-1 overflow-y-auto bg-slate-100">
            <AccountManagementTab currentUser={currentUser} liveSeconds={liveSeconds} />
          </div>
        ) : (
          <ExamWorkspace
            subject={subject}
            departmentName={departmentName}
            schoolName={schoolName}
            examTime={examTime}
            schoolYear={schoolYear}
            grade={grade}
            period={period}
            examFormat={examFormat}
            scopeConfig={scopeConfig}
            examDateLocation={examDateLocation}
            setExamDateLocation={setExamDateLocation}
            bghName={bghName}
            teacherHeadName={teacherHeadName}
            creatorName={creatorName}
            bghSignature={bghSignature}
            teacherHeadSignature={teacherHeadSignature}
            creatorSignature={creatorSignature}
            examCount={examCount}
            handleExamCountChange={handleExamCountChange}
            variantCodes={variantCodes}
            isCustomCodesMode={isCustomCodesMode}
            setIsCustomCodesMode={setIsCustomCodesMode}
            rawCodesInput={rawCodesInput}
            handleApplyRawCodesInput={handleApplyRawCodesInput}
            handleUpdateSingleCode={handleUpdateSingleCode}
            handleRemoveVariantCode={handleRemoveVariantCode}
            handleAddVariantCode={handleAddVariantCode}
            activeVariantCode={activeVariantCode}
            setActiveVariantCode={setActiveVariantCode}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            generationStep={generationStep}
            testData={testData}
            isLoading={isLoading}
            loadingMessage={loadingMessage}
            isSequentialGenerating={isSequentialGenerating}
            generatingVariantCode={generatingVariantCode}
            sequentialProgress={sequentialProgress}
            error={error}
            setError={setError}
            isConfigSaved={isConfigSaved}
            onSwitchToConfigTab={() => setMainTab("config")}
            onGenerate={handleGenerate}
            onSequentialGenerateAll={handleSequentialGenerateAll}
            onGenerateSingleVariant={handleGenerateSingleVariant}
            onUpdateMcqAnswer={handleUpdateMcqAnswer}
            onToggleTfStatement={handleToggleTfStatement}
            onOpenQuestionEditor={handleOpenQuestionEditor}
            onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
            onCancelGeneration={cancelGeneration}
            currentUser={currentUser}
            onOpenLoginModal={() => setIsLoginModalOpen(true)}
            onSwitchToStudyGuideTab={() => setMainTab("study-guide")}
            onGenerateStudyGuide={handleGenerateStudyGuide}
            isGeneratingStudyGuide={isGeneratingStudyGuide}
            studyGuideData={loadedGuideData}
            onDownloadStudyGuide={handleDownloadStudyGuideDocx}
            onDownloadBundleZip={() => handleDownloadBundleZip()}
            isExportingZip={isExportingZip}
            onSaveStudyGuide={handleSaveStudyGuideRecord}
            onSaveExamRecord={handleSaveExamRecord}
            onOpenStorageModal={() => {
              setStorageModalDefaultTab("exams");
              setIsStorageModalOpen(true);
            }}
            />
        )}
      </div>

      {/* Saved Exam and Study Guide Storage Modal */}
      <SavedStorageModal
        isOpen={isStorageModalOpen}
        onClose={() => setIsStorageModalOpen(false)}
        currentUser={currentUser}
        onLoadExam={handleLoadExam}
        onLoadStudyGuide={handleLoadStudyGuide}
        defaultTab={storageModalDefaultTab}
      />

      {/* Question Edit & AI Regeneration Modal */}
      {editingQuestion?.isOpen && (
        <QuestionEditModal
          isOpen={editingQuestion.isOpen}
          onClose={() => setEditingQuestion(null)}
          variantCode={editingQuestion.variantCode}
          questionId={editingQuestion.questionId}
          questionType={editingQuestion.questionType}
          questionData={editingQuestion.questionData}
          grade={grade}
          period={period}
          examFormat={examFormat}
          referenceFiles={referenceFiles}
          matrix={testData?.matrix}
          specification={testData?.specification}
          onSaveQuestion={handleSaveQuestion}
        />
      )}

      {/* Official SGK Knowledge Base Modal */}
      {showTextbookModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-xl shadow-2xl border border-gray-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-700 flex items-center justify-center">
                  <BookOpen className="w-5 h-5 text-blue-200" />
                </div>
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    Kho Lưu Trữ SGK Tin Học Cố Định (Chính Thống)
                    <span className="text-[10px] bg-emerald-500/30 text-emerald-300 font-semibold px-2 py-0.5 rounded border border-emerald-400/40">
                      GDPT 2018
                    </span>
                  </h3>
                  <p className="text-xs text-blue-200">
                    Lưu trữ vĩnh viễn các bộ SGK Toán học, Tin học (từ lớp 6 đến lớp 9) (Kết nối tri thức) - Chống sai lệch và kiến thức trôi nổi trên mạng
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowTextbookModal(false)}
                className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Grade Selector */}
            {(subject === "Tin học" || subject?.toLowerCase().trim().includes("toán")) && (
              <div className="flex border-b border-gray-200 bg-gray-50 px-6 shrink-0 gap-2 py-2">
                {[
                  { g: "6", data: subject?.toLowerCase().trim().includes("toán") ? ALL_MATH_TEXTBOOKS["6"] : TEXTBOOK_GRADE_6 },
                  { g: "7", data: subject?.toLowerCase().trim().includes("toán") ? ALL_MATH_TEXTBOOKS["7"] : TEXTBOOK_GRADE_7 },
                  { g: "8", data: subject?.toLowerCase().trim().includes("toán") ? ALL_MATH_TEXTBOOKS["8"] : TEXTBOOK_GRADE_8 },
                  { g: "9", data: subject?.toLowerCase().trim().includes("toán") ? ALL_MATH_TEXTBOOKS["9"] : TEXTBOOK_GRADE_9 },
                ].map(({ g, data }) => (
                  <button
                    key={g}
                    onClick={() => setSelectedSgkGrade(g)}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      selectedSgkGrade === g
                        ? "bg-blue-700 text-white shadow-sm"
                        : "bg-white text-gray-700 hover:bg-gray-100 border border-gray-200"
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    SGK {subject} {g} ({data.topics.length} {subject?.toLowerCase().trim().includes("toán") ? "Chương" : "Chủ đề"})
                  </button>
                ))}
              </div>
            )}

            {/* Content List */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {subject !== "Tin học" && subject !== "Toán học" ? (
                <div className="py-12 px-6 text-center space-y-4 max-w-lg mx-auto">
                  <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto shadow-inner">
                    <AlertCircle className="w-8 h-8 text-amber-600" />
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="text-base font-bold text-slate-800">
                      Chưa có dữ liệu Sách giáo khoa cho môn {subject}
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Hiện tại hệ thống đã tích hợp sẵn cơ sở dữ liệu số hóa 100% chuẩn SGK cho môn <strong>Tin học và Toán học (lớp 6, 7, 8, 9 - Bộ sách Kết nối tri thức)</strong>. 
                      Dữ liệu SGK số hóa cho môn <strong>{subject}</strong> đang được tiếp tục cập nhật.
                    </p>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 text-left space-y-2">
                    <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                      💡 Hướng dẫn tạo đề thi môn {subject}:
                    </p>
                    <ul className="list-disc pl-4 space-y-1.5 text-[11.5px] text-slate-600">
                      <li>Tại màn hình <strong>Cấu hình</strong>: Thầy/cô vui lòng tải lên tệp Kế hoạch giáo dục / PPCT môn {subject} (.docx, .pdf) ở <strong>Mục số 3</strong>.</li>
                      <li>Hoặc sử dụng tính năng <strong>Tùy chỉnh bài & số tiết</strong> -&gt; <strong>Nhập nhanh văn bản</strong> để nhập các bài học cần kiểm tra.</li>
                    </ul>
                  </div>
                </div>
              ) : (
                (() => {
                  const currentBook = subject?.toLowerCase().trim().includes("toán")
                    ? (ALL_MATH_TEXTBOOKS[selectedSgkGrade] || ALL_MATH_TEXTBOOKS["6"])
                    : (selectedSgkGrade === "6" 
                      ? TEXTBOOK_GRADE_6 
                      : selectedSgkGrade === "7" 
                      ? TEXTBOOK_GRADE_7 
                      : selectedSgkGrade === "8" 
                      ? TEXTBOOK_GRADE_8 
                      : TEXTBOOK_GRADE_9);

                return (
                  <div className="space-y-4">
                    <div className="bg-blue-50/70 border border-blue-200 p-3.5 rounded-lg text-xs text-blue-900 flex justify-between items-center">
                      <div>
                        <p className="font-bold text-sm text-blue-950">{currentBook.title}</p>
                        <p className="text-blue-700">{currentBook.description} • Bộ sách: <b>{currentBook.bookSeries}</b></p>
                      </div>
                      <span className="bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 border border-emerald-300 shrink-0">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        Đã nạp vào Prompt AI
                      </span>
                    </div>

                    <div className="space-y-3">
                      {currentBook.topics.map((topic, tIdx) => (
                        <div key={topic.id} className="border border-gray-200 rounded-lg p-3 bg-white shadow-2xs">
                          <h4 className="text-xs font-bold text-blue-900 border-b border-gray-100 pb-1.5 mb-2">
                            {topic.name}
                          </h4>
                          <div className="space-y-2 pl-2">
                            {topic.lessons.map((lesson) => (
                              <div key={lesson.id} className="text-xs bg-gray-50/70 p-2 rounded border border-gray-100 space-y-1">
                                <div className="flex justify-between items-center font-semibold text-gray-800">
                                  <span>{lesson.name}</span>
                                </div>
                                <div className="text-[11px] text-gray-600 space-y-0.5">
                                  <p><span className="font-semibold text-blue-800">• Nhận biết:</span> {lesson.learningOutcomes.recognition.join("; ")}</p>
                                  <p><span className="font-semibold text-indigo-800">• Thông hiểu:</span> {lesson.learningOutcomes.understanding.join("; ")}</p>
                                  <p><span className="font-semibold text-emerald-800">• Vận dụng:</span> {lesson.learningOutcomes.application.join("; ")}</p>
                                </div>
                                <div className="flex gap-1 flex-wrap pt-0.5">
                                  {lesson.keyConcepts.map((kc, kIdx) => (
                                    <span key={kIdx} className="bg-white border border-gray-200 text-gray-700 text-[10px] px-1.5 py-0.2 rounded">
                                      #{kc}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
                })()
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 bg-gray-50 border-t border-gray-200 flex justify-end shrink-0">
              <button
                onClick={() => setShowTextbookModal(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200 rounded-lg transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scope Configuration Modal */}
      <ScopeConfigModal
        isOpen={showScopeModal}
        onClose={() => setShowScopeModal(false)}
        subject={subject}
        grade={grade}
        period={period}
        scopeConfig={scopeConfig}
        onSaveScope={(newConfig) => {
          setScopeConfig(newConfig);
          setIsConfigSaved(false);
        }}
        referenceFiles={referenceFiles}
        userApiKeys={extractValidUserKeys(userApiKeys)}
        userCode={currentUser?.id}
      />

      {/* Login Modal for Protected Downloads */}
      <LoginModal
        isOpen={isLoginModalOpen}
        initialMode={loginModalMode}
        onClose={() => setIsLoginModalOpen(false)}
        pendingActionName={pendingDownloadAction?.name || "Tải File Hồ sơ Khảo thí"}
        onLoginSuccess={(accData) => {
          setCurrentUser(accData);
          const initActive = Number(accData?.activeSecondsToday ?? accData?.todayActiveSeconds) || 0;
          setLiveSeconds(initActive);
          localStorage.setItem("khaothi_account_data", JSON.stringify(accData));
          setError("");
          const accKeys = Array.isArray(accData?.apiKeys) ? accData.apiKeys.filter((k: any) => k && k.key && k.key.trim().length > 0) : [];
          setUserApiKeys(accKeys);
          localStorage.setItem("khaothi_user_api_keys", JSON.stringify(accKeys));

          const loggedInIsAdmin =
            accData?.id?.trim().toUpperCase() === "TK-KHOA-2026" ||
            accData?.id?.trim().toUpperCase() === "ADMIN123" ||
            accData?.id?.trim() === "123456" ||
            accData?.username?.trim().toLowerCase() === "admin" ||
            accData?.notes?.toLowerCase()?.includes("admin") ||
            accData?.customerName?.toLowerCase()?.includes("admin");

          if (!loggedInIsAdmin && accKeys.length === 0) {
            setIsApiKeyModalOpen(true);
            setSaveToast(`⚠️ Xin chào ${accData.customerName}! Tài khoản chưa có API Key, vui lòng tự nhập Gemini API Key cá nhân để bắt đầu.`);
            setTimeout(() => setSaveToast(null), 5000);
          } else {
            setIsApiKeyModalOpen(false);
            if (pendingDownloadAction?.fn) {
              pendingDownloadAction.fn();
              setPendingDownloadAction(null);
            }
          }
        }}
      />

      {/* User Profile & Display Name Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        currentUser={currentUser}
        liveSeconds={liveSeconds}
        onUpdateSuccess={(updatedAccount) => {
          setCurrentUser(updatedAccount);
          localStorage.setItem("khaothi_account_data", JSON.stringify(updatedAccount));
          if (updatedAccount.avatar) {
            localStorage.setItem("khaothi_account_avatar", updatedAccount.avatar);
          } else {
            localStorage.removeItem("khaothi_account_avatar");
          }
          setSaveToast(`✓ Đã cập nhật ảnh đại diện và hồ sơ: "${updatedAccount.customerName}"`);
          setTimeout(() => setSaveToast(null), 3500);
        }}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
      />

      {/* User API Key Settings Modal (Auto Sync to Account) */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        accountName={currentUser?.customerName || currentUser?.id}
        accountUsername={currentUser?.username || currentUser?.id}
        requireKey={!isAdmin}
        apiKeys={userApiKeys}
        onOpenProfileModal={() => setIsProfileModalOpen(true)}
        onSave={async (newKeys) => {
          setUserApiKeys(newKeys);
          localStorage.setItem("khaothi_user_api_keys", JSON.stringify(newKeys));
          setError(""); // Disappear error banner immediately upon saving Key

          const savedCode = localStorage.getItem("khaothi_account_code");
          if (savedCode) {
            try {
              await clientAdminUpdateKeys("", savedCode, newKeys);
              const updatedUser = { ...currentUser, apiKeys: newKeys };
              setCurrentUser(updatedUser);
              localStorage.setItem("khaothi_account_data", JSON.stringify(updatedUser));
            } catch (err) {
              console.warn("Không thể lưu Key:", err);
            }
          }
          setSaveToast(`Đã lưu ${newKeys.length} API Key thành công!`);
          setTimeout(() => setSaveToast(null), 3500);
        }}
      />
    </div>
  );
}
