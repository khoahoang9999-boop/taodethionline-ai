/**
 * Utilities for formatting and parsing the Vietnamese Exam Creation / Signing Date
 * line (e.g. "Hàm Yên, ngày 19 tháng 12 năm 2026").
 */

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseExamDateLocation(raw?: string): { location: string; isoDate: string } {
  const text = String(raw || "").trim();
  if (!text) {
    return { location: "Hàm Yên", isoDate: "" };
  }

  // Match "Hàm Yên, ngày 19 tháng 12 năm 2026" or "Ngày 19 tháng 12 năm 2026"
  const fullMatch = text.match(
    /^(?:(.*?)[,\s]+)?ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})\s*$/i
  );
  if (fullMatch) {
    const location = (fullMatch[1] || "").replace(/,\s*$/, "").trim();
    const day = String(Number(fullMatch[2])).padStart(2, "0");
    const month = String(Number(fullMatch[3])).padStart(2, "0");
    const year = fullMatch[4];
    return { location, isoDate: `${year}-${month}-${day}` };
  }

  // Match placeholder like "Hàm Yên, ngày ... tháng ... năm ..."
  const placeholderMatch = text.match(/^(.*?)[,\s]+ngày\s*\.+/i);
  if (placeholderMatch) {
    return { location: placeholderMatch[1].replace(/,\s*$/, "").trim(), isoDate: "" };
  }

  return { location: text, isoDate: "" };
}

export function buildExamDateLocation(location: string, isoDate: string): string {
  const cleanLoc = String(location || "").replace(/,\s*$/, "").trim();
  const isoMatch = String(isoDate || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    if (cleanLoc) {
      return `${cleanLoc}, ngày ${day} tháng ${month} năm ${year}`;
    }
    return `Ngày ${day} tháng ${month} năm ${year}`;
  }

  if (cleanLoc) {
    return `${cleanLoc}, ngày ... tháng ... năm ...`;
  }
  return "Ngày ... tháng ... năm ...";
}

export function getDefaultExamDateLocation(): string {
  return buildExamDateLocation("Hàm Yên", getTodayIsoDate());
}
