import * as XLSX from "xlsx";
import { CustomLessonConfig } from "../components/ScopeConfigModal";

/**
 * Smart extraction of structured textual content from an Excel (.xlsx / .xls) workbook.
 * Produces clean tabular text representation for Gemini AI prompts.
 */
export function extractSmartTextFromExcel(
  data: ArrayBuffer | Uint8Array | Buffer | string,
  fileName?: string
): string {
  try {
    const isBase64 = typeof data === "string";
    const workbook = isBase64
      ? XLSX.read(data, { type: "base64" })
      : XLSX.read(data, { type: "array" });

    if (!workbook || !workbook.SheetNames || workbook.SheetNames.length === 0) {
      return "";
    }

    let output = `\n=== TÀI LIỆU PHÂN PHỐI CHƯƠNG TRÌNH / KẾ HOẠCH DẠY HỌC EXCEL: ${fileName || "PPCT.xlsx"} ===\n`;

    workbook.SheetNames.forEach((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) return;

      const rawRows = XLSX.utils.sheet_to_json<any[]>(sheet, {
        header: 1,
        defval: "",
        blankrows: false,
      });

      if (!rawRows || rawRows.length === 0) return;

      output += `\n--- [SHEET: ${sheetName}] ---\n`;

      rawRows.forEach((row) => {
        if (!Array.isArray(row)) return;
        const cleanCells = row
          .map((cell) => String(cell != null ? cell : "").trim())
          .filter((cell) => cell.length > 0);

        if (cleanCells.length === 0) return;
        output += cleanCells.join(" | ") + "\n";
      });

      output += `--- [HẾT SHEET: ${sheetName}] ---\n`;
    });

    output += `=== HẾT TÀI LIỆU EXCEL ===\n`;
    return output;
  } catch (err) {
    console.error("Error in extractSmartTextFromExcel:", err);
    return "";
  }
}

export interface ParsedPpctResult {
  firstHalfLessons: CustomLessonConfig[];
  secondHalfLessons: CustomLessonConfig[];
  sheetNames: string[];
  totalLessons: number;
  totalPeriods: number;
  detectedSubject?: string;
  detectedGrade?: string;
  detectedMidtermBoundary?: boolean;
  splitLessonNames?: string[];
}

/**
 * Normalize a lesson title for grouping repeated rows of the SAME lesson within the SAME half
 * (e.g. "Bài 12. Hình bình hành (tiết 1)" and "Bài 12. Hình bình hành (tiết 2)" -> "Bài 12. Hình bình hành").
 */
export function normalizeLessonBaseName(rawName: string): string {
  return String(rawName || "")
    .replace(/\s*[\(\[]\s*(?:tiết|t\.?|tt|phần)\s*[0-9,\s\-–&+]+[\)\]]/gi, "")
    .replace(/\s*[-–:]\s*(?:tiết|t\.?|phần)\s*[0-9,\s\-–&+]+$/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractLessonKey(rawName: string): string {
  const clean = normalizeLessonBaseName(rawName).toLowerCase();
  const numMatch = clean.match(/\bbài\s*(\d+[a-z]?)\b/i);
  if (numMatch) {
    return `bai_${numMatch[1].toLowerCase()}`;
  }
  return clean.replace(/[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]+/gi, "_");
}

function isMidtermMarkerRow(lowerRow: string): boolean {
  return (
    /(?:kiểm\s*tra|kt|đánh\s*giá|thi)\s*(?:định\s*k[ìỳ]\s*)?giữa\s*(?:học\s*)?k[ìỳ]/.test(lowerRow) ||
    /(?:kiểm\s*tra|kt|đánh\s*giá)\s*gk/.test(lowerRow) ||
    lowerRow.includes("nửa sau học kỳ") ||
    lowerRow.includes("nửa sau học kì") ||
    lowerRow.includes("nửa cuối học kỳ") ||
    lowerRow.includes("sau giữa kỳ") ||
    lowerRow.includes("sau giữa kì")
  );
}

function isNonLessonRow(lowerName: string): boolean {
  return (
    lowerName.includes("cộng") ||
    lowerName.includes("tổng số") ||
    lowerName.includes("người duyệt") ||
    lowerName.includes("tổ trưởng") ||
    lowerName.includes("hiệu trưởng") ||
    lowerName.includes("giáo viên lập") ||
    lowerName.startsWith("ngày ") ||
    lowerName.startsWith("tháng ") ||
    /(?:kiểm\s*tra|kt|đánh\s*giá|thi)\s*(?:định\s*k[ìỳ]\s*)?(?:giữa|cuối)\s*(?:học\s*)?k[ìỳ]/.test(lowerName) ||
    /(?:kiểm\s*tra|kt)\s*(?:gk|ck)\b/.test(lowerName) ||
    /^ôn\s*tập\s*(?:giữa|cuối)\s*(?:học\s*)?k[ìỳ]/.test(lowerName) ||
    /^trả\s*bài\s*kiểm\s*tra/.test(lowerName) ||
    /^chữa\s*bài\s*kiểm\s*tra/.test(lowerName)
  );
}

/**
 * Smart parser for school PPCT (Phân phối chương trình) Excel files (.xlsx, .xls).
 * Automatically detects column headers, chapters/topics, semester (HK I vs HK II),
 * midterm exam boundaries ("Kiểm tra giữa học kỳ"), and supports lessons split across
 * first half and second half (e.g., Bài 12: 1 tiết nửa đầu + 2 tiết nửa sau).
 */
export function parsePpctLessonsFromExcel(
  data: ArrayBuffer | Uint8Array | Buffer | string,
  defaultSubject = "Tin học",
  defaultGrade = "8",
  targetPeriod = "Cuối học kỳ I"
): ParsedPpctResult {
  const isBase64 = typeof data === "string";
  const workbook = isBase64
    ? XLSX.read(data, { type: "base64" })
    : XLSX.read(data, { type: "array" });

  const targetPeriodLower = String(targetPeriod || "").toLowerCase();
  const wantHk2 =
    targetPeriodLower.includes("ii") ||
    targetPeriodLower.includes("kỳ 2") ||
    targetPeriodLower.includes("kì 2") ||
    targetPeriodLower.includes("hk2") ||
    targetPeriodLower.includes("hk 2");
  const isCuoiKy = targetPeriodLower.includes("cuối");

  const firstHalfLessons: CustomLessonConfig[] = [];
  const secondHalfLessons: CustomLessonConfig[] = [];
  const firstHalfIndexMap = new Map<string, number>();
  const secondHalfIndexMap = new Map<string, number>();

  let detectedSubject = defaultSubject;
  let detectedGrade = defaultGrade;
  let detectedMidtermBoundary = false;

  const sheetNames = workbook.SheetNames || [];
  let lessonCounter = 1;
  const nowTs = Date.now();

  // Check if workbook explicitly labels both HK I and HK II so we can filter to the active semester
  let hasBothSemesters = false;
  let sawHk1Marker = false;
  let sawHk2Marker = false;
  sheetNames.forEach((sheetName) => {
    const sLower = sheetName.toLowerCase();
    if (/hk\s*1|học\s*k[ìỳ]\s*(?:i\b|1\b)/.test(sLower)) sawHk1Marker = true;
    if (/hk\s*2|học\s*k[ìỳ]\s*(?:ii\b|2\b)/.test(sLower)) sawHk2Marker = true;
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;
    const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: "", blankrows: false });
    rows.forEach((row) => {
      if (!Array.isArray(row)) return;
      const txt = row.map((c) => String(c).toLowerCase().trim()).join(" ");
      if (/(?:^|\s)học\s*k[ìỳ]\s*(?:i\b|1\b)(?!\s*i)/.test(txt) && !txt.includes("giữa") && !txt.includes("cuối")) {
        sawHk1Marker = true;
      }
      if (/(?:^|\s)học\s*k[ìỳ]\s*(?:ii\b|2\b)/.test(txt) && !txt.includes("giữa") && !txt.includes("cuối")) {
        sawHk2Marker = true;
      }
    });
  });
  hasBothSemesters = sawHk1Marker && sawHk2Marker;

  sheetNames.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;

    const rawRows = XLSX.utils.sheet_to_json<any[]>(sheet, {
      header: 1,
      defval: "",
      blankrows: false,
    });

    if (!rawRows || rawRows.length === 0) return;

    const sheetLower = sheetName.toLowerCase();
    let currentSemester: "hk1" | "hk2" = /hk\s*2|học\s*k[ìỳ]\s*(?:ii\b|2\b)/.test(sheetLower) ? "hk2" : "hk1";
    let currentGroup: "firstHalf" | "secondHalf" = "firstHalf";
    let currentTopic = detectedSubject.toLowerCase().includes("toán") ? "Chương I" : "Chủ đề 1";

    // Detect headers and column mapping
    let headerRowIdx = -1;
    let colNameIdx = -1;
    let colPeriodsIdx = -1;
    let colSeqPeriodIdx = -1;
    let colTopicIdx = -1;
    let colWeekIdx = -1;

    for (let r = 0; r < Math.min(20, rawRows.length); r++) {
      const row = rawRows[r];
      if (!Array.isArray(row)) continue;
      const rowText = row.map((c) => String(c).toLowerCase()).join(" ");

      if (rowText.includes("tin học") || rowText.includes("tin hoc")) detectedSubject = "Tin học";
      else if (rowText.includes("toán") || rowText.includes("toan")) detectedSubject = "Toán học";
      else if (rowText.includes("khoa học tự nhiên") || rowText.includes("khtn")) detectedSubject = "Khoa học tự nhiên";
      else if (rowText.includes("công nghệ")) detectedSubject = "Công nghệ";
      else if (rowText.includes("lịch sử") || rowText.includes("địa lí")) detectedSubject = "Lịch sử & Địa lí";
      else if (rowText.includes("ngữ văn")) detectedSubject = "Ngữ văn";
      else if (rowText.includes("tiếng anh")) detectedSubject = "Tiếng Anh";

      const gradeMatch = rowText.match(/lớp\s*([6-9])/i) || rowText.match(/khối\s*([6-9])/i);
      if (gradeMatch && ["6", "7", "8", "9"].includes(gradeMatch[1])) {
        detectedGrade = gradeMatch[1];
      }

      const isHeaderRow =
        (rowText.includes("tên bài") || rowText.includes("bài học") || rowText.includes("nội dung dạy")) ||
        (rowText.includes("tiết") && (rowText.includes("bài") || rowText.includes("chủ đề") || rowText.includes("chương")));

      if (isHeaderRow) {
        headerRowIdx = r;
        row.forEach((cell, cIdx) => {
          const str = String(cell).toLowerCase().trim();
          if (
            str.includes("tên bài") ||
            str.includes("bài học") ||
            str === "nội dung bài dạy" ||
            str === "nội dung" ||
            (str.includes("tên chủ đề") && !str.includes("stt"))
          ) {
            if (colNameIdx === -1) colNameIdx = cIdx;
          } else if (
            str.includes("số tiết") ||
            str.includes("thời lượng") ||
            str.includes("số lượng tiết")
          ) {
            if (colPeriodsIdx === -1) colPeriodsIdx = cIdx;
          } else if (
            str === "tiết" ||
            str === "tiết ppct" ||
            str === "tiết thứ" ||
            str === "stt tiết" ||
            str.startsWith("tiết (")
          ) {
            if (colSeqPeriodIdx === -1) colSeqPeriodIdx = cIdx;
          } else if (
            str.includes("chủ đề") ||
            str.includes("chương") ||
            str.includes("mạch kiến thức") ||
            str.includes("phần")
          ) {
            if (colTopicIdx === -1) colTopicIdx = cIdx;
          } else if (str.includes("tuần")) {
            if (colWeekIdx === -1) colWeekIdx = cIdx;
          }
        });
        break;
      }
    }

    if (colNameIdx === -1) {
      colNameIdx = 1;
    }

    const startRow = headerRowIdx !== -1 ? headerRowIdx + 1 : 0;

    for (let r = startRow; r < rawRows.length; r++) {
      const row = rawRows[r];
      if (!Array.isArray(row)) continue;

      const fullRowText = row
        .map((c) => String(c).trim())
        .filter(Boolean)
        .join(" ");

      if (!fullRowText) continue;

      const lowerRow = fullRowText.toLowerCase();

      // Detect Semester switch (HK I vs HK II)
      const isHk2Header =
        /(?:^|\s)học\s*k[ìỳ]\s*(?:ii\b|2\b)/.test(lowerRow) &&
        !lowerRow.includes("giữa") &&
        !lowerRow.includes("cuối") &&
        fullRowText.length < 60;
      const isHk1Header =
        /(?:^|\s)học\s*k[ìỳ]\s*(?:i\b|1\b)(?!\s*i)/.test(lowerRow) &&
        !lowerRow.includes("giữa") &&
        !lowerRow.includes("cuối") &&
        fullRowText.length < 60;

      if (isHk2Header) {
        currentSemester = "hk2";
        currentGroup = "firstHalf";
        continue;
      } else if (isHk1Header) {
        currentSemester = "hk1";
        currentGroup = "firstHalf";
        continue;
      }

      // Skip rows from the other semester if both semesters are present in this Excel file
      if (hasBothSemesters) {
        const expectedSem = wantHk2 ? "hk2" : "hk1";
        if (currentSemester !== expectedSem) continue;
      }

      // Detect Midterm exam boundary inside the active semester!
      if (isMidtermMarkerRow(lowerRow)) {
        currentGroup = "secondHalf";
        detectedMidtermBoundary = true;
        continue;
      }

      if (lowerRow.includes("nửa đầu học kỳ") || lowerRow.includes("nửa đầu học kì")) {
        currentGroup = "firstHalf";
        continue;
      }

      // Detect Chapter / Topic headers
      if (
        (lowerRow.startsWith("chủ đề") ||
          lowerRow.startsWith("chương") ||
          lowerRow.startsWith("mạch") ||
          lowerRow.startsWith("phần ") ||
          /^chủ đề\s+[a-z0-9]/i.test(fullRowText) ||
          /^chương\s+[ivx0-9]/i.test(fullRowText)) &&
        !lowerRow.includes("bài ")
      ) {
        currentTopic = fullRowText;
        continue;
      }

      // Topic column if present on data row
      if (colTopicIdx !== -1 && row[colTopicIdx]) {
        const tStr = String(row[colTopicIdx]).trim();
        if (tStr.length > 3) currentTopic = tStr;
      }

      // Extract Lesson Name
      let rawLessonName = String(row[colNameIdx] || "").trim();
      if (!rawLessonName || rawLessonName.length < 3) {
        const found = row.find(
          (c, idx) =>
            idx !== colTopicIdx &&
            typeof c === "string" &&
            c.trim().length > 4 &&
            !/^\d+$/.test(c.trim()) &&
            !/^\d+[\s\-\–]\d+$/.test(c.trim())
        );
        if (found) rawLessonName = String(found).trim();
      }

      if (!rawLessonName || rawLessonName.length < 3) continue;

      const lowerName = rawLessonName.toLowerCase();
      if (isNonLessonRow(lowerName)) {
        // Also double check if this row itself was a midterm exam row
        if (isMidtermMarkerRow(lowerName)) {
          currentGroup = "secondHalf";
          detectedMidtermBoundary = true;
        }
        continue;
      }

      // Extract number of periods for this row
      // Prefer explicit "Số tiết" / "Thời lượng" column; if only sequential "Tiết" PPCT exists,
      // interpret ranges (e.g. 25-27 => 3), comma lists (e.g. 25, 26 => 2), or single index (e.g. 29 => 1 tiết).
      let periods = 1;
      if (colPeriodsIdx !== -1 && row[colPeriodsIdx] !== "" && row[colPeriodsIdx] != null) {
        const pStr = String(row[colPeriodsIdx]).trim();
        const rangeMatch = pStr.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (rangeMatch) {
          periods = Math.max(1, parseInt(rangeMatch[2], 10) - parseInt(rangeMatch[1], 10) + 1);
        } else {
          const pMatch = pStr.match(/\d+/);
          if (pMatch) periods = parseInt(pMatch[0], 10) || 1;
        }
      } else if (colSeqPeriodIdx !== -1 && row[colSeqPeriodIdx] !== "" && row[colSeqPeriodIdx] != null) {
        const seqStr = String(row[colSeqPeriodIdx]).trim();
        const rangeMatch = seqStr.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (rangeMatch) {
          periods = Math.max(1, parseInt(rangeMatch[2], 10) - parseInt(rangeMatch[1], 10) + 1);
        } else if (seqStr.includes(",") || seqStr.includes(";")) {
          const nums = seqStr.match(/\d+/g);
          periods = nums && nums.length > 0 ? nums.length : 1;
        } else {
          // Single sequential PPCT index like "29" means 1 period taught on this row
          periods = 1;
        }
      }

      // Also check Week column to auto-infer midterm boundary if no explicit "Kiểm tra giữa kỳ" row exists
      if (!detectedMidtermBoundary && colWeekIdx !== -1 && row[colWeekIdx] !== "" && row[colWeekIdx] != null) {
        const wMatch = String(row[colWeekIdx]).match(/\d+/);
        if (wMatch) {
          const weekNum = parseInt(wMatch[0], 10);
          if (!wantHk2 && weekNum >= 10 && weekNum <= 18) {
            currentGroup = "secondHalf";
          } else if (wantHk2 && weekNum >= 28 && weekNum <= 35) {
            currentGroup = "secondHalf";
          }
        }
      }

      const cleanLessonName = normalizeLessonBaseName(rawLessonName);
      const lessonKey = extractLessonKey(cleanLessonName);
      const lessonNumMatch = cleanLessonName.match(/bài\s*(\d+[a-z]?)/i);
      const lessonNumber = lessonNumMatch ? `Bài ${lessonNumMatch[1]}` : `Bài ${lessonCounter}`;
      const safePeriods = Math.min(20, Math.max(1, periods));

      const targetList = currentGroup === "firstHalf" ? firstHalfLessons : secondHalfLessons;
      const targetIndexMap = currentGroup === "firstHalf" ? firstHalfIndexMap : secondHalfIndexMap;

      // Aggregate repeated rows of the SAME lesson within the SAME half (e.g. tiết 2 + tiết 3 => 2 tiết),
      // while KEEPING separate entries if the lesson spans across firstHalf and secondHalf!
      if (targetIndexMap.has(lessonKey)) {
        const existingIdx = targetIndexMap.get(lessonKey)!;
        targetList[existingIdx] = {
          ...targetList[existingIdx],
          periods: Math.min(20, (targetList[existingIdx].periods || 1) + safePeriods),
        };
      } else {
        const suffix = currentGroup === "firstHalf" ? "first" : "second";
        const lessonConfig: CustomLessonConfig = {
          id: `ppct_excel_${lessonKey}_${suffix}_${nowTs}_${lessonCounter}`,
          lessonNumber,
          name: cleanLessonName,
          topicId: `topic_${lessonCounter}`,
          topicName: currentTopic || (detectedSubject.toLowerCase().includes("toán") ? "Chương chung" : "Chủ đề chung"),
          periods: safePeriods,
          selected: true,
          halfGroup: currentGroup,
        };
        targetIndexMap.set(lessonKey, targetList.length);
        targetList.push(lessonConfig);
        lessonCounter++;
      }
    }
  });

  // Fallback split ONLY if Cuối kỳ was requested, no midterm boundary existed, and all lessons fell into firstHalf
  if (isCuoiKy && secondHalfLessons.length === 0 && firstHalfLessons.length > 6) {
    const halfIndex = Math.ceil(firstHalfLessons.length * 0.45);
    const moved = firstHalfLessons.splice(halfIndex);
    moved.forEach((l, idx) => {
      secondHalfLessons.push({
        ...l,
        id: l.id.replace("_first_", "_second_") + `_s${idx}`,
        halfGroup: "secondHalf",
      });
    });
  }

  // If Giữa kỳ was requested, only keep firstHalfLessons (with exact periods taught before midterm)
  const finalFirst = firstHalfLessons;
  const finalSecond = isCuoiKy ? secondHalfLessons : [];

  // Detect lessons split across both halves (e.g. Bài 12. Hình bình hành: 1t nửa đầu + 2t nửa sau)
  const firstKeys = new Set(finalFirst.map((l) => extractLessonKey(l.name)));
  const splitLessonNames: string[] = [];
  finalSecond.forEach((l) => {
    if (firstKeys.has(extractLessonKey(l.name))) {
      splitLessonNames.push(l.name);
    }
  });

  const totalLessons = finalFirst.length + finalSecond.length;
  const totalPeriods =
    finalFirst.reduce((sum, l) => sum + (l.periods || 1), 0) +
    finalSecond.reduce((sum, l) => sum + (l.periods || 1), 0);

  return {
    firstHalfLessons: finalFirst,
    secondHalfLessons: finalSecond,
    sheetNames,
    totalLessons,
    totalPeriods,
    detectedSubject,
    detectedGrade,
    detectedMidtermBoundary,
    splitLessonNames,
  };
}

export interface FullYearExcelLesson {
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

export interface ParsedFullYearExcelResult {
  lessons: FullYearExcelLesson[];
  detectedSubject: string;
  detectedGrade: string;
  detectedStages: {
    hk1First: number;
    hk1Second: number;
    hk2First: number;
    hk2Second: number;
  };
  splitLessonNames: string[];
}

/**
 * Scans an Excel PPCT workbook across ALL 4 stages of the school year:
 *   hk1First (Nửa đầu HK I), hk1Second (Nửa sau HK I),
 *   hk2First (Nửa đầu HK II), hk2Second (Nửa sau HK II).
 *
 * Properly handles BOTH:
 * - Same-semester splits (e.g., Bài 12: 1t đầu HK I + 2t sau HK I)
 * - Cross-semester splits (e.g., Bài 9: 2t sau HK I + 1t đầu HK II)
 */
export function parseFullYearPpctFromExcel(
  data: ArrayBuffer | Uint8Array | string,
  defaultSubject: string = "Tin học",
  defaultGrade: string = "6"
): ParsedFullYearExcelResult {
  const workbook = XLSX.read(data, {
    type: typeof data === "string" ? "base64" : "array",
  });

  let detectedSubject = defaultSubject;
  let detectedGrade = defaultGrade;

  const lessons: FullYearExcelLesson[] = [];
  const lessonIndexByKey = new Map<string, number>();
  let lessonCounter = 1;
  const nowTs = Date.now();

  const sheetNames = workbook.SheetNames || [];

  sheetNames.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;

    const rawRows = XLSX.utils.sheet_to_json<any[]>(sheet, {
      header: 1,
      defval: "",
      blankrows: false,
    });
    if (!rawRows || rawRows.length === 0) return;

    const sheetLower = sheetName.toLowerCase();
    let currentSemester: "hk1" | "hk2" = /hk\s*2|học\s*k[ìỳ]\s*(?:ii\b|2\b)/.test(sheetLower) ? "hk2" : "hk1";
    let currentHalf: "first" | "second" = "first";
    let sawMidtermInCurrentSem = false;
    let currentTopic = detectedSubject.toLowerCase().includes("toán") ? "Chương I" : "Chủ đề 1";

    let headerRowIdx = -1;
    let colNameIdx = -1;
    let colPeriodsIdx = -1;
    let colSeqPeriodIdx = -1;
    let colTopicIdx = -1;
    let colWeekIdx = -1;

    for (let r = 0; r < Math.min(20, rawRows.length); r++) {
      const row = rawRows[r];
      if (!Array.isArray(row)) continue;
      const rowText = row.map((c) => String(c).toLowerCase()).join(" ");

      if (rowText.includes("tin học") || rowText.includes("tin hoc")) detectedSubject = "Tin học";
      else if (rowText.includes("toán") || rowText.includes("toan")) detectedSubject = "Toán học";
      else if (rowText.includes("khoa học tự nhiên") || rowText.includes("khtn")) detectedSubject = "Khoa học tự nhiên";
      else if (rowText.includes("công nghệ")) detectedSubject = "Công nghệ";
      else if (rowText.includes("lịch sử") || rowText.includes("địa lí")) detectedSubject = "Lịch sử & Địa lí";
      else if (rowText.includes("ngữ văn")) detectedSubject = "Ngữ văn";
      else if (rowText.includes("tiếng anh")) detectedSubject = "Tiếng Anh";

      const gradeMatch = rowText.match(/lớp\s*([6-9])/i) || rowText.match(/khối\s*([6-9])/i);
      if (gradeMatch && ["6", "7", "8", "9"].includes(gradeMatch[1])) {
        detectedGrade = gradeMatch[1];
      }

      const isHeaderRow =
        rowText.includes("tên bài") ||
        rowText.includes("bài học") ||
        rowText.includes("nội dung dạy") ||
        (rowText.includes("tiết") && (rowText.includes("bài") || rowText.includes("chủ đề") || rowText.includes("chương")));

      if (isHeaderRow) {
        headerRowIdx = r;
        row.forEach((cell, cIdx) => {
          const str = String(cell).toLowerCase().trim();
          if (
            str.includes("tên bài") ||
            str.includes("bài học") ||
            str === "nội dung bài dạy" ||
            str === "nội dung" ||
            (str.includes("tên chủ đề") && !str.includes("stt"))
          ) {
            if (colNameIdx === -1) colNameIdx = cIdx;
          } else if (
            str.includes("số tiết") ||
            str.includes("thời lượng") ||
            str.includes("số lượng tiết")
          ) {
            if (colPeriodsIdx === -1) colPeriodsIdx = cIdx;
          } else if (
            str === "tiết" ||
            str === "tiết ppct" ||
            str === "tiết thứ" ||
            str === "stt tiết" ||
            str.startsWith("tiết (")
          ) {
            if (colSeqPeriodIdx === -1) colSeqPeriodIdx = cIdx;
          } else if (
            str.includes("chủ đề") ||
            str.includes("chương") ||
            str.includes("mạch kiến thức") ||
            str.includes("phần")
          ) {
            if (colTopicIdx === -1) colTopicIdx = cIdx;
          } else if (str.includes("tuần")) {
            if (colWeekIdx === -1) colWeekIdx = cIdx;
          }
        });
        break;
      }
    }

    if (colNameIdx === -1) colNameIdx = 1;
    const startRow = headerRowIdx !== -1 ? headerRowIdx + 1 : 0;

    for (let r = startRow; r < rawRows.length; r++) {
      const row = rawRows[r];
      if (!Array.isArray(row)) continue;

      const fullRowText = row.map((c) => String(c).trim()).filter(Boolean).join(" ");
      if (!fullRowText) continue;
      const lowerRow = fullRowText.toLowerCase();

      // Detect Semester transitions (Học kỳ I / Học kỳ II)
      if (
        /(?:^|\s)học\s*k[ìỳ]\s*(?:ii\b|2\b)/.test(lowerRow) &&
        !lowerRow.includes("giữa") &&
        !lowerRow.includes("cuối") &&
        !lowerRow.includes("kiểm tra")
      ) {
        currentSemester = "hk2";
        currentHalf = "first";
        sawMidtermInCurrentSem = false;
        continue;
      }
      if (
        /(?:^|\s)học\s*k[ìỳ]\s*(?:i\b|1\b)(?!\s*i)/.test(lowerRow) &&
        !lowerRow.includes("giữa") &&
        !lowerRow.includes("cuối") &&
        !lowerRow.includes("kiểm tra")
      ) {
        currentSemester = "hk1";
        currentHalf = "first";
        sawMidtermInCurrentSem = false;
        continue;
      }

      // Detect Final HK I exam row -> everything after this row belongs to HK II firstHalf
      if (
        (lowerRow.includes("kiểm tra") || lowerRow.includes("đánh giá") || /\bkt\b/.test(lowerRow)) &&
        lowerRow.includes("cuối") &&
        (lowerRow.includes("kỳ i") || lowerRow.includes("kì i") || lowerRow.includes("kỳ 1") || lowerRow.includes("kì 1") || lowerRow.includes("hk1") || lowerRow.includes("hk i")) &&
        !lowerRow.includes("ii") &&
        !lowerRow.includes("kỳ 2") &&
        !lowerRow.includes("kì 2")
      ) {
        currentSemester = "hk2";
        currentHalf = "first";
        sawMidtermInCurrentSem = false;
        continue;
      }

      // Detect Midterm exam row -> switch first -> second within current semester
      if (isMidtermMarkerRow(lowerRow)) {
        currentHalf = "second";
        sawMidtermInCurrentSem = true;
        continue;
      }

      // Detect topic/chapter heading rows
      const nonEmptyCount = row.filter((c) => String(c).trim().length > 0).length;
      if (
        nonEmptyCount <= 2 &&
        (lowerRow.startsWith("chủ đề") || lowerRow.startsWith("chương") || lowerRow.startsWith("phần "))
      ) {
        currentTopic = fullRowText;
        continue;
      }

      if (colTopicIdx !== -1 && row[colTopicIdx]) {
        const tStr = String(row[colTopicIdx]).trim();
        if (tStr.length > 3) currentTopic = tStr;
      }

      let rawLessonName = String(row[colNameIdx] || "").trim();
      if (!rawLessonName || rawLessonName.length < 3) {
        const found = row.find(
          (c, idx) =>
            idx !== colTopicIdx &&
            typeof c === "string" &&
            c.trim().length > 4 &&
            !/^\d+$/.test(c.trim()) &&
            !/^\d+[\s\-\–]\d+$/.test(c.trim())
        );
        if (found) rawLessonName = String(found).trim();
      }
      if (!rawLessonName || rawLessonName.length < 3) continue;

      const lowerName = rawLessonName.toLowerCase();
      if (isNonLessonRow(lowerName)) {
        if (isMidtermMarkerRow(lowerName)) {
          currentHalf = "second";
          sawMidtermInCurrentSem = true;
        }
        continue;
      }

      // Week fallback when explicit exam marker rows aren't present
      if (colWeekIdx !== -1 && row[colWeekIdx] !== "" && row[colWeekIdx] != null) {
        const wMatch = String(row[colWeekIdx]).match(/\d+/);
        if (wMatch) {
          const weekNum = parseInt(wMatch[0], 10);
          if (weekNum >= 19 && currentSemester === "hk1") {
            currentSemester = "hk2";
            currentHalf = "first";
            sawMidtermInCurrentSem = false;
          }
          if (!sawMidtermInCurrentSem) {
            if (currentSemester === "hk1" && weekNum >= 10 && weekNum <= 18) {
              currentHalf = "second";
            } else if (currentSemester === "hk2" && weekNum >= 28 && weekNum <= 35) {
              currentHalf = "second";
            }
          }
        }
      }

      // Extract period count
      let periods = 1;
      if (colPeriodsIdx !== -1 && row[colPeriodsIdx] !== "" && row[colPeriodsIdx] != null) {
        const pStr = String(row[colPeriodsIdx]).trim();
        const rangeMatch = pStr.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (rangeMatch) {
          periods = Math.max(1, parseInt(rangeMatch[2], 10) - parseInt(rangeMatch[1], 10) + 1);
        } else {
          const pMatch = pStr.match(/\d+/);
          if (pMatch) periods = parseInt(pMatch[0], 10) || 1;
        }
      } else if (colSeqPeriodIdx !== -1 && row[colSeqPeriodIdx] !== "" && row[colSeqPeriodIdx] != null) {
        const seqStr = String(row[colSeqPeriodIdx]).trim();
        const rangeMatch = seqStr.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (rangeMatch) {
          periods = Math.max(1, parseInt(rangeMatch[2], 10) - parseInt(rangeMatch[1], 10) + 1);
        } else if (seqStr.includes(",") || seqStr.includes(";")) {
          const nums = seqStr.match(/\d+/g);
          periods = nums && nums.length > 0 ? nums.length : 1;
        } else {
          periods = 1;
        }
      }

      const cleanLessonName = normalizeLessonBaseName(rawLessonName);
      const lessonKey = extractLessonKey(cleanLessonName);
      const lessonNumMatch = cleanLessonName.match(/bài\s*(\d+[a-z]?)/i);
      const lessonNumber = lessonNumMatch ? `Bài ${lessonNumMatch[1]}` : `Bài ${lessonCounter}`;
      const safePeriods = Math.min(20, Math.max(1, periods));

      const stageKey: "hk1First" | "hk1Second" | "hk2First" | "hk2Second" =
        currentSemester === "hk1"
          ? currentHalf === "first"
            ? "hk1First"
            : "hk1Second"
          : currentHalf === "first"
          ? "hk2First"
          : "hk2Second";

      if (lessonIndexByKey.has(lessonKey)) {
        const idx = lessonIndexByKey.get(lessonKey)!;
        lessons[idx] = {
          ...lessons[idx],
          [stageKey]: Math.min(20, (lessons[idx][stageKey] || 0) + safePeriods),
        };
      } else {
        const item: FullYearExcelLesson = {
          id: `ppct_excel_${lessonKey}_${nowTs}_${lessonCounter}`,
          lessonNumber,
          name: cleanLessonName,
          topicId: `topic_${lessonCounter}`,
          topicName: currentTopic || (detectedSubject.toLowerCase().includes("toán") ? "Chương chung" : "Chủ đề chung"),
          hk1First: stageKey === "hk1First" ? safePeriods : 0,
          hk1Second: stageKey === "hk1Second" ? safePeriods : 0,
          hk2First: stageKey === "hk2First" ? safePeriods : 0,
          hk2Second: stageKey === "hk2Second" ? safePeriods : 0,
        };
        lessonIndexByKey.set(lessonKey, lessons.length);
        lessons.push(item);
        lessonCounter++;
      }
    }
  });

  const splitLessonNames: string[] = [];
  const detectedStages = { hk1First: 0, hk1Second: 0, hk2First: 0, hk2Second: 0 };
  lessons.forEach((l) => {
    let stageCount = 0;
    if (l.hk1First > 0) {
      stageCount++;
      detectedStages.hk1First++;
    }
    if (l.hk1Second > 0) {
      stageCount++;
      detectedStages.hk1Second++;
    }
    if (l.hk2First > 0) {
      stageCount++;
      detectedStages.hk2First++;
    }
    if (l.hk2Second > 0) {
      stageCount++;
      detectedStages.hk2Second++;
    }
    if (stageCount > 1) splitLessonNames.push(l.name);
  });

  return {
    lessons,
    detectedSubject,
    detectedGrade,
    detectedStages,
    splitLessonNames,
  };
}

