import {
  getOfficialTextbookReferencePrompt,
  getFilteredTextbookReferencePrompt,
  TIN_HOC_6_GIUA_HK1_SPECIFICATION,
  isTinHoc6GiuaKy1,
  syncSpecificationWithMatrix,
  extractMatrixQuestionPlan
} from "../data/textbooks";
import { normalizeMatrixPercentages } from "./matrixUtils";
import { fixDiagramSvg } from "./svgDiagramFixer";
import { normalizeAppliedQuestionPoints } from "./pointsUtils";
import { extractSmartTextFromExcel } from "./excel-parser";

export const CLIENT_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-helium",
  "gemini-3.1-flash-lite",
  "gemini-3.1-flash-lite-preview",
  "gemini-2.5-flash"
];

let lastWorkingClientModel: string = CLIENT_GEMINI_MODELS[0];

function extractInteractionTextClient(data: any): string {
  if (!data) return "";
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text;
  }
  if (Array.isArray(data.steps)) {
    const texts = data.steps
      .filter((s: any) => s?.type === "model_output" && Array.isArray(s.content))
      .flatMap((s: any) => s.content)
      .filter((c: any) => c?.type === "text" && typeof c.text === "string")
      .map((c: any) => c.text);
    if (texts.length > 0) return texts.join("");
  }
  if (Array.isArray(data.outputs)) {
    const texts = data.outputs
      .filter((o: any) => o?.type === "text" && typeof o.text === "string")
      .map((o: any) => o.text);
    if (texts.length > 0) return texts.join("");
  }
  return "";
}

export function cleanApiKey(raw: any): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/[\s"'`“”‘’\u200B-\u200D\uFEFF]/g, "")
    .replace(/^Bearer\s+/i, "")
    .trim();
}

export function extractValidUserKeys(userApiKeys?: any[]): { key: string; label: string }[] {
  const list: { key: string; label: string }[] = [];
  const pushKey = (k: any, label?: string) => {
    const cleaned = cleanApiKey(k);
    if (cleaned && cleaned.length >= 20 && !list.some((x) => x.key === cleaned)) {
      list.push({ key: cleaned, label: label || `Key ${list.length + 1}` });
    }
  };

  if (Array.isArray(userApiKeys)) {
    userApiKeys.forEach((item, idx) => {
      if (typeof item === "string") pushKey(item, `Key ${idx + 1}`);
      else if (item?.key) pushKey(item.key, item.label || `Key ${idx + 1}`);
    });
  }

  // Also check localStorage backup in case caller passed empty array
  try {
    const raw = localStorage.getItem("khaothi_user_api_keys");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((item: any, idx: number) => {
          if (typeof item === "string") pushKey(item, `Key ${idx + 1}`);
          else if (item?.key) pushKey(item.key, item.label || `Key ${idx + 1}`);
        });
      }
    }
  } catch {
    // ignore storage errors
  }

  return list;
}

function fixLatexInRawJsonText(text: string): string {
  let result = "";
  let inStr = false;
  let i = 0;

  while (i < text.length) {
    const c = text[i];
    if (!inStr) {
      if (c === '"') inStr = true;
      result += c;
      i++;
    } else {
      if (c === '"') {
        inStr = false;
        result += c;
        i++;
      } else if (c === "\n") {
        result += "\\n";
        i++;
      } else if (c === "\r") {
        result += "\\r";
        i++;
      } else if (c === "\t") {
        result += "\\t";
        i++;
      } else if (c.charCodeAt(0) < 0x20) {
        i++;
      } else if (c === "\\") {
        const next = text[i + 1];
        if (next === undefined) {
          result += "\\\\";
          i++;
          continue;
        }
        if (next === '"' || next === "\\" || next === "/") {
          result += "\\" + next;
          i += 2;
          continue;
        }
        if (next === "u" && /^[0-9a-fA-F]{4}/.test(text.substring(i + 2, i + 6))) {
          result += text.substring(i, i + 6);
          i += 6;
          continue;
        }
        const rest = text.substring(i + 1);
        const isWhitespaceEscape = next === "n" || next === "r" || next === "t" || next === "b" || next === "f";
        const isLatexConflictingWithJsonEscape =
          /^(begin|beta|binom|boxed|frac|forall|figure|right|rightarrow|rho|text|textbf|textit|times|tan|theta|triangle|to|neq|nabla|nu|not)\b/i.test(
            rest
          );

        if (isWhitespaceEscape && !isLatexConflictingWithJsonEscape) {
          result += "\\" + next;
          i += 2;
        } else {
          result += "\\\\" + next;
          i += 2;
        }
      } else {
        result += c;
        i++;
      }
    }
  }

  return result;
}

function stripJsonCommentsOutsideStringsClient(text: string): string {
  let result = "";
  let inStr = false;
  let i = 0;

  while (i < text.length) {
    const c = text[i];
    if (inStr) {
      if (c === "\\" && i + 1 < text.length) {
        result += c + text[i + 1];
        i += 2;
      } else {
        if (c === '"') inStr = false;
        result += c;
        i++;
      }
    } else {
      if (c === '"') {
        inStr = true;
        result += c;
        i++;
      } else if (c === "/" && text[i + 1] === "/") {
        i += 2;
        while (i < text.length && text[i] !== "\n" && text[i] !== "\r") i++;
      } else if (c === "/" && text[i + 1] === "*") {
        i += 2;
        while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
        if (i < text.length) i += 2;
      } else {
        result += c;
        i++;
      }
    }
  }

  return result;
}

export function extractAndParseJsonClient(raw: string): any {
  if (!raw || !raw.trim()) {
    throw new Error("Dữ liệu trả về từ AI trống.");
  }

  let text = raw.trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  text = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");

  try { return JSON.parse(text); } catch {}

  let cleaned = fixLatexInRawJsonText(text);
  try { return JSON.parse(cleaned); } catch {}

  cleaned = stripJsonCommentsOutsideStringsClient(cleaned);
  try { return JSON.parse(cleaned); } catch {}

  cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");
  try { return JSON.parse(cleaned); } catch {}

  // 2. Slice from FIRST root delimiter ONLY (never skip ahead into nested objects!)
  const firstBrace = cleaned.indexOf("{");
  const firstBracket = cleaned.indexOf("[");
  const isRootArray = firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace);

  if (!isRootArray && firstBrace !== -1) {
    const candidate = cleaned.substring(firstBrace);
    try { return JSON.parse(candidate); } catch {}
    const lastBrace = candidate.lastIndexOf("}");
    if (lastBrace > 0) {
      const sliced = candidate.substring(0, lastBrace + 1);
      try { return JSON.parse(sliced); } catch {}
      try { return JSON.parse(sliced.replace(/,\s*([}\]])/g, "$1")); } catch {}
    }
  } else if (isRootArray && firstBracket !== -1) {
    const candidate = cleaned.substring(firstBracket);
    try { return JSON.parse(candidate); } catch {}
    const lastBracket = candidate.lastIndexOf("]");
    if (lastBracket > 0) {
      const sliced = candidate.substring(0, lastBracket + 1);
      try { return JSON.parse(sliced); } catch {}
      try { return JSON.parse(sliced.replace(/,\s*([}\]])/g, "$1")); } catch {}
    }
  }

  // 3. Auto-close truncated JSON from the FIRST root delimiter
  const repairTruncated = (rawCandidate: string): any | null => {
    const trimmed = rawCandidate.trim();
    if (trimmed.length <= 2) return null;

    let openBrackets = 0;
    let openBraces = 0;
    let inStr = false;
    let esc = false;
    for (let i = 0; i < trimmed.length; i++) {
      const c = trimmed[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') inStr = false;
      } else {
        if (c === '"') inStr = true;
        else if (c === "{") openBraces++;
        else if (c === "}") openBraces = Math.max(0, openBraces - 1);
        else if (c === "[") openBrackets++;
        else if (c === "]") openBrackets = Math.max(0, openBrackets - 1);
      }
    }
    let repaired = trimmed;
    if (inStr) {
      if (esc) repaired = repaired.slice(0, -1);
      repaired += '"';
    }
    repaired = repaired.replace(/,\s*$/, "");
    repaired = repaired.replace(/,\s*"[^"]*"\s*(?::\s*(?:t|tr|tru|f|fa|fal|fals|n|nu|nul|-)?)?$/i, "");
    repaired = repaired.replace(/([{\[])\s*"[^"]*"\s*:\s*$/, "$1");
    while (openBrackets > 0) { repaired += "]"; openBrackets--; }
    while (openBraces > 0) { repaired += "}"; openBraces--; }
    repaired = repaired.replace(/,\s*([}\]])/g, "$1");
    try {
      const parsed = JSON.parse(repaired);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && Object.keys(parsed).length === 0) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  };

  const candidate = !isRootArray && firstBrace !== -1
    ? cleaned.substring(firstBrace)
    : isRootArray && firstBracket !== -1
      ? cleaned.substring(firstBracket)
      : cleaned;

  const directRepaired = repairTruncated(candidate);
  if (directRepaired !== null) return directRepaired;

  const lastCompleteObjEnd = candidate.lastIndexOf("}");
  if (lastCompleteObjEnd > 0) {
    const trimmedRepaired = repairTruncated(candidate.substring(0, lastCompleteObjEnd + 1));
    if (trimmedRepaired !== null) return trimmedRepaired;
  }

  throw new Error("Không thể phân tích dữ liệu JSON trả về từ AI. Vui lòng thử lại.");
}

function formatDirectGeminiError(rawMsg: string): string {
  const msg = String(rawMsg || "").trim();
  if (!msg) return "Không thể kết nối tới Google Gemini AI. Vui lòng thử lại.";
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.toLowerCase().includes("quota")) {
    return "API Key đã chạm giới hạn lượt gọi miễn phí (Quota 429). Vui lòng chờ 1 phút hoặc thêm API Key dự phòng trong 'Cài đặt API Key'.";
  }
  if (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("API key not valid") ||
    msg.includes("API_KEY_NOT_FOUND") ||
    msg.includes("ACCESS_TOKEN_TYPE_UNSUPPORTED") ||
    msg.includes("PERMISSION_DENIED")
  ) {
    return "API Key không hợp lệ hoặc không được Google AI Studio cấp quyền gọi mô hình Gemini. Vui lòng kiểm tra lại API Key tại aistudio.google.com/apikey.";
  }
  if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("overloaded")) {
    return "Máy chủ Google AI đang quá tải tạm thời. Vui lòng thử lại sau giây lát.";
  }
  return `Lỗi kết nối AI: ${msg.length > 180 ? msg.slice(0, 180) + "..." : msg}`;
}

export async function testKeyDirectClient(
  cleanKey: string
): Promise<{ ok: boolean; message: string }> {
  const models = [
    lastWorkingClientModel,
    ...CLIENT_GEMINI_MODELS.filter((m) => m !== lastWorkingClientModel)
  ];

  let lastErrMsg = "";
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(cleanKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            input: "Hi",
            store: false,
            generation_config: { max_output_tokens: 16 }
          })
        }
      );

      const data = await res.json().catch(() => ({}));
      const outText = extractInteractionTextClient(data);
      if (res.ok && outText) {
        lastWorkingClientModel = model;
        return {
          ok: true,
          message: `API Key hợp lệ và kết nối trực tiếp Google AI (${model}) thành công!`
        };
      }

      const errMsg = data?.error?.message || `HTTP ${res.status}`;
      lastErrMsg = errMsg;

      if (
        errMsg.includes("API_KEY_INVALID") ||
        errMsg.includes("API key not valid") ||
        errMsg.includes("API_KEY_NOT_FOUND") ||
        errMsg.includes("ACCESS_TOKEN_TYPE_UNSUPPORTED")
      ) {
        return {
          ok: false,
          message:
            "API Key không hợp lệ hoặc bị dán sai ký tự. Vui lòng lấy mã Key chuẩn tại aistudio.google.com/apikey."
        };
      }

      // If 404/model not supported, immediately test next model
      if (res.status === 404 || errMsg.includes("NOT_FOUND") || errMsg.includes("not found")) {
        continue;
      }

      if (res.status === 429 || errMsg.includes("RESOURCE_EXHAUSTED")) {
        return {
          ok: false,
          message:
            "API Key đúng định dạng nhưng đang tạm chạm giới hạn lượt gọi miễn phí (Quota 429). Vui lòng đợi 1 phút hoặc thêm Key dự phòng."
        };
      }
    } catch (e: any) {
      lastErrMsg = e?.message || "Lỗi kết nối mạng";
    }
  }

  return { ok: false, message: formatDirectGeminiError(lastErrMsg) };
}

type ClientTaskComplexity = "light" | "balanced" | "high";

function resolveClientThinkingLevel(model: string, complexity: ClientTaskComplexity = "light"): string | undefined {
  const m = String(model || "").toLowerCase();
  if (m === "gemini-3.5-flash-lite") {
    if (complexity === "high") return "medium";
    if (complexity === "balanced") return "low";
    return "minimal";
  }
  if (m === "gemini-helium") {
    if (complexity === "high") return "high";
    if (complexity === "balanced") return "medium";
    return "low";
  }
  return undefined;
}

async function callGeminiDirectClient({
  userApiKeys,
  parts,
  temperature = 0.2,
  maxOutputTokens = 8192,
  signal,
  validator,
  taskComplexity = "light"
}: {
  userApiKeys?: any[];
  parts: { text?: string; inlineData?: { data: string; mimeType: string } }[];
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
  validator?: (parsed: any) => boolean;
  taskComplexity?: ClientTaskComplexity;
}): Promise<any> {
  const pool = extractValidUserKeys(userApiKeys);
  if (pool.length === 0) {
    throw new Error(
      "Máy chủ backend hiện không phản hồi và chưa có API Key cá nhân hợp lệ để chạy chế độ dự phòng trực tiếp. Vui lòng mở 'Cài đặt API Key' để nhập Gemini API Key cá nhân."
    );
  }

  const candidateModels = [
    lastWorkingClientModel,
    ...CLIENT_GEMINI_MODELS.filter((m) => m !== lastWorkingClientModel)
  ];

  const interactionInput = parts.map((p) => {
    if (p.inlineData) {
      const mime = p.inlineData.mimeType || "application/octet-stream";
      const type = mime.startsWith("image/")
        ? "image"
        : mime.startsWith("audio/")
          ? "audio"
          : mime.startsWith("video/")
            ? "video"
            : "document";
      return {
        type,
        mime_type: mime,
        data: p.inlineData.data
      };
    }
    return { type: "text", text: p.text || "" };
  });

  let lastErrMsg = "";

  for (const keyItem of pool) {
    let keyInvalid = false;

    for (const model of candidateModels) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        if (signal?.aborted) {
          const abortErr = new Error("Aborted");
          abortErr.name = "AbortError";
          throw abortErr;
        }

        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(keyItem.key)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model,
                input: interactionInput,
                store: false,
                response_format: {
                  type: "text",
                  mime_type: "application/json"
                },
                generation_config: {
                  ...(maxOutputTokens && maxOutputTokens < 1024 ? { max_output_tokens: maxOutputTokens } : {}),
                  ...(resolveClientThinkingLevel(model, taskComplexity)
                    ? { thinking_level: resolveClientThinkingLevel(model, taskComplexity) }
                    : {})
                }
              }),
              signal
            }
          );

          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            const errMsg = data?.error?.message || `HTTP ${res.status}`;
            lastErrMsg = errMsg;

            if (
              res.status === 401 ||
              errMsg.includes("API_KEY_INVALID") ||
              errMsg.includes("API key not valid") ||
              errMsg.includes("API_KEY_NOT_FOUND") ||
              errMsg.includes("ACCESS_TOKEN_TYPE_UNSUPPORTED") ||
              errMsg.includes("PROXY_GENERATION_DISABLED")
            ) {
              keyInvalid = true;
              break;
            }

            if (res.status === 404 || errMsg.includes("NOT_FOUND") || errMsg.includes("not found")) {
              break; // try next model immediately
            }

            if (res.status === 429 || res.status === 503 || errMsg.includes("RESOURCE_EXHAUSTED")) {
              if (attempt < 2) {
                await new Promise((r) => setTimeout(r, 1200));
                continue;
              }
              break;
            }

            break;
          }

          const rawText = extractInteractionTextClient(data);

          if (!rawText) {
            lastErrMsg = "AI trả về dữ liệu trống.";
            continue;
          }

          const parsed = extractAndParseJsonClient(rawText);
          if (validator && !validator(parsed)) {
            lastErrMsg = "Dữ liệu JSON AI trả về chưa đầy đủ cấu trúc yêu cầu.";
            if (attempt < 2) {
              await new Promise((r) => setTimeout(r, 600));
              continue;
            }
            break;
          }
          lastWorkingClientModel = model;
          return parsed;
        } catch (err: any) {
          if (err?.name === "AbortError") throw err;
          lastErrMsg = err?.message || String(err);
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 600));
          }
        }
      }

      if (keyInvalid) break;
    }
  }

  throw new Error(formatDirectGeminiError(lastErrMsg));
}

function buildReferenceFileParts(referenceFiles?: any[]): any[] {
  if (!Array.isArray(referenceFiles) || referenceFiles.length === 0) return [];
  const parts: any[] = [];
  for (const file of referenceFiles) {
    if (!file || !file.base64) continue;
    const mimeType = String(file.mimeType || "").toLowerCase();
    const name = String(file.name || "").toLowerCase();
    if (
      name.endsWith(".xlsx") ||
      name.endsWith(".xls") ||
      mimeType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      mimeType === "application/vnd.ms-excel"
    ) {
      const excelText = extractSmartTextFromExcel(file.base64, file.name || "PPCT.xlsx");
      if (excelText) {
        parts.push({ text: excelText });
      }
    } else if (mimeType.startsWith("image/") || mimeType === "application/pdf" || name.endsWith(".pdf")) {
      parts.push({
        inlineData: {
          data: file.base64,
          mimeType: file.mimeType || "application/pdf"
        }
      });
    } else if (mimeType.startsWith("text/") || name.endsWith(".txt") || name.endsWith(".csv")) {
      try {
        const decoded = decodeURIComponent(escape(atob(file.base64)));
        parts.push({ text: `\n=== TÀI LIỆU THAM CHIẾU (${file.name || "tailieu.txt"}) ===\n${decoded}\n=== HẾT ===\n` });
      } catch {
        // ignore decode issue
      }
    }
  }
  return parts;
}

function balanceMcqClient(mcqList: any[], seedCode: string = "001"): any[] {
  if (!Array.isArray(mcqList) || mcqList.length === 0) return [];
  const LETTERS = ["A", "B", "C", "D"];
  const n = mcqList.length;
  const baseCount = Math.floor(n / 4);
  const rem = n % 4;
  const targetPool: string[] = [];
  for (let i = 0; i < baseCount; i++) targetPool.push("A", "B", "C", "D");
  const seedNum = Array.from(String(seedCode || "001")).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  for (let r = 0; r < rem; r++) targetPool.push(LETTERS[(seedNum + r) % 4]);

  for (let i = targetPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [targetPool[i], targetPool[j]] = [targetPool[j], targetPool[i]];
  }

  return mcqList.map((q: any, idx: number) => {
    const rawOpts = Array.isArray(q.options) ? q.options : [];
    const bodies = [0, 1, 2, 3].map((i) =>
      String(rawOpts[i] || `Phương án ${LETTERS[i]}`)
        .trim()
        .replace(/^[A-Da-d][\.\)\:\-]\s*/, "")
        .trim()
    );
    const matchLetter = String(q.correctAnswer || "A").trim().toUpperCase().match(/[ABCD]/);
    const currIdx = LETTERS.indexOf(matchLetter ? matchLetter[0] : "A");
    const targetLetter = targetPool[idx] || LETTERS[idx % 4];
    const targetIdx = LETTERS.indexOf(targetLetter);

    let explanation = q.explanation || "";
    if (currIdx !== -1 && targetIdx !== -1 && currIdx !== targetIdx) {
      [bodies[currIdx], bodies[targetIdx]] = [bodies[targetIdx], bodies[currIdx]];
      if (typeof explanation === "string" && explanation) {
        explanation = explanation.replace(
          new RegExp(`(Đáp án|đáp án|Phương án|phương án|Chọn|chọn)\\s+(đúng\\s+là\\s+)?${LETTERS[currIdx]}\\b`, "g"),
          `$1 $2${targetLetter}`
        );
      }
    }

    return {
      ...q,
      id: idx + 1,
      options: bodies.map((b, i) => `${LETTERS[i]}. ${b}`),
      correctAnswer: targetLetter,
      explanation
    };
  });
}

function balanceTfClient(tfList: any[], seedCode: string = "001"): any[] {
  if (!Array.isArray(tfList) || tfList.length === 0) return [];
  const TF_PATTERNS = [
    [true, false, false, true],
    [false, true, true, false],
    [true, true, false, false],
    [false, false, true, true],
    [true, false, true, false],
    [false, true, false, true]
  ];
  const seedNum = Array.from(String(seedCode || "001")).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const stmtIds = ["a", "b", "c", "d"];

  return tfList.map((q: any, idx: number) => {
    const rawStmts = Array.isArray(q.statements) ? q.statements : [];
    if (rawStmts.length !== 4) return { ...q, id: idx + 1 };
    const trueStmts = rawStmts.filter((s: any) => Boolean(s.isTrue));
    const falseStmts = rawStmts.filter((s: any) => !s.isTrue);
    if (trueStmts.length === 2 && falseStmts.length === 2) {
      const pattern = TF_PATTERNS[(seedNum + idx) % TF_PATTERNS.length];
      let tIdx = 0;
      let fIdx = 0;
      return {
        ...q,
        id: idx + 1,
        statements: pattern.map((wantTrue, sIdx) => {
          const picked = wantTrue ? trueStmts[tIdx++] : falseStmts[fIdx++];
          return {
            id: stmtIds[sIdx],
            text: String(picked?.text || "").replace(/^[a-dA-D][\.\)\:\-]\s*/, "").trim(),
            isTrue: wantTrue
          };
        })
      };
    }
    return {
      ...q,
      id: idx + 1,
      statements: rawStmts.map((s: any, sIdx: number) => ({
        id: stmtIds[sIdx] || s.id,
        text: String(s?.text || "").replace(/^[a-dA-D][\.\)\:\-]\s*/, "").trim(),
        isTrue: Boolean(s?.isTrue)
      }))
    };
  });
}

export async function scanPpctClientFallback(payload: any, signal?: AbortSignal) {
  const {
    subject = "Toán học",
    grade = "8",
    period = "Cuối học kỳ I",
    referenceFiles = [],
    rawText = "",
    userApiKeys
  } = payload || {};

  const isMath = subject.toLowerCase().trim().includes("toán");
  const periodLower = String(period || "").toLowerCase();
  const isCuoiKy = periodLower.includes("cuối");
  const isHk2 = periodLower.includes("ii") || periodLower.includes("kỳ 2") || periodLower.includes("kì 2") || periodLower.includes("hk2");
  const targetSemesterLabel = isHk2 ? "HỌC KỲ II" : "HỌC KỲ I";

  const systemPrompt = `Bạn là AI Chuyên gia Phân tích Phân phối chương trình (PPCT) và Kế hoạch giáo dục nhà trường theo Chương trình GDPT 2018.
Nhiệm vụ: Đọc kỹ toàn bộ tệp/văn bản PPCT được cung cấp và phân bổ CHÍNH XÁC số tiết từng bài học vào 4 GIAI ĐOẠN CẢ NĂM HỌC cho môn ${subject} lớp ${grade} (kỳ đang chọn: ${period}):
1. "hk1First": Số tiết dạy ở Nửa đầu HK I (trước Kiểm tra giữa HK I).
2. "hk1Second": Số tiết dạy ở Nửa sau HK I (sau Kiểm tra giữa HK I đến trước Kiểm tra cuối HK I).
3. "hk2First": Số tiết dạy ở Nửa đầu HK II (đầu HK II đến trước Kiểm tra giữa HK II).
4. "hk2Second": Số tiết dạy ở Nửa sau HK II (sau Kiểm tra giữa HK II đến trước Kiểm tra cuối HK II).

QUY TẮC QUÉT CHUẨN BẮT BUỘC:
1. PHÂN BIỆT RÕ CẢ 2 TRƯỜNG HỢP BÀI HỌC CHIA TIẾT QUA MỐC KIỂM TRA:
   - Trường hợp A (vắt qua mốc Giữa kỳ cùng học kỳ): VD Toán 8 "Bài 12. Hình bình hành" (3t) có 1t trước KT giữa HK I và 2t sau KT giữa HK I => hk1First: 1, hk1Second: 2, hk2First: 0, hk2Second: 0.
   - Trường hợp B (vắt qua mốc Học kỳ I sang Học kỳ II): VD Tin học 6 "Bài 9. An toàn thông tin trên Internet" (3t) dạy 2t ở cuối HK I và 1t ở đầu HK II => hk1First: 0, hk1Second: 2, hk2First: 1, hk2Second: 0. TUYỆT ĐỐI KHÔNG đưa Bài 9 vào hk1First!
2. NHẬN DIỆN ĐÚNG CÁC MỐC KIỂM TRA & CHUYỂN HỌC KỲ (hoặc mốc tuần: Tuần 1-9 = hk1First, 10-18 = hk1Second, 19-27 = hk2First, 28-35 = hk2Second). Nếu tài liệu chỉ có 1 học kỳ (${targetSemesterLabel}), điền số tiết cho học kỳ đó và để 0 cho học kỳ còn lại.
3. GỘP TIẾT CÙNG GIAI ĐOẠN: Bỏ phần "(tiết 1)", "(T2)" khỏi tên bài và cộng dồn tổng số tiết từng giai đoạn.
4. Bỏ qua dòng "Kiểm tra giữa kỳ", "Kiểm tra cuối kỳ", "Ôn tập", "Trả bài", dòng tổng cộng.

Xuất DUY NHẤT JSON:
{
  "summary": "Tóm tắt kết quả quét PPCT",
  "detectedSubject": "${subject}",
  "detectedGrade": "${grade}",
  "fullYearLessons": [
    {
      "lessonNumber": "Bài 1",
      "name": "Bài 1. Tên bài chuẩn",
      "topicName": "${isMath ? "Chương I. Tên chương" : "Chủ đề 1. Tên chủ đề"}",
      "hk1First": 2,
      "hk1Second": 0,
      "hk2First": 0,
      "hk2Second": 0
    }
  ]
}`;

  const parts: any[] = [{ text: systemPrompt }];
  const textbookPrompt = getOfficialTextbookReferencePrompt(subject, String(grade));
  if (textbookPrompt) {
    parts.push({ text: `\nTHAM CHIẾU SGK CHUẨN:\n${textbookPrompt}` });
  }
  const cleanRawText = String(rawText || "").trim();
  if (cleanRawText) {
    parts.push({ text: `\n=== VĂN BẢN PPCT ===\n${cleanRawText}\n=== HẾT ===\n` });
  }
  parts.push(...buildReferenceFileParts(referenceFiles));

  const parsed = await callGeminiDirectClient({
    userApiKeys,
    parts,
    temperature: 0.1,
    maxOutputTokens: 8192,
    signal,
    validator: (obj) =>
      Boolean(
        obj &&
          typeof obj === "object" &&
          ((Array.isArray(obj.fullYearLessons) && obj.fullYearLessons.length > 0) ||
            (Array.isArray(obj.firstHalfLessons) && obj.firstHalfLessons.length > 0) ||
            (Array.isArray(obj.secondHalfLessons) && obj.secondHalfLessons.length > 0))
      )
  });

  const nowTs = Date.now();
  const buildBadge = (r: { hk1First: number; hk1Second: number; hk2First: number; hk2Second: number }) => {
    const labels: string[] = [];
    if (r.hk1First > 0) labels.push(`Đầu HK I: ${r.hk1First}t`);
    if (r.hk1Second > 0) labels.push(`Sau HK I: ${r.hk1Second}t`);
    if (r.hk2First > 0) labels.push(`Đầu HK II: ${r.hk2First}t`);
    if (r.hk2Second > 0) labels.push(`Sau HK II: ${r.hk2Second}t`);
    return labels.length > 1 ? labels.join(" • ") : undefined;
  };

  const fullYearLessons = Array.isArray(parsed?.fullYearLessons)
    ? parsed.fullYearLessons
        .filter((item: any) => item && String(item.name || "").trim().length > 0)
        .map((item: any, idx: number) => {
          const name = String(item.name || "").trim();
          const numMatch = name.match(/bài\s*(\d+[a-z]?)/i);
          return {
            id: `ai_ppct_fy_${nowTs}_${idx}`,
            lessonNumber: String(item.lessonNumber || (numMatch ? `Bài ${numMatch[1]}` : `Bài ${idx + 1}`)).trim(),
            name,
            topicId: `ai_topic_${idx}`,
            topicName: String(item.topicName || (isMath ? "Chương chung" : "Chủ đề chung")).trim(),
            hk1First: Math.max(0, Math.min(20, Math.round(Number(item.hk1First) || 0))),
            hk1Second: Math.max(0, Math.min(20, Math.round(Number(item.hk1Second) || 0))),
            hk2First: Math.max(0, Math.min(20, Math.round(Number(item.hk2First) || 0))),
            hk2Second: Math.max(0, Math.min(20, Math.round(Number(item.hk2Second) || 0))),
          };
        })
        .filter((item: any) => item.hk1First + item.hk1Second + item.hk2First + item.hk2Second > 0)
    : [];

  let firstHalfLessons: any[] = [];
  let secondHalfLessons: any[] = [];

  if (fullYearLessons.length > 0) {
    fullYearLessons.forEach((row: any) => {
      const pFirst = isHk2 ? row.hk2First : row.hk1First;
      const pSecond = isHk2 ? row.hk2Second : row.hk1Second;
      const badge = buildBadge(row);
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
  } else {
    const normalizeList = (arr: any[], half: "firstHalf" | "secondHalf") => {
      if (!Array.isArray(arr)) return [];
      const suffix = half === "firstHalf" ? "first" : "second";
      return arr
        .filter((item) => item && String(item.name || "").trim().length > 0)
        .map((item, idx) => {
          const name = String(item.name || "").trim();
          const numMatch = name.match(/bài\s*(\d+[a-z]?)/i);
          return {
            id: `ai_ppct_${suffix}_${nowTs}_${idx}`,
            lessonNumber: String(item.lessonNumber || (numMatch ? `Bài ${numMatch[1]}` : `Bài ${idx + 1}`)).trim(),
            name,
            topicId: `ai_topic_${suffix}_${idx}`,
            topicName: String(item.topicName || (isMath ? "Chương chung" : "Chủ đề chung")).trim(),
            periods: Math.max(1, Math.min(20, Math.round(Number(item.periods) || 1))),
            selected: true,
            halfGroup: half,
            splitNote: String(item.splitNote || "").trim() || undefined,
          };
        });
    };
    firstHalfLessons = normalizeList(parsed?.firstHalfLessons || [], "firstHalf");
    secondHalfLessons = isCuoiKy ? normalizeList(parsed?.secondHalfLessons || [], "secondHalf") : [];
  }

  return {
    success: true,
    summary: parsed?.summary || `Đã quét thành công ${fullYearLessons.length || (firstHalfLessons.length + secondHalfLessons.length)} bài học từ PPCT.`,
    detectedSubject: parsed?.detectedSubject || subject,
    detectedGrade: String(parsed?.detectedGrade || grade),
    fullYearLessons,
    firstHalfLessons,
    secondHalfLessons,
  };
}

export async function generateMatrixClientFallback(payload: any, signal?: AbortSignal) {
  const {
    subject = "Tin học",
    grade = "8",
    period = "Giữa học kỳ I",
    examFormat = "Tự luận",
    schoolName = "TRƯỜNG THCS TÂN LOAN",
    schoolYear = "2026 - 2027",
    referenceFiles,
    scopeConfig,
    userApiKeys
  } = payload;

  const isMath = subject.toLowerCase().trim().includes("toán");
  const isCuoiKy = Boolean(period && period.toLowerCase().includes("cuối"));

  const extractLessonNum = (str: string): string | null => {
    const m = String(str || "").toLowerCase().match(/bài\s*(\d+[a-z]?)\b/i);
    return m ? m[1].toLowerCase() : null;
  };
  const normalizeLessonKey = (name: string, lessonNumber?: string): string => {
    const num = extractLessonNum(lessonNumber || "") || extractLessonNum(name || "");
    if (num) return `bai_${num}`;
    return String(name || "").toLowerCase().replace(/\s*[\(\[].*?[\)\]]/g, "").trim();
  };

  let customScopePrompt = "";
  const splitLessonKeys = new Set<string>();
  if (
    scopeConfig &&
    (scopeConfig.mode === "custom" || (scopeConfig.firstHalfLessons && scopeConfig.firstHalfLessons.length > 0))
  ) {
    let selectedFirst = (scopeConfig.firstHalfLessons || []).filter((l: any) => l.selected);
    let selectedSecond = (scopeConfig.secondHalfLessons || []).filter((l: any) => l.selected);
    if (scopeConfig.mode !== "custom") {
      selectedFirst = selectedFirst.filter((l: any) => {
        const t = (l.topicName || "").toLowerCase();
        return isMath ? !t.includes("chủ đề") : !t.includes("chương");
      });
      selectedSecond = selectedSecond.filter((l: any) => {
        const t = (l.topicName || "").toLowerCase();
        return isMath ? !t.includes("chủ đề") : !t.includes("chương");
      });
    }

    const firstKeys = new Set(selectedFirst.map((l: any) => normalizeLessonKey(l.name, l.lessonNumber)));
    selectedSecond.forEach((l: any) => {
      const k = normalizeLessonKey(l.name, l.lessonNumber);
      if (firstKeys.has(k)) splitLessonKeys.add(k);
    });

    const quickNotes = scopeConfig.quickNoteText?.trim();
    if (selectedFirst.length > 0 || selectedSecond.length > 0 || quickNotes) {
      customScopePrompt += `\n\n★ QUY ĐỊNH BẮT BUỘC VỀ PHẠM VI BÀI HỌC:\n`;
      if (!isCuoiKy) {
        selectedFirst.forEach((l: any) => {
          const note = l.splitNote ? ` [${l.splitNote}]` : "";
          customScopePrompt += `- ${l.name} (${l.topicName}) — Số tiết: ${l.periods || 2}${note} (halfGroup: "firstHalf")\n`;
        });
      } else {
        customScopePrompt += `1. NỬA ĐẦU HỌC KỲ (30% = ĐÚNG 3,00đ, halfGroup="firstHalf" — BẮT BUỘC GIỮ ĐỦ 100% TẤT CẢ CÁC BÀI, KHÔNG BỎ SÓT BÀI NÀO, ĐẶT LÊN TRƯỚC):\n`;
        selectedFirst.forEach((l: any) => {
          const note = l.splitNote ? ` [${l.splitNote}]` : "";
          customScopePrompt += `- ${l.name} (${l.topicName}) — Số tiết: ${l.periods || 2}${note}\n`;
        });
        customScopePrompt += `2. NỬA CUỐI HỌC KỲ (70% = ĐÚNG 7,00đ, halfGroup="secondHalf" — BẮT BUỘC GIỮ ĐỦ 100% TẤT CẢ CÁC BÀI, KHÔNG BỎ SÓT BÀI NÀO, ĐẶT LIỀN SAU):\n`;
        selectedSecond.forEach((l: any) => {
          const note = l.splitNote ? ` [${l.splitNote}]` : "";
          customScopePrompt += `- ${l.name} (${l.topicName}) — Số tiết: ${l.periods || 2}${note}\n`;
        });
        if (splitLessonKeys.size > 0) {
          customScopePrompt += `\n★ LƯU Ý BÀI HỌC CHIA 2 NỬA KỲ: Nếu một bài xuất hiện ở cả 2 nửa, xuất 2 DÒNG RIÊNG BIỆT (firstHalf trước, secondHalf sau), không gộp chung.\n`;
        }
      }
      if (quickNotes) customScopePrompt += `\nGHI CHÚ GIÁO VIÊN: "${quickNotes}"\n`;
    }
  }

  const systemPrompt = `Bạn là AI Chuyên gia Khảo thí môn ${subject} cấp THCS theo GDPT 2018 (Sách Kết nối tri thức).
Nhiệm vụ: Lập DUY NHẤT KHUNG MA TRẬN ĐỀ KIỂM TRA môn ${subject} Lớp ${grade} (${period}).
- Trường: ${schoolName} | Năm học: ${schoolYear} | Hình thức Vận dụng: ${examFormat}
${customScopePrompt}
CƠ CẤU BẮT BUỘC (TỔNG 10 ĐIỂM):
${
  isMath
    ? `* MÔN TOÁN:
- Nhận biết (4,0đ): mcq_nb=12 (3,0đ), tf_nb=4 (1,0đ), sa_nb=1 (0,5đ).
- Thông hiểu (3,0đ): tf_th=2 (0,5đ), sa_th=2 (1,0đ), tl_th=1 (1,0đ).
- Vận dụng (3,0đ): tf_vd=2 (0,5đ), sa_vd=1 (0,5đ), tl_vd=2 (2,0đ).`
    : `* MÔN TIN HỌC:
- Nhận biết (4,0đ): mcq_nb=8 (2,0đ), tf_nb=8 (2,0đ).
- Thông hiểu (3,0đ): mcq_th=4 (1,0đ), tf_th=8 (2,0đ).
- Vận dụng (3,0đ): tl_vd=3 (3,0đ).`
}
QUY TẮC BẮT BUỘC (KHÔNG ĐƯỢC SAI LỆCH):
- ${
  isCuoiKy
    ? `Nửa đầu học kỳ (halfGroup="firstHalf", 30% = ĐÚNG 3.00đ) VÀ Nửa cuối học kỳ (halfGroup="secondHalf", 70% = ĐÚNG 7.00đ): BẮT BUỘC GIỮ ĐỦ 100% TẤT CẢ CÁC BÀI HỌC ĐÃ LIỆT KÊ Ở CẢ 2 NỬA KỲ, TUYỆT ĐỐI KHÔNG BỎ SÓT BẤT KỲ BÀI NÀO!`
    : `GIỮ ĐỦ 100% TẤT CẢ các bài học đã liệt kê, TUYỆT ĐỐI KHÔNG bỏ sót bài nào.`
}
- MỌI BÀI HỌC trong ma trận BẮT BUỘC PHẢI có >= 1 câu hỏi (>= 0.25đ), điểm từng bài tỉ lệ thuận với số tiết dạy trong nửa kỳ tương ứng và khớp 1:1 với Bảng đặc tả & Câu hỏi.
Xuất DUY NHẤT JSON:
{
  "title": "ĐỀ KIỂM TRA ${period.toUpperCase()} - MÔN ${subject.toUpperCase()} ${grade}",
  "time": "${isMath && isCuoiKy ? "90 phút" : "45 phút"}",
  "subject": "${subject}",
  "grade": "${grade}",
  "period": "${period}",
  "examFormat": "${examFormat}",
  "endContent": "${isMath ? "Chương I" : "Chủ đề 1"}",
  "schoolName": "${schoolName}",
  "schoolYear": "${schoolYear}",
  "matrix": [
    {
      "topic": "${isMath ? "Chương I. Tên chương" : "Chủ đề 1. Tên chủ đề"}",
      "content": "Bài 1. Tên bài",
      "halfGroup": "firstHalf",
      "periods": 2,
      "percentage": 20,
      "mcq_nb": 1, "mcq_th": 0, "mcq_vd": 0,
      "tf_nb": 1, "tf_th": 0, "tf_vd": 0,
      ${isMath ? '"sa_nb": 0, "sa_th": 1, "sa_vd": 0,' : ""}
      "tl_nb": 0, "tl_th": 0, "tl_vd": 0,
      "total_nb": 2, "total_th": 1, "total_vd": 0,
      "totalPoints": 1.25
    }
  ]
}`;

  const textbookPrompt = getOfficialTextbookReferencePrompt(subject, String(grade));
  const parts: any[] = [{ text: systemPrompt }, { text: textbookPrompt }, ...buildReferenceFileParts(referenceFiles)];

  const extractMatrixArray = (obj: any): any[] | null => {
    if (Array.isArray(obj) && obj.length > 0) return obj;
    if (obj && typeof obj === "object") {
      const candidate = obj.matrix || obj.rows || obj.khung_ma_tran || obj.data?.matrix;
      if (Array.isArray(candidate) && candidate.length > 0) return candidate;
    }
    return null;
  };

  const rawParsed = await callGeminiDirectClient({
    userApiKeys,
    parts,
    temperature: 0.2,
    maxOutputTokens: 8192,
    signal,
    validator: (parsed) => Boolean(extractMatrixArray(parsed))
  });

  const matrixArr = extractMatrixArray(rawParsed);
  if (!matrixArr) {
    throw new Error("Khung ma trận AI trả về chưa đầy đủ dữ liệu. Vui lòng thử lại.");
  }

  const parsedData: any = Array.isArray(rawParsed)
    ? {
        title: `ĐỀ KIỂM TRA ${period.toUpperCase()} - MÔN ${subject.toUpperCase()} ${grade}`,
        time: isMath && isCuoiKy ? "90 phút" : "45 phút",
        subject,
        grade,
        period,
        examFormat,
        schoolName,
        schoolYear,
        matrix: matrixArr
      }
    : { ...rawParsed, matrix: matrixArr };

  // Reconcile customLesson periods & split-lesson halfGroups cleanly, and guarantee ZERO dropped lessons
  if (Array.isArray(parsedData.matrix)) {
    const customLessonList: {
      idx: number;
      topicName: string;
      name: string;
      nameLower: string;
      lessonNum: string | null;
      halfGroup: "firstHalf" | "secondHalf";
      periods: number;
      splitNote?: string;
    }[] = [];

    const pushSelected = (list: any[], half: "firstHalf" | "secondHalf") => {
      if (!Array.isArray(list)) return;
      list
        .filter((l: any) => l && l.selected)
        .forEach((l: any) => {
          if (scopeConfig?.mode !== "custom") {
            const t = String(l.topicName || "").toLowerCase();
            if (isMath ? t.includes("chủ đề") : t.includes("chương")) return;
          }
          customLessonList.push({
            idx: customLessonList.length,
            topicName: String(l.topicName || (isMath ? "Chương I" : "Chủ đề 1")).trim(),
            name: String(l.name || "").trim(),
            nameLower: String(l.name || "").toLowerCase().trim(),
            lessonNum: extractLessonNum(l.lessonNumber || l.name || ""),
            halfGroup: half,
            periods: Number(l.periods) || 2,
            splitNote: l.splitNote ? String(l.splitNote).trim() : undefined,
          });
        });
    };

    pushSelected(scopeConfig?.firstHalfLessons, "firstHalf");
    if (isCuoiKy) {
      pushSelected(scopeConfig?.secondHalfLessons, "secondHalf");
    }

    const usedIndices = new Set<number>();
    const matchedRowByCustomIdx = new Map<number, any>();

    parsedData.matrix = parsedData.matrix.map((row: any) => {
      const contentStr = String(row.content || "").toLowerCase().trim();
      const rowLessonNum = extractLessonNum(contentStr);
      const candidates = customLessonList.filter((item) => {
        if (rowLessonNum && item.lessonNum) {
          if (rowLessonNum === item.lessonNum) return true;
          if (rowLessonNum.replace(/[a-z]+$/i, "") === item.lessonNum.replace(/[a-z]+$/i, "")) {
            const cleanItem = item.nameLower.replace(/^bài\s*\d+[a-z]?[\.\:\-\s]*/i, "").trim();
            if (cleanItem.length > 5 && contentStr.includes(cleanItem.slice(0, 12))) return true;
          }
        }
        if (item.nameLower && item.nameLower.length > 6 && (contentStr.includes(item.nameLower) || item.nameLower.includes(contentStr))) return true;
        return false;
      });
      let matched: typeof customLessonList[number] | undefined;
      if (candidates.length === 1) {
        if (!usedIndices.has(candidates[0].idx)) matched = candidates[0];
      } else if (candidates.length > 1) {
        if (row.halfGroup === "firstHalf" || row.halfGroup === "secondHalf") {
          matched = candidates.find((c) => c.halfGroup === row.halfGroup && !usedIndices.has(c.idx));
        }
        if (!matched) {
          matched = candidates.find((c) => !usedIndices.has(c.idx));
        }
      }
      if (matched) {
        usedIndices.add(matched.idx);
        const normalizedRow = {
          ...row,
          topic: matched.topicName || row.topic,
          content: row.content && String(row.content).trim().length >= matched.name.length ? row.content : matched.name,
          halfGroup: matched.halfGroup,
          periods: matched.periods || row.periods || 2,
        };
        matchedRowByCustomIdx.set(matched.idx, normalizedRow);
        return normalizedRow;
      }
      return row;
    });

    // STRICT ZERO-DROP GUARANTEE: Keep 100% of customLessonList (BOTH firstHalf and secondHalf) in exact PPCT order
    if (customLessonList.length > 0) {
      const reconstructed: any[] = [];
      for (const item of customLessonList) {
        const existing = matchedRowByCustomIdx.get(item.idx);
        if (existing) {
          reconstructed.push(existing);
        } else {
          const labelContent =
            item.splitNote && !item.nameLower.includes(item.splitNote.toLowerCase())
              ? `${item.name} (${item.splitNote})`
              : item.name;
          reconstructed.push({
            topic: item.topicName,
            content: labelContent,
            halfGroup: item.halfGroup,
            periods: item.periods || 2,
            percentage: 0,
            mcq_nb: 0,
            mcq_th: 0,
            mcq_vd: 0,
            tf_nb: 0,
            tf_th: 0,
            tf_vd: 0,
            ...(isMath ? { sa_nb: 0, sa_th: 0, sa_vd: 0 } : {}),
            tl_nb: 0,
            tl_th: 0,
            tl_vd: 0,
            total_nb: 0,
            total_th: 0,
            total_vd: 0,
            totalPoints: 0,
          });
        }
      }
      if (reconstructed.length > 0) {
        parsedData.matrix = reconstructed;
      }
    }

    if (isCuoiKy && parsedData.matrix.length > 1) {
      const hasFirst = parsedData.matrix.some((r: any) => r.halfGroup === "firstHalf");
      const hasSecond = parsedData.matrix.some((r: any) => r.halfGroup === "secondHalf");
      if (hasFirst && hasSecond) {
        const firstRows = parsedData.matrix.filter((r: any) => r.halfGroup !== "secondHalf").map((r: any) => ({ ...r, halfGroup: "firstHalf" }));
        const secondRows = parsedData.matrix.filter((r: any) => r.halfGroup === "secondHalf").map((r: any) => ({ ...r, halfGroup: "secondHalf" }));
        parsedData.matrix = [...firstRows, ...secondRows];
      }
    }
  }

  parsedData.matrix = normalizeMatrixPercentages(parsedData.matrix, isCuoiKy, {
    subject,
    grade: String(grade),
    period,
    isTin6GK1: isTinHoc6GiuaKy1(subject, String(grade), period),
  });
  return parsedData;
}

export async function generateSpecClientFallback(payload: any, signal?: AbortSignal) {
  const { subject = "Tin học", grade = "8", period = "Giữa học kỳ I", matrix = [], referenceFiles, userApiKeys } =
    payload;

  if (isTinHoc6GiuaKy1(subject, String(grade), period)) {
    return {
      specification: syncSpecificationWithMatrix(
        TIN_HOC_6_GIUA_HK1_SPECIFICATION,
        matrix,
        subject,
        String(grade),
        period
      )
    };
  }

  const systemPrompt = `Bạn là AI Chuyên gia Khảo thí môn ${subject} cấp THCS theo GDPT 2018 (Kết nối tri thức).
Nhiệm vụ: Lập DUY NHẤT BẢNG ĐẶC TẢ ĐỀ KIỂM TRA môn ${subject} Lớp ${grade} (${period}) tương ứng 100% với Khung Ma trận sau:
${JSON.stringify(matrix, null, 2)}

QUY TẮC:
1. Mỗi bài trong Ma trận có đúng 1 dòng tương ứng trong Bảng đặc tả.
2. Điền đầy đủ mô tả "nb_desc", "th_desc", "vd_desc" và số câu "nb_count", "th_count", "vd_count" khớp 100% với Ma trận.

Xuất DUY NHẤT JSON:
{
  "specification": [
    {
      "topic": "Tên chương/chủ đề",
      "content": "Bài 1. Tên bài",
      "nb_desc": "– Nhận biết được...",
      "th_desc": "– Thông hiểu...",
      "vd_desc": "– Vận dụng...",
      "nb_count": 3,
      "th_count": 1,
      "vd_count": 1
    }
  ]
}`;

  const textbookPrompt = getOfficialTextbookReferencePrompt(subject, String(grade));
  const parts: any[] = [{ text: systemPrompt }, { text: textbookPrompt }, ...buildReferenceFileParts(referenceFiles)];

  const extractSpecArray = (obj: any): any[] | null => {
    if (Array.isArray(obj) && obj.length > 0) return obj;
    if (obj && typeof obj === "object") {
      const candidate = obj.specification || obj.spec || obj.bang_dac_ta || obj.data?.specification;
      if (Array.isArray(candidate) && candidate.length > 0) return candidate;
    }
    return null;
  };

  const rawSpec = await callGeminiDirectClient({
    userApiKeys,
    parts,
    temperature: 0.2,
    maxOutputTokens: 8192,
    signal,
    validator: (parsed) => Boolean(extractSpecArray(parsed))
  });

  const specArr = extractSpecArray(rawSpec) || [];
  const parsedData: any = Array.isArray(rawSpec) ? { specification: specArr } : { ...rawSpec, specification: specArr };

  parsedData.specification = syncSpecificationWithMatrix(
    parsedData.specification || [],
    matrix,
    subject,
    String(grade),
    period
  );
  return parsedData;
}

export async function generateVariantPartClientFallback(payload: any, signal?: AbortSignal) {
  const {
    part,
    subject = "Tin học",
    grade = "8",
    period = "Giữa học kỳ I",
    examFormat = "Tự luận",
    examCode = "001",
    matrix = [],
    specification: rawSpec = [],
    referenceVariants,
    referenceFiles,
    userApiKeys
  } = payload;

  const isMath = subject.toLowerCase().trim().includes("toán");
  const { mcqPlan, tfPlan, saPlan, appliedPlan, syncedSpec: specification } = extractMatrixQuestionPlan(
    matrix,
    rawSpec,
    subject,
    String(grade),
    period
  );

  const refVariant = Array.isArray(referenceVariants) && referenceVariants.length > 0 ? referenceVariants[0] : null;
  let partPrompt = "";

  if (part === "part1" || part === "mcq") {
    const alloc = mcqPlan
      .map((i) => `- Câu ${i.id}: Thuộc "${i.content}" (${i.topic}) — Mức ${i.level.toUpperCase()} (${i.desc.replace(/\r?\n/g, " ")})`)
      .join("\n");
    const refBlock = refVariant?.mcq?.length
      ? `\nĐỐI CHIẾU MÃ ĐỀ GỐC (${refVariant.code}) để thay đổi ngữ cảnh/số liệu tương đương:\n${JSON.stringify(
          refVariant.mcq.map((q: any) => ({ id: q.id, question: q.question }))
        )}`
      : "";
    partPrompt = `Bạn là AI Chuyên gia Khảo thí môn ${subject} THCS (GDPT 2018).
Biên soạn PHẦN 1: TRẮC NGHIỆM NHIỀU LỰA CHỌN (12 câu, Câu 1 đến Câu 12) cho Mã đề ${examCode} môn ${subject} ${grade} (${period}).
Phân bổ đều đáp án A, B, C, D (mỗi đáp án 3 câu). Không lặp ý.
${alloc}
${refBlock}
${isMath ? "Dùng LaTeX giữa dấu $. Hình học cung cấp figureSvg hợp lệ nếu cần." : ""}
MA TRẬN: ${JSON.stringify(matrix)}
BẢNG ĐẶC TẢ: ${JSON.stringify(specification)}
Xuất JSON duy nhất:
{ "mcq": [{ "id": 1, "lesson": "Bài ...", "question": "...", "options": ["A. ...", "B. ...", "C. ...", "D. ..."], "correctAnswer": "A", "explanation": "..." }] }`;
  } else if (part === "part2" || part === "tf") {
    const tfCount = isMath ? 2 : 4;
    const tfAlloc = tfPlan
      .map((i) => {
        if (i.splitLessons && i.splitLessons.length > 1) {
          const parts = i.splitLessons.map((s) => `"${s.content}" (${s.totalStmts} ý)`).join(" + ");
          return `- Câu ${i.id}: BẮT BUỘC kết hợp đúng theo ma trận: ${parts} — tổng 4 ý a, b, c, d (${i.nbCount} Nhận biết, ${i.thCount} Thông hiểu${i.vdCount ? `, ${i.vdCount} Vận dụng` : ""}; ${i.desc.replace(/\r?\n/g, " ")})`;
        }
        return `- Câu ${i.id}: BẮT BUỘC thuộc "${i.content}" (${i.topic}) — 4 ý a, b, c, d (${i.nbCount} Nhận biết, ${i.thCount} Thông hiểu${i.vdCount ? `, ${i.vdCount} Vận dụng` : ""}; ${i.desc.replace(/\r?\n/g, " ")})`;
      })
      .join("\n");
    partPrompt = `Bạn là AI Chuyên gia Khảo thí môn ${subject} THCS (GDPT 2018).
Biên soạn PHẦN 2: TRẮC NGHIỆM ĐÚNG - SAI (${tfCount} câu lớn, từ Câu 1 đến Câu ${tfCount}) cho Mã đề ${examCode} môn ${subject} ${grade} (${period}).
Mỗi câu có 4 phát biểu a, b, c, d với ĐÚNG 2 ý true và 2 ý false.
${tfAlloc}
MA TRẬN: ${JSON.stringify(matrix)}
BẢNG ĐẶC TẢ: ${JSON.stringify(specification)}
Xuất JSON duy nhất:
{ "tf": [{ "id": 1, "lesson": "${tfPlan[0]?.content || "Bài ..."}", "question": "...", "statements": [{"id":"a","text":"...","isTrue":true},{"id":"b","text":"...","isTrue":false},{"id":"c","text":"...","isTrue":false},{"id":"d","text":"...","isTrue":true}] }] }`;
  } else if (part === "part3" || part === "shortAnswer") {
    if (!isMath) return { shortAnswer: [] };
    const alloc = saPlan.map((i) => `- Câu ${i.id}: Thuộc "${i.content}" — Mức ${i.level.toUpperCase()}`).join("\n");
    partPrompt = `Bạn là AI Chuyên gia Khảo thí môn ${subject} THCS (GDPT 2018).
Biên soạn PHẦN 3: TRẢ LỜI NGẮN (04 câu, từ Câu 1 đến Câu 4) cho Mã đề ${examCode} môn ${subject} ${grade} (${period}).
${alloc}
MA TRẬN: ${JSON.stringify(matrix)}
Xuất JSON duy nhất:
{ "shortAnswer": [{ "id": 1, "lesson": "${saPlan[0]?.content || "Bài ..."}", "question": "...", "answer": "12", "unit": "cm", "explanation": "..." }] }`;
  } else {
    const isPractice = (examFormat || "").toLowerCase().includes("thực hành");
    const isInformaticsPractice = isPractice && !isMath;
    const alloc = appliedPlan
      .map((i) => `- Câu ${i.id} (1,0đ - ${i.level}): Bắt buộc thuộc "${i.content}" (${i.topic}) — ${i.desc.replace(/\r?\n/g, " ")}`)
      .join("\n");
    const tableAndVisualRules = isInformaticsPractice
      ? `\nHỖ TRỢ BẢNG BIỂU & HÌNH MẪU THỰC HÀNH:
- Nếu câu liên quan đến bảng tính Excel: trả về "practiceTable": { "type": "spreadsheet", "title": "...", "headers": [...], "rows": [[...]], "caption": "..." } (ô cần viết công thức ghi "?"). QUY ƯỚC EXCEL: hệ thống tự kẻ cột A, B, C... và dòng 1, 2, 3...; nếu có "title" thì Dòng 1 là tiêu đề gộp, Dòng 2 là headers, Dòng 3+ là rows (không title thì Dòng 1 là headers, Dòng 2+ là rows). Công thức (VD: =SUM(C3:E3)) phải khớp tọa độ ô!
- Nếu câu liên quan đến kẻ bảng Word: trả về "practiceTable" với "type": "document".
- Nếu câu liên quan đến chèn hình ảnh vào văn bản Word, tờ rơi, PowerPoint, cây thư mục, sơ đồ tư duy/sơ đồ khối: đặt "hasFigure": true, vẽ mã SVG sắc nét trong "figureSvg" (viewBox="0 0 360 200" width="360" height="200", nền trắng) và "figureDescription". QUY TẮC SVG SƠ ĐỒ: LUÔN vẽ tất cả đường nối (<line>, <path>) TRƯỚC (ngay sau <rect> nền trắng), sau đó mới vẽ khung hộp (<rect> có màu nền đặc) và chữ (<text text-anchor="middle" dominant-baseline="central">) đè lên trên để đường nối KHÔNG BAO GIỜ cắt ngang chữ hay đâm vào trong khung hộp!
- Nếu không cần thì đặt "practiceTable": null, "hasFigure": false, "figureSvg": "".`
      : "";
    partPrompt = `Bạn là AI Chuyên gia Khảo thí môn ${subject} THCS (GDPT 2018).
Biên soạn PHẦN B: ${isPractice ? "THỰC HÀNH MÁY TÍNH" : "TỰ LUẬN"} (03 câu, từ Câu 1 đến Câu 3) cho Mã đề ${examCode} môn ${subject} ${grade} (${period}).
${alloc}
QUY TẮC: Nếu câu hỏi có các mục đánh số 1., 2., 3. hoặc a), b), BẮT BUỘC dùng '\\n' xuống dòng trước mỗi mục. Không ghi nhãn '(Lý thuyết)' hay '(Thực hành)' nếu là Tự luận trên giấy. QUY TẮC CHIA ĐIỂM BẮT BUỘC: Trong pointsBreakdown và lời giải, CHỈ dùng các mốc bội số của 0,25 (0,25 / 0,5 / 0,75 / 1...), TUYỆT ĐỐI KHÔNG dùng 0,1; 0,2; 0,3; 0,4; 0,6; 0,7; 0,8; 0,9! Tổng điểm mỗi câu = 1.${tableAndVisualRules}
MA TRẬN: ${JSON.stringify(matrix)}
BẢNG ĐẶC TẢ: ${JSON.stringify(specification)}
Xuất JSON duy nhất:
{ "applied": [{ "id": 1, "lesson": "${appliedPlan[0]?.content || "Bài ..."}", "question": "...", "answer": "...", "pointsBreakdown": [{"criteria":"Ý 1","points":"0,5"},{"criteria":"Ý 2","points":"0,5"}]${isInformaticsPractice ? `, "practiceTable": null, "hasFigure": false, "figureSvg": "", "figureDescription": ""` : ""} }] }`;
  }

  const textbookPrompt = getOfficialTextbookReferencePrompt(subject, String(grade));
  const parts: any[] = [{ text: partPrompt }, { text: textbookPrompt }, ...buildReferenceFileParts(referenceFiles)];

  const parsed = await callGeminiDirectClient({
    userApiKeys,
    parts,
    temperature: 0.3,
    maxOutputTokens: 16384,
    taskComplexity: "high",
    signal
  });

  const cleanQuestionSvg = (q: any) =>
    q && typeof q.figureSvg === "string" && q.figureSvg.includes("<svg")
      ? { ...q, figureSvg: fixDiagramSvg(q.figureSvg) }
      : q;

  if (parsed?.mcq && Array.isArray(parsed.mcq)) {
    parsed.mcq = balanceMcqClient(
      parsed.mcq.slice(0, 12).map((q: any, idx: number) =>
        cleanQuestionSvg({
          ...q,
          lesson: mcqPlan[idx]?.content || q.lesson || "",
          topic: mcqPlan[idx]?.topic || q.topic || "",
          level: mcqPlan[idx]?.level || q.level || ""
        })
      ),
      examCode
    );
  }
  if (parsed?.tf && Array.isArray(parsed.tf)) {
    const targetTf = isMath ? 2 : 4;
    parsed.tf = balanceTfClient(
      parsed.tf.slice(0, targetTf).map((q: any, idx: number) =>
        cleanQuestionSvg({
          ...q,
          lesson: tfPlan[idx]?.content || q.lesson || "",
          topic: tfPlan[idx]?.topic || q.topic || ""
        })
      ),
      examCode
    );
  }
  if (parsed?.shortAnswer && Array.isArray(parsed.shortAnswer)) {
    parsed.shortAnswer = parsed.shortAnswer.slice(0, 4).map((q: any, idx: number) =>
      cleanQuestionSvg({
        ...q,
        id: idx + 1,
        lesson: saPlan[idx]?.content || q.lesson || "",
        topic: saPlan[idx]?.topic || q.topic || "",
        level: saPlan[idx]?.level || q.level || ""
      })
    );
  }
  if (parsed?.applied && Array.isArray(parsed.applied)) {
    parsed.applied = parsed.applied.slice(0, 3).map((q: any, idx: number) =>
      normalizeAppliedQuestionPoints(
        cleanQuestionSvg({
          ...q,
          id: idx + 1,
          lesson: appliedPlan[idx]?.content || q.lesson || "",
          topic: appliedPlan[idx]?.topic || q.topic || "",
          level: appliedPlan[idx]?.level || q.level || ""
        }),
        1.0
      )
    );
  }
  return parsed;
}

export async function regenerateQuestionClientFallback(payload: any, signal?: AbortSignal) {
  const {
    subject = "Tin học",
    grade = "8",
    period = "Giữa học kỳ I",
    examFormat = "Tự luận",
    questionType,
    questionId,
    currentQuestion,
    customInstruction = "",
    referenceFiles,
    selectedLessons,
    userApiKeys
  } = payload;

  const isMath = subject.toLowerCase().trim().includes("toán");
  const isPractice = (examFormat || "").toLowerCase().includes("thực hành");
  const wantsPracticeTableOrFigure =
    questionType === "applied" &&
    !isMath &&
    (isPractice || /bảng tính|excel|bảng biểu|kẻ bảng|chèn hình|chèn ảnh|văn bản|word|powerpoint|trình chiếu|sơ đồ|cây thư mục/i.test(customInstruction || ""));
  const practiceHint = wantsPracticeTableOrFigure
    ? `\nNếu câu yêu cầu lập bảng tính Excel: thêm "practiceTable": {"type":"spreadsheet","title":"...","headers":[...],"rows":[[...]],"caption":"..."} (ô cần lập công thức ghi "?", quy ước: có title thì dòng 1=title, dòng 2=headers, dòng 3+=rows; không title thì dòng 1=headers, dòng 2+=rows). Nếu kẻ bảng Word dùng "type":"document". Nếu chèn hình ảnh vào văn bản/tờ rơi/PowerPoint/sơ đồ: thêm "hasFigure":true, "figureSvg":"<svg viewBox=\\"0 0 360 200\\" width=\\"360\\" height=\\"200\\">...</svg>", "figureDescription":"...".`
    : "";
  const systemPrompt = `Bạn là AI Chuyên gia Khảo thí môn ${subject} THCS (GDPT 2018).
Soạn lại duy nhất Câu ${questionId} (loại: ${questionType}, hình thức: ${examFormat}) cho môn ${subject} ${grade} (${period}).
Câu hiện tại: ${JSON.stringify(currentQuestion || {})}
${customInstruction ? `Yêu cầu của giáo viên: "${customInstruction}"` : ""}
Giữ đúng schema JSON của câu hiện tại (id=${questionId}${isMath ? ", công thức dùng LaTeX giữa $" : ""}). Nếu câu tự luận có các ý 1., 2., 3. hoặc a), b) hãy dùng '\\n' xuống dòng trước mỗi ý. Nếu có pointsBreakdown thì CHỈ dùng các mốc điểm 0,25 / 0,5 / 0,75 / 1... (KHÔNG dùng 0,3; 0,4; 0,2; 0,6...), tổng = 1.${practiceHint} Chỉ trả về JSON thuần túy.`;

  const selectedIds = (selectedLessons || []).map((l: any) => l.id);
  const textbookPrompt =
    selectedIds.length > 0
      ? getFilteredTextbookReferencePrompt(subject, String(grade), selectedIds)
      : getOfficialTextbookReferencePrompt(subject, String(grade));
  const parts: any[] = [{ text: systemPrompt }, { text: textbookPrompt }, ...buildReferenceFileParts(referenceFiles)];

  const parsed = await callGeminiDirectClient({
    userApiKeys,
    parts,
    temperature: 0.25,
    maxOutputTokens: 6144,
    taskComplexity: "high",
    signal
  });
  parsed.id = Number(questionId);
  return questionType === "applied" ? normalizeAppliedQuestionPoints(parsed, 1.0) : parsed;
}

export async function generateStudyGuideClientFallback(payload: any, signal?: AbortSignal) {
  const {
    subject = "Tin học",
    grade = "8",
    period = "Giữa học kỳ I",
    schoolName = "TRƯỜNG THCS TÂN LOAN",
    departmentName = "XÃ HÀM YÊN",
    schoolYear = "2026 - 2027",
    matrix = [],
    currentVariant = null,
    selectedLessons = [],
    mcqCount = 12,
    tfCount = 2,
    shortAnswerCount = 2,
    appliedCount = 3,
    referenceFiles,
    userApiKeys
  } = payload;

  const isTinHoc = subject.toLowerCase().trim() === "tin học";
  const coreMcqs = (currentVariant?.mcq || []).map((q: any, i: number) => ({ ...q, id: i + 1, isExamCore: true }));
  const coreTfs = (currentVariant?.tf || []).map((q: any, i: number) => ({ ...q, id: i + 1, isExamCore: true }));
  const coreSas = (currentVariant?.shortAnswer || []).map((q: any, i: number) => ({ ...q, id: i + 1, isExamCore: true }));
  const coreApplied = (currentVariant?.applied || []).map((q: any, i: number) => ({ ...q, id: i + 1, isExamCore: true }));

  const newMcq = Math.min(12, Math.max(1, mcqCount - coreMcqs.length));
  const newTf = Math.min(3, Math.max(1, tfCount - coreTfs.length));
  const newSa = isTinHoc ? 0 : Math.min(3, Math.max(0, shortAnswerCount - coreSas.length));
  const newApplied = Math.min(3, Math.max(1, appliedCount - coreApplied.length));

  const systemPrompt = `Bạn là Chuyên gia Khảo thí môn ${subject} THCS (GDPT 2018 - Kết nối tri thức).
Biên soạn ĐỀ CƯƠNG ÔN TẬP kiểm tra ${period.toUpperCase()} môn ${subject} Lớp ${grade} (${schoolYear}).
${selectedLessons.length > 0 ? `BÀI HỌC ĐÃ CHỌN:\n${JSON.stringify(selectedLessons)}` : `MA TRẬN:\n${JSON.stringify(matrix)}`}
Soạn thêm: ${newMcq} câu mcq, ${newTf} câu tf${newSa > 0 ? `, ${newSa} câu shortAnswer` : ""}, ${newApplied} câu applied (dùng '\\n' xuống dòng trước mỗi bước 1., 2., 3.; pointsBreakdown CHỈ dùng mốc điểm 0,25 / 0,5 / 0,75 / 1 / 2..., TUYỆT ĐỐI KHÔNG dùng 0,3; 0,4; 0,2; 0,6...).
Xuất DUY NHẤT JSON:
{
  "title": "ĐỀ CƯƠNG ÔN TẬP KIỂM TRA ${period.toUpperCase()}",
  "subject": "${subject}",
  "grade": "${grade}",
  "period": "${period}",
  "schoolName": "${schoolName}",
  "departmentName": "${departmentName}",
  "schoolYear": "${schoolYear}",
  "topics": [{ "topic": "...", "lessonName": "Bài ...", "summaryPoints": ["...", "..."] }],
  "mcq": [{ "id": 1, "question": "...", "options": ["A. ...","B. ...","C. ...","D. ..."], "correctAnswer": "A", "explanation": "...", "isExamCore": false }],
  "tf": [{ "id": 1, "question": "...", "statements": [{"id":"a","text":"...","isTrue":true},{"id":"b","text":"...","isTrue":false},{"id":"c","text":"...","isTrue":true},{"id":"d","text":"...","isTrue":false}], "explanation": "...", "isExamCore": false }],
  "shortAnswer": [],
  "applied": [{ "id": 1, "question": "...", "answer": "...", "pointsBreakdown": [{"criteria":"Ý 1","points":"0,5"},{"criteria":"Ý 2","points":"0,5"}], "isExamCore": false }]
}`;

  const selectedIds = (selectedLessons || []).map((l: any) => l.id);
  const textbookPrompt =
    selectedIds.length > 0
      ? getFilteredTextbookReferencePrompt(subject, String(grade), selectedIds)
      : getOfficialTextbookReferencePrompt(subject, String(grade));
  const parts: any[] = [{ text: systemPrompt }, { text: textbookPrompt }, ...buildReferenceFileParts(referenceFiles)];

  const parsed = await callGeminiDirectClient({
    userApiKeys,
    parts,
    temperature: 0.3,
    maxOutputTokens: 12288,
    taskComplexity: "balanced",
    signal
  });

  const mergedMcq = [...coreMcqs, ...(Array.isArray(parsed?.mcq) ? parsed.mcq : [])].map((q, i) => ({ ...q, id: i + 1 }));
  const mergedTf = [...coreTfs, ...(Array.isArray(parsed?.tf) ? parsed.tf : [])].map((q, i) => ({ ...q, id: i + 1 }));
  const mergedSa = isTinHoc
    ? []
    : [...coreSas, ...(Array.isArray(parsed?.shortAnswer) ? parsed.shortAnswer : [])].map((q, i) => ({ ...q, id: i + 1 }));
  const mergedApplied = [...coreApplied, ...(Array.isArray(parsed?.applied) ? parsed.applied : [])].map((q, i) =>
    normalizeAppliedQuestionPoints({
      ...q,
      id: i + 1
    })
  );

  return {
    ...parsed,
    subject,
    grade: String(grade),
    period,
    schoolName,
    departmentName,
    schoolYear,
    title: parsed?.title || `ĐỀ CƯƠNG ÔN TẬP KIỂM TRA ${period.toUpperCase()}`,
    mcq: balanceMcqClient(mergedMcq, "DECUONG"),
    tf: mergedTf,
    shortAnswer: mergedSa,
    applied: mergedApplied
  };
}
