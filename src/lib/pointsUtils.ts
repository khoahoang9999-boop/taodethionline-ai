export interface PointsBreakdownItem {
  criteria: string;
  points: string;
}

/**
 * Parses a numeric point value from strings like "0.3", "0,4 điểm", "1,25đ", 0.5, etc.
 */
export function parsePointsValue(value: string | number | null | undefined): number {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : 0;
  }
  if (typeof value !== "string") return 0;
  const cleaned = value.trim().replace(/,/g, ".");
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

/**
 * Formats a point value strictly in Vietnamese notation without trailing zeroes:
 * e.g. 0.25 -> "0,25", 0.5 -> "0,5", 0.75 -> "0,75", 1.0 -> "1", 1.5 -> "1,5", 2.0 -> "2".
 */
export function formatQuarterPoints(value: number): string {
  const quarters = Math.round(value * 4);
  const snapped = quarters / 4;
  if (Number.isInteger(snapped)) {
    return String(snapped);
  }
  const fixed = snapped % 0.5 === 0 ? snapped.toFixed(1) : snapped.toFixed(2);
  return fixed.replace(".", ",");
}

/**
 * Checks whether a numeric value is strictly a positive multiple of 0.25 (quarter-point).
 */
export function isValidQuarterPoint(value: number): boolean {
  if (!Number.isFinite(value) || value < 0.25 - 1e-6) return false;
  return Math.abs(value * 4 - Math.round(value * 4)) < 1e-4;
}

/**
 * Infers a clean quarter-point total for flexible questions (e.g. Study Guide exercises),
 * preserving totals like 1,0đ, 1,5đ, 2,0đ while snapping messy sums (e.g. 0.9 or 1.1) to 1.0.
 */
export function inferTargetQuarterTotal(
  breakdown: Array<{ criteria?: string; points?: string | number }> | undefined | null,
  defaultTotal: number = 1.0
): number {
  if (!Array.isArray(breakdown) || breakdown.length === 0) return defaultTotal;
  const rawSum = breakdown.reduce((acc, item) => acc + parsePointsValue(item?.points), 0);
  if (rawSum <= 0) return defaultTotal;
  // Snap close to 0.5 increments if near integer/half-point (e.g. 0.9 -> 1, 1.9 -> 2), else nearest 0.25
  const nearestHalf = Math.round(rawSum * 2) / 2;
  if (nearestHalf >= 0.5 && Math.abs(rawSum - nearestHalf) <= 0.16) {
    return nearestHalf;
  }
  const nearestQuarter = Math.round(rawSum * 4) / 4;
  return Math.max(0.25, nearestQuarter);
}

/**
 * Normalizes a question's pointsBreakdown so EVERY single row uses valid 0,25-step points
 * (0,25 / 0,5 / 0,75 / 1 / 1,25 / 1,5 / 1,75 / 2...) — NEVER 0,1 / 0,2 / 0,3 / 0,4 / 0,6 / 0,7 / 0,8 / 0,9 —
 * and the sum EXACTLY equals `targetTotal`.
 *
 * When there are more criteria rows than available 0,25 slots (e.g. 5 rows for a 1,0đ question),
 * merges the smallest adjacent pair(s) so no grading criterion is lost.
 */
export function normalizePointsBreakdown(
  breakdown: Array<{ criteria?: string; points?: string | number }> | undefined | null,
  targetTotal: number = 1.0
): PointsBreakdownItem[] {
  if (!Array.isArray(breakdown) || breakdown.length === 0) return [];

  const targetQuarters = Math.max(1, Math.round(targetTotal * 4));
  let items = breakdown
    .map((item) => ({
      criteria: String(item?.criteria ?? "").trim(),
      weight: parsePointsValue(item?.points)
    }))
    .filter((item) => item.criteria.length > 0 || item.weight > 0);

  if (items.length === 0) return [];

  // Fallback equal weight if all weights are 0 / missing
  if (items.every((item) => item.weight <= 0)) {
    items = items.map((item) => ({ ...item, weight: 1 }));
  }

  // Merge smallest adjacent pair while item count exceeds the max number of 0,25 slots
  while (items.length > targetQuarters && items.length > 1) {
    let bestIdx = 0;
    let bestCombined = Infinity;
    for (let i = 0; i < items.length - 1; i++) {
      const combined = items[i].weight + items[i + 1].weight;
      if (combined < bestCombined) {
        bestCombined = combined;
        bestIdx = i;
      }
    }
    const left = items[bestIdx];
    const right = items[bestIdx + 1];
    const mergedCriteria = [left.criteria, right.criteria].filter(Boolean).join("; ");
    items.splice(bestIdx, 2, {
      criteria: mergedCriteria,
      weight: left.weight + right.weight
    });
  }

  // Fast path: already valid quarter-points summing exactly to targetTotal
  const totalRaw = items.reduce((s, x) => s + x.weight, 0);
  const alreadyValid =
    items.every((x) => isValidQuarterPoint(x.weight)) &&
    Math.abs(totalRaw - targetQuarters / 4) < 1e-4;

  if (alreadyValid) {
    return items.map((item) => ({
      criteria: sanitizeInlineNonQuarterPoints(item.criteria),
      points: formatQuarterPoints(item.weight)
    }));
  }

  // Exact Largest Remainder Method in integer quarter-points (each row >= 1 quarter = 0,25đ)
  const weights = items.map((x) => (x.weight > 0 ? x.weight : 0.001));
  const weightSum = weights.reduce((s, w) => s + w, 0);

  const exactQuarters = weights.map((w) => (w / weightSum) * targetQuarters);
  const assigned = exactQuarters.map((q) => Math.max(1, Math.floor(q)));
  let diff = targetQuarters - assigned.reduce((s, q) => s + q, 0);

  if (diff > 0) {
    const order = exactQuarters
      .map((q, idx) => ({ idx, rem: q - Math.floor(q), raw: weights[idx] }))
      .sort((a, b) => (Math.abs(b.rem - a.rem) > 1e-6 ? b.rem - a.rem : b.raw - a.raw));
    for (let k = 0; k < diff; k++) {
      assigned[order[k % order.length].idx] += 1;
    }
  } else if (diff < 0) {
    // Only possible when floor clamping to >= 1 pushed sum above targetQuarters
    let toRemove = -diff;
    while (toRemove > 0) {
      const candidates = assigned
        .map((q, idx) => ({ idx, q, overage: q - exactQuarters[idx] }))
        .filter((c) => c.q > 1)
        .sort((a, b) => b.overage - a.overage);
      if (candidates.length === 0) break;
      assigned[candidates[0].idx] -= 1;
      toRemove--;
    }
  }

  return items.map((item, idx) => ({
    criteria: sanitizeInlineNonQuarterPoints(item.criteria),
    points: formatQuarterPoints(assigned[idx] / 4)
  }));
}

/**
 * Replaces stray non-quarter-point inline labels like "(0,3 điểm)" or "(0.4đ)" inside
 * applied question text / criteria with the closest valid 0,25-step value ("0,25", "0,5", "0,75", "1"...).
 * Ignores Part II True/False grading text ("1 ý: 0,1đ").
 */
export function sanitizeInlineNonQuarterPoints(text: string): string {
  if (!text || typeof text !== "string") return text;
  if (/1\s*ý\s*[:\-]?\s*0[.,]1/i.test(text)) return text;

  return text.replace(
    /(\b\d+[.,]\d{1,2})(\s*(?:điểm|đ))(?=$|[^a-zA-ZÀ-ỹ])/gi,
    (fullMatch, numStr: string, suffix: string) => {
      const val = parseFloat(numStr.replace(",", "."));
      if (!Number.isFinite(val) || val <= 0) return fullMatch;
      if (isValidQuarterPoint(val)) {
        return `${formatQuarterPoints(val)}${suffix}`;
      }
      const snapped = Math.max(0.25, Math.round(val * 4) / 4);
      return `${formatQuarterPoints(snapped)}${suffix}`;
    }
  );
}

/**
 * Ensures an applied question has strictly normalized quarter-point breakdown (and clean inline point labels).
 */
export function normalizeAppliedQuestionPoints<T extends { answer?: string; pointsBreakdown?: any[] }>(
  question: T,
  fixedTargetTotal?: number
): T {
  if (!question || typeof question !== "object") return question;
  const targetTotal =
    fixedTargetTotal !== undefined
      ? fixedTargetTotal
      : inferTargetQuarterTotal(question.pointsBreakdown, 1.0);
  const normalizedBreakdown =
    Array.isArray(question.pointsBreakdown) && question.pointsBreakdown.length > 0
      ? normalizePointsBreakdown(question.pointsBreakdown, targetTotal)
      : question.pointsBreakdown;
  return {
    ...question,
    ...(typeof question.answer === "string"
      ? { answer: sanitizeInlineNonQuarterPoints(question.answer) }
      : {}),
    ...(normalizedBreakdown ? { pointsBreakdown: normalizedBreakdown } : {})
  };
}
