/**
 * Helper utility to split and format essay / practical / applied questions
 * and answer guidelines into structured lines and paragraphs.
 */

export interface ParsedAppliedQuestion {
  firstLine: string;
  subLines: string[];
  hasSubItems: boolean;
  rawLines: string[];
}

export function parseAppliedQuestion(questionText: string): ParsedAppliedQuestion {
  if (!questionText) {
    return { firstLine: "", subLines: [], hasSubItems: false, rawLines: [] };
  }

  let text = questionText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 1. Insert newline before lowercase sub-item letters: a), b), c), d), e) or a., b., c.
  text = text.replace(/([:;])\s*(\*{0,2}[a-e][\.\)]\*{0,2}\s+)/g, "$1\n$2");
  text = text.replace(/([^\n(])\s+(\*{0,2}[a-e][\.\)]\*{0,2}\s+)/g, "$1\n$2");

  // 2. Insert newline before numbered items like 1., 2., 3., 1), 2)...
  // 2a. Directly after colon or semicolon (with optional space), e.g. "trên máy tính: 1. Khởi động..."
  text = text.replace(/([:;])\s*(\*{0,2}[1-9][0-9]?[\.\)]\*{0,2}\s+)/g, "$1\n$2");

  // 2b. After sentence-ending punctuation or closing quotes/parens + whitespace, e.g. "...Edge). 2. Truy cập..."
  text = text.replace(/([.?!\)\]'’"”])\s+(\*{0,2}[1-9][0-9]?[\.\)]\*{0,2}\s+)/g, "$1\n$2");

  // 2c. After other non-newline text + whitespace, unless preceded by a reference noun (Bài 1., Hình 1., etc.)
  text = text.replace(/([^\n(])\s+(\*{0,2}([1-9][0-9]?)[\.\)]\*{0,2}\s+)/g, (match, p1, p2, numStr, offset, fullStr) => {
    const num = parseInt(numStr, 10);
    const prevText = fullStr.slice(0, offset + p1.length);
    const hasPrevListItem = num > 1 && new RegExp(`(?:^|\\n)\\*{0,2}${num - 1}[\\.\\)]\\*{0,2}\\s`).test(prevText);
    if (!hasPrevListItem) {
      const before = fullStr.slice(Math.max(0, offset - 25), offset + p1.length).trim();
      if (/(?:bài|chủ\s*đề|chương|phần|mục|câu|hình|bảng|sơ\s*đồ|ví\s*dụ|bước|lớp|khối|tập|số|thứ|ngày|tháng|năm|lần|đợt|cách|mức|nhóm|loại|hàng|cột|dòng|trang|điểm|học\s*kỳ|hk)$/i.test(before)) {
        return match;
      }
    }
    return p1 + "\n" + p2;
  });

  // 3. Insert newline before inline "Bước 1:", "Bước 2:" markers
  text = text.replace(/([:;.\?!\)\]'’"”])\s*(\*{0,2}Bước\s+[1-9][0-9]?\s*[:\.]\*{0,2})/gi, "$1\n$2");

  // 4. Insert newline before inline bullet dashes after colon (e.g. "sau: - Tạo thư mục...")
  text = text.replace(/(:)\s*(-\s+)/g, "$1\n$2");

  const rawLines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return { firstLine: questionText, subLines: [], hasSubItems: false, rawLines: [questionText] };
  }

  // A question has sub-items if there are multiple lines and lines start with a), b), 1., 2., Bước 1:, -, + etc.
  const hasSubItemMarker = rawLines.slice(1).some((line) =>
    /^\*{0,2}(?:[a-e][\.\)]|[1-9][0-9]?[\.\)]|Bước\s+[1-9][0-9]?\s*[:\.]|[\-\+\*•])/i.test(line)
  ) || /^\*{0,2}(?:[a-e][\.\)]|[1-9][0-9]?[\.\)])/.test(rawLines[0]);

  const hasSubItems = rawLines.length > 1 && hasSubItemMarker;

  let firstLine = rawLines[0] || "";
  // Strip obsolete prefix tags like "(Lý thuyết):" or "(Thực hành):" if present
  firstLine = firstLine.replace(/^\((?:Lý\s*thuyết|Thực\s*hành)(?:\s*-\s*[0-9]+(?:,[0-9]+)?\s*điểm)?\)\s*[:\-]?\s*/i, "");

  return {
    firstLine,
    subLines: rawLines.slice(1),
    hasSubItems,
    rawLines,
  };
}

export function formatAppliedQuestionLines(questionText: string): string[] {
  return parseAppliedQuestion(questionText).rawLines;
}

/**
 * Split essay / practical answer into structured, clean lines.
 * Handles sub-bullets (- , + , •, *), letters (a), b)), and numbered lists (1., 2.).
 */
export function formatAnswerLines(answerText: string): string[] {
  if (!answerText) return [];

  let text = answerText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // Insert newline before sub-item letters: a), b), c), d), e)
  text = text.replace(/([^\n])\s+([a-eA-E][\.\)])\s+/g, (m, p1, p2) => p1 + "\n" + p2 + " ");

  // Insert newline before main dashes "- "
  text = text.replace(/([^\n])\s+([\-•])\s+/g, (m, p1) => p1 + "\n- ");

  // Insert newline before plus signs "+ "
  text = text.replace(/([^\n])\s+([\+])\s+/g, (m, p1) => p1 + "\n+ ");

  // Insert newline before numbered items like "1. ", "2. "
  text = text.replace(/([^\n(:])\s+([1-9]\.\s+)/g, (m, p1, p2) => p1 + "\n+ " + p2);
  text = text.replace(/([:;])\s*([1-9]\.\s+)/g, (m, p1, p2) => p1 + "\n+ " + p2);

  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.length > 0 ? lines : [answerText];
}

