/**
 * Utility functions for matrix calculations, exact 30%/70% point-to-percentage
 * synchronization, whole-question True/False block allocation, and percentage normalization.
 */

export interface MatrixRowLike {
  topic: string;
  content: string;
  periods?: number;
  percentage?: number;
  halfGroup?: "firstHalf" | "secondHalf" | string;
  mcq_nb?: number;
  mcq_th?: number;
  mcq_vd?: number;
  tf_nb?: number;
  tf_th?: number;
  tf_vd?: number;
  sa_nb?: number;
  sa_th?: number;
  sa_vd?: number;
  tl_nb?: number;
  tl_th?: number;
  tl_vd?: number;
  total_nb?: number;
  total_th?: number;
  total_vd?: number;
  totalPoints?: number;
  [key: string]: any;
}

export interface NormalizeMatrixOptions {
  subject?: string;
  grade?: string;
  period?: string;
  isTin6GK1?: boolean;
}

/**
 * Calculates balanced percentages for matrix rows based on `periods`
 * using the Largest Remainder Method (Hamilton/Hare-Niemeyer method).
 * Guarantees that the sum of percentages equals EXACTLY targetTotal (100.0% or 30.0%/70.0%).
 */
export function calculateBalancedPercentages(periodsList: number[], targetTotal: number = 100): number[] {
  if (!periodsList || periodsList.length === 0) return [];

  const totalPeriods = periodsList.reduce((a, b) => a + (Number(b) || 0), 0);
  if (totalPeriods <= 0) {
    const avg = Number((targetTotal / periodsList.length).toFixed(2));
    return periodsList.map(() => avg);
  }

  const scale = 100;
  const scaledTarget = Math.round(targetTotal * scale);

  const exactFloats = periodsList.map((p) => ((Number(p) || 0) / totalPeriods) * scaledTarget);
  const baseIntegers = exactFloats.map((f) => Math.floor(f));
  const currentSum = baseIntegers.reduce((a, b) => a + b, 0);

  const remainder = Math.round(scaledTarget - currentSum);

  const remainders = exactFloats
    .map((f, idx) => ({
      idx,
      rem: f - baseIntegers[idx],
    }))
    .sort((a, b) => b.rem - a.rem);

  const result = [...baseIntegers];
  for (let i = 0; i < remainder; i++) {
    const item = remainders[i % remainders.length];
    result[item.idx] += 1;
  }

  return result.map((val) => Number((val / scale).toFixed(2)));
}

/**
 * Apportions `totalUnits` integer units proportionally to `weights` using the
 * Hamilton Largest Remainder Method.
 * If `minPerRow > 0` and `weights.length * minPerRow <= totalUnits`, guarantees
 * every row receives at least `minPerRow` units (never 0) by borrowing from the
 * most over-allocated rows.
 */
export function allocateUnitsHamilton(
  weights: number[],
  totalUnits: number,
  minPerRow: number = 0
): number[] {
  const n = weights.length;
  if (n === 0 || totalUnits <= 0) return new Array(n).fill(0);

  const safeWeights = weights.map((w) => Math.max(0, Number(w) || 0));
  const sumW = safeWeights.reduce((a, b) => a + b, 0);
  const effectiveWeights = sumW > 0 ? safeWeights : new Array(n).fill(1);
  const totalW = effectiveWeights.reduce((a, b) => a + b, 0);

  const exact = effectiveWeights.map((w) => (w / totalW) * totalUnits);
  const res = exact.map((v) => Math.floor(v));
  const diff = totalUnits - res.reduce((a, b) => a + b, 0);

  const remainders = exact
    .map((v, idx) => ({ idx, rem: v - res[idx], weight: effectiveWeights[idx] }))
    .sort((a, b) => (b.rem !== a.rem ? b.rem - a.rem : b.weight - a.weight));

  for (let i = 0; i < diff; i++) {
    res[remainders[i % n].idx] += 1;
  }

  if (minPerRow > 0 && n * minPerRow <= totalUnits) {
    for (let i = 0; i < n; i++) {
      while (res[i] < minPerRow) {
        let donorIdx = -1;
        let bestOver = -Infinity;
        for (let j = 0; j < n; j++) {
          if (j === i || res[j] <= minPerRow) continue;
          const over = res[j] - exact[j];
          if (over > bestOver) {
            bestOver = over;
            donorIdx = j;
          }
        }
        if (donorIdx === -1) break;
        res[donorIdx] -= 1;
        res[i] += 1;
      }
    }
  }

  return res;
}

/**
 * Helper to detect standard Tin học curriculum halfGroup boundary when a row
 * does not explicitly carry `halfGroup`.
 * Matches GDPT 2018 (Kết nối tri thức) Tin học 6, 7, 8, 9 for HK I & HK II.
 */
function inferTinHocHalfGroup(
  row: MatrixRowLike,
  grade?: string,
  period?: string
): "firstHalf" | "secondHalf" | null {
  const g = String(grade || "").trim();
  const p = String(period || "").toLowerCase();
  const isHk2 = p.includes("ii") || p.includes("2");

  const contentStr = String(row.content || "").toLowerCase();
  const topicStr = String(row.topic || "").toLowerCase();
  const lessonMatch = contentStr.match(/bài\s*(\d+)/i);
  const lessonNum = lessonMatch ? Number(lessonMatch[1]) : NaN;

  if (!isNaN(lessonNum)) {
    if (!isHk2) {
      // HK I standard cutoffs:
      // Tin 6: Bài 1-5 (firstHalf) | Bài 6-9 (secondHalf)
      // Tin 7: Bài 1-5 (firstHalf) | Bài 6-9 (secondHalf)
      // Tin 8: Bài 1-4 (firstHalf) | Bài 5-9a (secondHalf)
      // Tin 9: Bài 1-4 (firstHalf) | Bài 5-8 (secondHalf)
      if (g === "6" || g === "7") {
        return lessonNum <= 5 ? "firstHalf" : "secondHalf";
      }
      if (g === "8" || g === "9") {
        return lessonNum <= 4 ? "firstHalf" : "secondHalf";
      }
    } else {
      // HK II standard cutoffs:
      // Tin 6: Bài 10-13 (firstHalf) | Bài 14-17 (secondHalf)
      // Tin 7: Bài 10-13 (firstHalf) | Bài 14-16 (secondHalf)
      // Tin 8: Bài 10-13 (firstHalf) | Bài 14-16 (secondHalf)
      // Tin 9: Bài 9-13 (firstHalf) | Bài 14-17 (secondHalf)
      if (g === "6" || g === "7" || g === "8" || g === "9") {
        return lessonNum <= 13 ? "firstHalf" : "secondHalf";
      }
    }
  }

  // Topic-level fallback when lesson number is absent
  if (!isHk2) {
    if (g === "6") {
      if (/chủ đề\s*[12]\b/.test(topicStr)) return "firstHalf";
      if (/chủ đề\s*[3-9]\b/.test(topicStr)) return "secondHalf";
    } else if (g === "7" || g === "8" || g === "9") {
      if (/chủ đề\s*[123]\b/.test(topicStr)) return "firstHalf";
      if (/chủ đề\s*[4-9]\b/.test(topicStr)) return "secondHalf";
    }
  }

  return null;
}

/**
 * Guarantees strictly contiguous First Half (30%) and Second Half (70%) row index ranges
 * for Final Exams so HTML/DOCX rowSpan merges NEVER overlap or shift columns.
 */
export function partitionFinalExamHalves<T extends MatrixRowLike>(
  matrix: T[],
  isFinalExam: boolean,
  options?: NormalizeMatrixOptions
): { firstHalfIndices: number[]; secondHalfIndices: number[] } {
  if (!isFinalExam || !Array.isArray(matrix) || matrix.length <= 1) {
    return { firstHalfIndices: [], secondHalfIndices: [] };
  }

  let splitIdx = -1;
  const firstSecondHalfIdx = matrix.findIndex((r) => r.halfGroup === "secondHalf");
  if (firstSecondHalfIdx > 0 && firstSecondHalfIdx < matrix.length) {
    splitIdx = firstSecondHalfIdx;
  }

  const isExplicitMath = Boolean(options?.subject?.toLowerCase().trim().includes("toán"));

  // Try curriculum-aware Tin học inference before generic topic heuristic
  if ((splitIdx <= 0 || splitIdx >= matrix.length) && !isExplicitMath && options?.grade) {
    for (let i = 1; i < matrix.length; i++) {
      if (inferTinHocHalfGroup(matrix[i], options.grade, options.period) === "secondHalf") {
        splitIdx = i;
        break;
      }
    }
  }

  if (splitIdx <= 0 || splitIdx >= matrix.length) {
    let accPoints = 0;
    const isTin6 = !isExplicitMath && String(options?.grade || "").trim() === "6";
    for (let i = 0; i < matrix.length; i++) {
      const topicStr = String(matrix[i].topic || "");
      const isLaterTopic = isTin6
        ? /chủ đề\s*([3-9]|[1-9][0-9])/i.test(topicStr)
        : /chủ đề\s*([4-9]|[1-9][0-9])|chương\s*(iv|v|vi|[4-9])/i.test(topicStr);
      if (i > 0 && isLaterTopic) {
        splitIdx = i;
        break;
      }
      accPoints += Number(matrix[i].totalPoints) || 0;
      if (accPoints >= 3.25 && i > 0) {
        splitIdx = i;
        break;
      }
    }
  }

  if (splitIdx <= 0 || splitIdx >= matrix.length) {
    splitIdx = Math.max(1, Math.min(matrix.length - 1, Math.floor(matrix.length * 0.5)));
  }

  const firstHalfIndices: number[] = [];
  const secondHalfIndices: number[] = [];
  for (let i = 0; i < matrix.length; i++) {
    if (i < splitIdx) firstHalfIndices.push(i);
    else secondHalfIndices.push(i);
  }

  return { firstHalfIndices, secondHalfIndices };
}

/**
 * Allocates `tlCount` (4q each), `tfCount` whole True/False questions (4q each = 2 NB + 2 TH),
 * and `mcqCount` MCQ questions (1q each) across a subset of rows `indices` so that:
 * 1. Sum of quarters across `indices` === EXACTLY `tlCount*4 + tfCount*4 + mcqCount` (i.e. 12q = 3.00đ or 28q = 7.00đ).
 * 2. Every row in `indices` gets >= 1 quarter (never 0 points) whenever total discrete items >= indices.length.
 * 3. Every row's total points aligns as closely as mathematically possible with its `periods` proportion.
 * 4. Every TF question is an integer block of 4 statements (tf_nb=2, tf_th=2) on ONE specific lesson row,
 *    so the actual generated exam paper matches the matrix's 30%/70% point split 100% identically!
 */
function allocateTinHocGroupBlocks(
  indices: number[],
  periods: number[],
  tlCount: number,
  tfCount: number,
  mcqCount: number,
  aiTlPref: number[],
  aiTfPref: number[],
  tlAllowedSubset?: Set<number>
): { tlByRow: Map<number, number>; tfBlocksByRow: Map<number, number>; mcqByRow: Map<number, number> } {
  const k = indices.length;
  const tlByRow = new Map<number, number>();
  const tfBlocksByRow = new Map<number, number>();
  const mcqByRow = new Map<number, number>();
  indices.forEach((idx) => {
    tlByRow.set(idx, 0);
    tfBlocksByRow.set(idx, 0);
    mcqByRow.set(idx, 0);
  });
  if (k === 0) return { tlByRow, tfBlocksByRow, mcqByRow };

  const totalQuarters = tlCount * 4 + tfCount * 4 + mcqCount;
  const groupPeriods = indices.map((i) => Math.max(0.5, Number(periods[i]) || 2));
  const sumPeriods = groupPeriods.reduce((a, b) => a + b, 0);
  const idealQuarters = new Map<number, number>();
  indices.forEach((idx, pos) => {
    idealQuarters.set(idx, (groupPeriods[pos] / sumPeriods) * totalQuarters);
  });

  // Track assigned quarters per row
  const assignedQ = new Map<number, number>();
  indices.forEach((idx) => assignedQ.set(idx, 0));

  // Deficit helper: how many more quarters this row still wants to reach its ideal proportional weight
  const getDeficit = (idx: number) => (idealQuarters.get(idx) || 0) - (assignedQ.get(idx) || 0);

  // Reserve enough single-unit slots so every lesson in this group gets >= 1 item (never 0 points)
  const totalDiscreteItems = tlCount + tfCount + mcqCount;
  const canCoverAll = totalDiscreteItems >= k;

  // Step 1: Place `tlCount` Vận dụng (4q each) blocks
  const tlPool =
    tlAllowedSubset && indices.some((i) => tlAllowedSubset.has(i))
      ? indices.filter((i) => tlAllowedSubset.has(i))
      : indices;

  for (let c = 0; c < tlCount; c++) {
    const candidates = [...tlPool].sort((a, b) => {
      // Spread VD across distinct lessons first
      const aHasTl = (tlByRow.get(a) || 0) > 0 ? 1 : 0;
      const bHasTl = (tlByRow.get(b) || 0) > 0 ? 1 : 0;
      if (aHasTl !== bHasTl) return aHasTl - bHasTl;
      // Prefer highest deficit (closest to proportional target)
      const defDiff = getDeficit(b) - getDeficit(a);
      if (Math.abs(defDiff) > 0.35) return defDiff;
      // Tie-break by AI preference
      const aiDiff = (aiTlPref[b] > (tlByRow.get(b) || 0) ? 1 : 0) - (aiTlPref[a] > (tlByRow.get(a) || 0) ? 1 : 0);
      if (aiDiff !== 0) return aiDiff;
      return periods[b] - periods[a];
    });
    const pick = candidates[0];
    if (pick === undefined) break;
    tlByRow.set(pick, (tlByRow.get(pick) || 0) + 1);
    assignedQ.set(pick, (assignedQ.get(pick) || 0) + 4);
  }

  // Step 2: Place `tfCount` whole True/False (4q each = 2 NB + 2 TH) blocks
  for (let c = 0; c < tfCount; c++) {
    const emptyRowsCount = indices.filter((i) => (assignedQ.get(i) || 0) === 0).length;
    const itemsLeftAfterThis = tfCount - 1 - c + mcqCount;
    const mustPickEmpty = canCoverAll && emptyRowsCount > itemsLeftAfterThis;

    const pool = mustPickEmpty ? indices.filter((i) => (assignedQ.get(i) || 0) === 0) : indices;
    const candidates = [...pool].sort((a, b) => {
      // Prefer highest deficit so row total points stay tightly proportional to periods
      const defDiff = getDeficit(b) - getDeficit(a);
      if (Math.abs(defDiff) > 0.35) return defDiff;
      // Spread TF blocks across distinct lessons when deficits are close
      const aHasTf = (tfBlocksByRow.get(a) || 0) > 0 ? 1 : 0;
      const bHasTf = (tfBlocksByRow.get(b) || 0) > 0 ? 1 : 0;
      if (aHasTf !== bHasTf) return aHasTf - bHasTf;
      // Prefer rows AI had TF on
      const aiDiff = (aiTfPref[b] > (tfBlocksByRow.get(b) || 0) * 4 ? 1 : 0) - (aiTfPref[a] > (tfBlocksByRow.get(a) || 0) * 4 ? 1 : 0);
      if (aiDiff !== 0) return aiDiff;
      return periods[b] - periods[a];
    });
    const pick = candidates[0];
    if (pick === undefined) break;
    tfBlocksByRow.set(pick, (tfBlocksByRow.get(pick) || 0) + 1);
    assignedQ.set(pick, (assignedQ.get(pick) || 0) + 4);
  }

  // Step 3: Place `mcqCount` MCQ questions (1q each)
  // First guarantee every still-empty row in `indices` gets at least 1 MCQ
  let remainingMcq = mcqCount;
  if (canCoverAll) {
    const emptyRows = indices
      .filter((i) => (assignedQ.get(i) || 0) === 0)
      .sort((a, b) => getDeficit(b) - getDeficit(a));
    for (const idx of emptyRows) {
      if (remainingMcq <= 0) break;
      mcqByRow.set(idx, (mcqByRow.get(idx) || 0) + 1);
      assignedQ.set(idx, (assignedQ.get(idx) || 0) + 1);
      remainingMcq -= 1;
    }
  }

  // Place remaining MCQs one by one on the row with the largest deficit to minimize total error vs idealQuarters
  for (let c = 0; c < remainingMcq; c++) {
    const candidates = [...indices].sort((a, b) => {
      const defDiff = getDeficit(b) - getDeficit(a);
      if (Math.abs(defDiff) > 1e-6) return defDiff;
      return periods[b] - periods[a];
    });
    const pick = candidates[0];
    if (pick === undefined) break;
    mcqByRow.set(pick, (mcqByRow.get(pick) || 0) + 1);
    assignedQ.set(pick, (assignedQ.get(pick) || 0) + 1);
  }

  return { tlByRow, tfBlocksByRow, mcqByRow };
}

/**
 * Balances Informatics (Tin học) matrix question counts with MATHEMATICAL EXACTNESS:
 * - Total MCQ NB = 8 (2.00đ), MCQ TH = 4 (1.00đ) -> 3.00đ
 * - Total TF NB = 8 (2.00đ), TF TH = 8 (2.00đ) -> 4.00đ (4 whole 1.00đ TF questions, each = 2 NB + 2 TH on 1 lesson)
 * - Total TL/TH VD = 3 (3.00đ)
 * - Grand total = 16 NB (4.00đ, 40%) + 12 TH (3.00đ, 30%) + 3 VD (3.00đ, 30%) = 10.00đ (40 quarter-points)
 * - For Final Exams (isFinalExam = true):
 *   + First Half (30%): sum(totalPoints) === 3.00đ (EXACT 12 quarter-points)
 *   + Second Half (70%): sum(totalPoints) === 7.00đ (EXACT 28 quarter-points)
 * - Every lesson row gets >= 0.25đ (never 0) and points strictly proportional to its `periods` / `% Thời lượng`.
 */
export function balanceTinHocMatrixRows<T extends MatrixRowLike>(
  rows: T[],
  isFinalExam: boolean,
  options?: NormalizeMatrixOptions
): T[] {
  const n = rows.length;
  if (n === 0) return rows;

  const isTin6GK1 = Boolean(options?.isTin6GK1);
  const periods = rows.map((r) => Math.max(0.5, Number(r.periods) || 2));

  // Identify halves if final exam
  const { firstHalfIndices, secondHalfIndices } = isFinalExam
    ? partitionFinalExamHalves(rows, true, options)
    : { firstHalfIndices: [] as number[], secondHalfIndices: [] as number[] };
  const hasTwoHalves = isFinalExam && firstHalfIndices.length > 0 && secondHalfIndices.length > 0;

  // Read existing AI counts as preference hints
  const curMcqNb = rows.map((r) => Math.max(0, Math.round(Number(r.mcq_nb) || 0)));
  const curMcqTh = rows.map((r) => Math.max(0, Math.round(Number(r.mcq_th) || 0)));
  const curTfNb = rows.map((r) => Math.max(0, Math.round(Number(r.tf_nb) || 0)));
  const curTfTh = rows.map((r) => Math.max(0, Math.round(Number(r.tf_th) || 0)));
  const curTlVd = rows.map((r) => Math.max(0, Math.round(Number(r.tl_vd) || 0)));

  const sumArr = (a: number[]) => a.reduce((s, v) => s + v, 0);
  const curRowQuarters = rows.map(
    (_, i) => curMcqNb[i] + curMcqTh[i] + curTfNb[i] + curTfTh[i] + curTlVd[i] * 4
  );

  // Target quarter-points for proportionality verification
  const targetQuarters = new Array<number>(n).fill(0);
  if (hasTwoHalves) {
    const firstQ = allocateUnitsHamilton(firstHalfIndices.map((i) => periods[i]), 12, 1);
    const secondQ = allocateUnitsHamilton(secondHalfIndices.map((i) => periods[i]), 28, 1);
    firstHalfIndices.forEach((rowIdx, k) => { targetQuarters[rowIdx] = firstQ[k]; });
    secondHalfIndices.forEach((rowIdx, k) => { targetQuarters[rowIdx] = secondQ[k]; });
  } else {
    const allQ = allocateUnitsHamilton(periods, 40, 1);
    for (let i = 0; i < n; i++) targetQuarters[i] = allQ[i];
  }

  // Keep existing counts ONLY if they ALREADY satisfy:
  // 1) Exact totals (8/4/8/8/3)
  // 2) Zero empty rows
  // 3) Exact 3.00đ / 7.00đ half split
  // 4) Whole TF blocks per row (each TF block = 2 NB + 2 TH = 4 lệnh hỏi = 1.00đ so actual exam questions match 1-to-1!)
  // 5) Tin 6 GK1 constraint & proportionality
  const totalsMatch =
    sumArr(curMcqNb) === 8 &&
    sumArr(curMcqTh) === 4 &&
    sumArr(curTfNb) === 8 &&
    sumArr(curTfTh) === 8 &&
    sumArr(curTlVd) === 3;
  const noZeroRow = n > 19 || curRowQuarters.every((q) => q >= 1);
  const halvesMatch =
    !hasTwoHalves ||
    (firstHalfIndices.reduce((s, i) => s + curRowQuarters[i], 0) === 12 &&
      secondHalfIndices.reduce((s, i) => s + curRowQuarters[i], 0) === 28);
  const wholeTfBlocksOk = rows.every(
    (_, i) => curTfNb[i] === curTfTh[i] && curTfNb[i] % 2 === 0
  );
  const tin6ConstraintOk =
    !isTin6GK1 ||
    rows.every(
      (r, i) => !(String(r.topic || "").toLowerCase().includes("chủ đề 2") && curTlVd[i] > 0)
    );
  const proportionalOk = curRowQuarters.every((q, i) => Math.abs(q - targetQuarters[i]) <= 3);

  if (totalsMatch && noZeroRow && halvesMatch && wholeTfBlocksOk && tin6ConstraintOk && proportionalOk) {
    return rows.map((r, i) => {
      const total_nb = curMcqNb[i] + curTfNb[i];
      const total_th = curMcqTh[i] + curTfTh[i];
      const total_vd = curTlVd[i];
      const totalPoints = Number(((total_nb + total_th) * 0.25 + total_vd * 1.0).toFixed(2));
      const resolvedHalfGroup = hasTwoHalves
        ? secondHalfIndices.includes(i)
          ? "secondHalf"
          : "firstHalf"
        : r.halfGroup;
      return {
        ...r,
        halfGroup: resolvedHalfGroup,
        mcq_nb: curMcqNb[i],
        mcq_th: curMcqTh[i],
        mcq_vd: 0,
        tf_nb: curTfNb[i],
        tf_th: curTfTh[i],
        tf_vd: 0,
        tl_nb: 0,
        tl_th: 0,
        tl_vd: curTlVd[i],
        total_nb,
        total_th,
        total_vd,
        totalPoints,
      };
    });
  }

  // Deterministic whole-block allocation guaranteeing:
  // - Exact 3.00đ (firstHalf) / 7.00đ (secondHalf) for all final exams (Tin 6, 7, 8, 9)
  // - Whole 1.00đ TF questions (tf_nb=2, tf_th=2) per lesson -> 100% 1-to-1 sync with actual exam questions
  // - Exact 8 MCQ NB, 4 MCQ TH, 8 TF NB, 8 TF TH, 3 TL VD
  const aiTfTotals = rows.map((_, i) => curTfNb[i] + curTfTh[i]);
  const tlVd = new Array<number>(n).fill(0);
  const tfBlocks = new Array<number>(n).fill(0);
  const mcqTotal = new Array<number>(n).fill(0);

  if (hasTwoHalves) {
    const n1 = firstHalfIndices.length;
    const n2 = secondHalfIndices.length;

    // Pick tfInFirst ∈ {1, 2, 0, 3} so BOTH halves ALWAYS have enough discrete question items
    // to give EVERY single lesson >= 1 question (zero empty rows!) while keeping EXACT 3.00đ / 7.00đ:
    //   firstHalf  = 4*tfInFirst + (12 - 4*tfInFirst) = 12 quarters = 3.00đ (30%) | items1 = 12 - 3*tfInFirst
    //   secondHalf = 3*4 + 4*(4 - tfInFirst) + 4*tfInFirst = 28 quarters = 7.00đ (70%) | items2 = 7 + 3*tfInFirst
    const preferredOrder = [1, 2, 0, 3];
    let tfInFirst = preferredOrder.find((tf1) => {
      const items1 = 12 - 3 * tf1;
      const items2 = 7 + 3 * tf1;
      return items1 >= n1 && items2 >= n2;
    });
    if (tfInFirst === undefined) {
      // Fallback: pick option that maximizes total covered lessons across both halves
      tfInFirst = preferredOrder.reduce((best, tf1) => {
        const covBest = Math.min(n1, 12 - 3 * best) + Math.min(n2, 7 + 3 * best);
        const covCur = Math.min(n1, 12 - 3 * tf1) + Math.min(n2, 7 + 3 * tf1);
        return covCur > covBest ? tf1 : best;
      }, 1);
    }

    const mcqInFirst = 12 - 4 * tfInFirst;
    const tfInSecond = 4 - tfInFirst;
    const mcqInSecond = 4 * tfInFirst;

    const firstAlloc = allocateTinHocGroupBlocks(
      firstHalfIndices,
      periods,
      0,
      tfInFirst,
      mcqInFirst,
      curTlVd,
      aiTfTotals
    );
    const secondAlloc = allocateTinHocGroupBlocks(
      secondHalfIndices,
      periods,
      3,
      tfInSecond,
      mcqInSecond,
      curTlVd,
      aiTfTotals
    );

    firstHalfIndices.forEach((idx) => {
      tlVd[idx] = firstAlloc.tlByRow.get(idx) || 0;
      tfBlocks[idx] = firstAlloc.tfBlocksByRow.get(idx) || 0;
      mcqTotal[idx] = firstAlloc.mcqByRow.get(idx) || 0;
    });
    secondHalfIndices.forEach((idx) => {
      tlVd[idx] = secondAlloc.tlByRow.get(idx) || 0;
      tfBlocks[idx] = secondAlloc.tfBlocksByRow.get(idx) || 0;
      mcqTotal[idx] = secondAlloc.mcqByRow.get(idx) || 0;
    });
  } else {
    // Midterm (100% = 10.00đ = 3 TL + 4 TF + 12 MCQ)
    const allIndices = rows.map((_, i) => i);
    const tin6AllowedSet = isTin6GK1
      ? new Set(
          rows
            .map((r, idx) => (String(r.topic || "").toLowerCase().includes("chủ đề 1") ? idx : -1))
            .filter((idx) => idx !== -1)
        )
      : undefined;

    const alloc = allocateTinHocGroupBlocks(
      allIndices,
      periods,
      3,
      4,
      12,
      curTlVd,
      aiTfTotals,
      tin6AllowedSet
    );
    allIndices.forEach((idx) => {
      tlVd[idx] = alloc.tlByRow.get(idx) || 0;
      tfBlocks[idx] = alloc.tfBlocksByRow.get(idx) || 0;
      mcqTotal[idx] = alloc.mcqByRow.get(idx) || 0;
    });
  }

  // Split the 12 MCQ slots into exact 8 NB + 4 TH via Hamilton (guaranteed <= mcqTotal[i] on every row!)
  const mcqNb = allocateUnitsHamilton(mcqTotal, 8, 0);
  const mcqTh = mcqTotal.map((tot, i) => tot - mcqNb[i]);

  return rows.map((r, i) => {
    const tf_nb = tfBlocks[i] * 2;
    const tf_th = tfBlocks[i] * 2;
    const total_nb = mcqNb[i] + tf_nb;
    const total_th = mcqTh[i] + tf_th;
    const total_vd = tlVd[i];
    const totalPoints = Number(((total_nb + total_th) * 0.25 + total_vd * 1.0).toFixed(2));
    const resolvedHalfGroup = hasTwoHalves
      ? secondHalfIndices.includes(i)
        ? "secondHalf"
        : "firstHalf"
      : r.halfGroup;
    return {
      ...r,
      halfGroup: resolvedHalfGroup,
      mcq_nb: mcqNb[i],
      mcq_th: mcqTh[i],
      mcq_vd: 0,
      tf_nb,
      tf_th,
      tf_vd: 0,
      tl_nb: 0,
      tl_th: 0,
      tl_vd: tlVd[i],
      total_nb,
      total_th,
      total_vd,
      totalPoints,
    };
  });
}

/**
 * Allocates Math discrete items across a subset of rows `indices` so that:
 * - Every row in `indices` gets >= 1 item (never 0 points) whenever total items >= indices.length
 * - Each row's total quarter-points stays tightly proportional to its `periods`
 * - Exact sum of quarters = tlCount*4 + tfCount*4 + saCount*2 + mcqCount*1
 */
function allocateMathGroupBlocks(
  indices: number[],
  periods: number[],
  tlCount: number,
  tfCount: number,
  saCount: number,
  mcqCount: number,
  aiTlPref: number[],
  aiTfPref: number[],
  aiSaPref: number[]
): {
  tlByRow: Map<number, number>;
  tfBlocksByRow: Map<number, number>;
  saByRow: Map<number, number>;
  mcqByRow: Map<number, number>;
} {
  const k = indices.length;
  const tlByRow = new Map<number, number>();
  const tfBlocksByRow = new Map<number, number>();
  const saByRow = new Map<number, number>();
  const mcqByRow = new Map<number, number>();
  indices.forEach((idx) => {
    tlByRow.set(idx, 0);
    tfBlocksByRow.set(idx, 0);
    saByRow.set(idx, 0);
    mcqByRow.set(idx, 0);
  });
  if (k === 0) return { tlByRow, tfBlocksByRow, saByRow, mcqByRow };

  const totalQuarters = tlCount * 4 + tfCount * 4 + saCount * 2 + mcqCount;
  const groupPeriods = indices.map((i) => Math.max(0.5, Number(periods[i]) || 2));
  const sumPeriods = groupPeriods.reduce((a, b) => a + b, 0);
  const idealQuarters = new Map<number, number>();
  indices.forEach((idx, pos) => {
    idealQuarters.set(idx, (groupPeriods[pos] / sumPeriods) * totalQuarters);
  });

  const assignedQ = new Map<number, number>();
  indices.forEach((idx) => assignedQ.set(idx, 0));
  const getDeficit = (idx: number) => (idealQuarters.get(idx) || 0) - (assignedQ.get(idx) || 0);

  const totalDiscreteItems = tlCount + tfCount + saCount + mcqCount;
  const canCoverAll = totalDiscreteItems >= k;

  // Step 1: Place `tlCount` Tự luận (4q each)
  for (let c = 0; c < tlCount; c++) {
    const emptyRowsCount = indices.filter((i) => (assignedQ.get(i) || 0) === 0).length;
    const itemsLeftAfterThis = tlCount - 1 - c + tfCount + saCount + mcqCount;
    const mustPickEmpty = canCoverAll && emptyRowsCount > itemsLeftAfterThis;
    const pool = mustPickEmpty ? indices.filter((i) => (assignedQ.get(i) || 0) === 0) : indices;
    const candidates = [...pool].sort((a, b) => {
      const aHas = (tlByRow.get(a) || 0) > 0 ? 1 : 0;
      const bHas = (tlByRow.get(b) || 0) > 0 ? 1 : 0;
      if (aHas !== bHas) return aHas - bHas;
      const defDiff = getDeficit(b) - getDeficit(a);
      if (Math.abs(defDiff) > 0.35) return defDiff;
      const aiDiff = (aiTlPref[b] > (tlByRow.get(b) || 0) ? 1 : 0) - (aiTlPref[a] > (tlByRow.get(a) || 0) ? 1 : 0);
      if (aiDiff !== 0) return aiDiff;
      return periods[b] - periods[a];
    });
    const pick = candidates[0];
    if (pick === undefined) break;
    tlByRow.set(pick, (tlByRow.get(pick) || 0) + 1);
    assignedQ.set(pick, (assignedQ.get(pick) || 0) + 4);
  }

  // Step 2: Place `tfCount` whole True/False blocks (4q each = 2 NB + 1 TH + 1 VD)
  for (let c = 0; c < tfCount; c++) {
    const emptyRowsCount = indices.filter((i) => (assignedQ.get(i) || 0) === 0).length;
    const itemsLeftAfterThis = tfCount - 1 - c + saCount + mcqCount;
    const mustPickEmpty = canCoverAll && emptyRowsCount > itemsLeftAfterThis;
    const pool = mustPickEmpty ? indices.filter((i) => (assignedQ.get(i) || 0) === 0) : indices;
    const candidates = [...pool].sort((a, b) => {
      const defDiff = getDeficit(b) - getDeficit(a);
      if (Math.abs(defDiff) > 0.35) return defDiff;
      const aHas = (tfBlocksByRow.get(a) || 0) > 0 ? 1 : 0;
      const bHas = (tfBlocksByRow.get(b) || 0) > 0 ? 1 : 0;
      if (aHas !== bHas) return aHas - bHas;
      const aiDiff = (aiTfPref[b] > (tfBlocksByRow.get(b) || 0) * 4 ? 1 : 0) - (aiTfPref[a] > (tfBlocksByRow.get(a) || 0) * 4 ? 1 : 0);
      if (aiDiff !== 0) return aiDiff;
      return periods[b] - periods[a];
    });
    const pick = candidates[0];
    if (pick === undefined) break;
    tfBlocksByRow.set(pick, (tfBlocksByRow.get(pick) || 0) + 1);
    assignedQ.set(pick, (assignedQ.get(pick) || 0) + 4);
  }

  // Step 3: Place `saCount` Short Answer questions (2q = 0.50đ each)
  for (let c = 0; c < saCount; c++) {
    const emptyRowsCount = indices.filter((i) => (assignedQ.get(i) || 0) === 0).length;
    const itemsLeftAfterThis = saCount - 1 - c + mcqCount;
    const mustPickEmpty = canCoverAll && emptyRowsCount > itemsLeftAfterThis;
    const pool = mustPickEmpty ? indices.filter((i) => (assignedQ.get(i) || 0) === 0) : indices;
    const candidates = [...pool].sort((a, b) => {
      const defDiff = getDeficit(b) - getDeficit(a);
      if (Math.abs(defDiff) > 0.35) return defDiff;
      const aiDiff = (aiSaPref[b] > (saByRow.get(b) || 0) ? 1 : 0) - (aiSaPref[a] > (saByRow.get(a) || 0) ? 1 : 0);
      if (aiDiff !== 0) return aiDiff;
      return periods[b] - periods[a];
    });
    const pick = candidates[0];
    if (pick === undefined) break;
    saByRow.set(pick, (saByRow.get(pick) || 0) + 1);
    assignedQ.set(pick, (assignedQ.get(pick) || 0) + 2);
  }

  // Step 4: Place `mcqCount` MCQ NB questions (1q = 0.25đ each) — guarantee every empty row gets >= 1 first
  let remainingMcq = mcqCount;
  if (canCoverAll) {
    const emptyRows = indices
      .filter((i) => (assignedQ.get(i) || 0) === 0)
      .sort((a, b) => getDeficit(b) - getDeficit(a));
    for (const idx of emptyRows) {
      if (remainingMcq <= 0) break;
      mcqByRow.set(idx, (mcqByRow.get(idx) || 0) + 1);
      assignedQ.set(idx, (assignedQ.get(idx) || 0) + 1);
      remainingMcq -= 1;
    }
  }

  for (let c = 0; c < remainingMcq; c++) {
    const candidates = [...indices].sort((a, b) => {
      const defDiff = getDeficit(b) - getDeficit(a);
      if (Math.abs(defDiff) > 1e-6) return defDiff;
      return periods[b] - periods[a];
    });
    const pick = candidates[0];
    if (pick === undefined) break;
    mcqByRow.set(pick, (mcqByRow.get(pick) || 0) + 1);
    assignedQ.set(pick, (assignedQ.get(pick) || 0) + 1);
  }

  return { tlByRow, tfBlocksByRow, saByRow, mcqByRow };
}

/**
 * Balances Math (Toán học) matrix question counts with MATHEMATICAL EXACTNESS:
 * - Total MCQ NB = 12 (3.00đ)
 * - Total TF = 2 whole 1.00đ blocks (each = 2 NB + 1 TH + 1 VD -> tf_nb=4, tf_th=2, tf_vd=2 -> 2.00đ)
 * - Total SA = 4 (sa_nb=1, sa_th=2, sa_vd=1 -> 2.00đ)
 * - Total TL = 3 (tl_th=1, tl_vd=2 -> 3.00đ)
 * - Grand total = 10.00đ (40 quarter-points)
 * - For Final Exams: firstHalf === EXACT 3.00đ (30%), secondHalf === EXACT 7.00đ (70%)
 * - Every lesson row gets >= 1 question (>= 0.25đ, NEVER 0) whenever lessons <= 21.
 */
export function balanceMathMatrixRows<T extends MatrixRowLike>(
  rows: T[],
  isFinalExam: boolean,
  options?: NormalizeMatrixOptions
): T[] {
  const n = rows.length;
  if (n === 0) return rows;

  const periods = rows.map((r) => Math.max(0.5, Number(r.periods) || 2));

  const { firstHalfIndices, secondHalfIndices } = isFinalExam
    ? partitionFinalExamHalves(rows, true, options)
    : { firstHalfIndices: [] as number[], secondHalfIndices: [] as number[] };
  const hasTwoHalves = isFinalExam && firstHalfIndices.length > 0 && secondHalfIndices.length > 0;

  const curMcqNb = rows.map((r) => Math.max(0, Math.round(Number(r.mcq_nb) || 0)));
  const curTfNb = rows.map((r) => Math.max(0, Math.round(Number(r.tf_nb) || 0)));
  const curTfTh = rows.map((r) => Math.max(0, Math.round(Number(r.tf_th) || 0)));
  const curTfVd = rows.map((r) => Math.max(0, Math.round(Number(r.tf_vd) || 0)));
  const curSaNb = rows.map((r) => Math.max(0, Math.round(Number(r.sa_nb) || 0)));
  const curSaTh = rows.map((r) => Math.max(0, Math.round(Number(r.sa_th) || 0)));
  const curSaVd = rows.map((r) => Math.max(0, Math.round(Number(r.sa_vd) || 0)));
  const curTlTh = rows.map((r) => Math.max(0, Math.round(Number(r.tl_th) || 0)));
  const curTlVd = rows.map((r) => Math.max(0, Math.round(Number(r.tl_vd) || 0)));

  const sumArr = (a: number[]) => a.reduce((s, v) => s + v, 0);
  const curRowQuarters = rows.map(
    (_, i) =>
      curMcqNb[i] +
      curTfNb[i] +
      curTfTh[i] +
      curTfVd[i] +
      (curSaNb[i] + curSaTh[i] + curSaVd[i]) * 2 +
      (curTlTh[i] + curTlVd[i]) * 4
  );

  // Preserve existing Math matrix (including official presets) if it ALREADY satisfies all exact invariants!
  const totalsMatch =
    sumArr(curMcqNb) === 12 &&
    sumArr(curTfNb) === 4 &&
    sumArr(curTfTh) === 2 &&
    sumArr(curTfVd) === 2 &&
    sumArr(curSaNb) === 1 &&
    sumArr(curSaTh) === 2 &&
    sumArr(curSaVd) === 1 &&
    sumArr(curTlTh) === 1 &&
    sumArr(curTlVd) === 2;
  const noZeroRow = n > 21 || curRowQuarters.every((q) => q >= 1);
  const halvesMatch =
    !hasTwoHalves ||
    (firstHalfIndices.reduce((s, i) => s + curRowQuarters[i], 0) === 12 &&
      secondHalfIndices.reduce((s, i) => s + curRowQuarters[i], 0) === 28);
  const wholeTfBlocksOk = rows.every((_, i) => {
    const tfTot = curTfNb[i] + curTfTh[i] + curTfVd[i];
    return tfTot % 4 === 0 && curTfNb[i] === (tfTot / 4) * 2 && curTfTh[i] === tfTot / 4 && curTfVd[i] === tfTot / 4;
  });

  if (totalsMatch && noZeroRow && halvesMatch && wholeTfBlocksOk) {
    return rows.map((r, i) => {
      const total_nb = curMcqNb[i] + curTfNb[i] + curSaNb[i];
      const total_th = curTfTh[i] + curSaTh[i] + curTlTh[i];
      const total_vd = curTfVd[i] + curSaVd[i] + curTlVd[i];
      const totalPoints = Number(
        (
          curMcqNb[i] * 0.25 +
          (curTfNb[i] + curTfTh[i] + curTfVd[i]) * 0.25 +
          (curSaNb[i] + curSaTh[i] + curSaVd[i]) * 0.5 +
          (curTlTh[i] + curTlVd[i]) * 1.0
        ).toFixed(2)
      );
      const resolvedHalfGroup = hasTwoHalves
        ? secondHalfIndices.includes(i)
          ? "secondHalf"
          : "firstHalf"
        : r.halfGroup;
      return {
        ...r,
        halfGroup: resolvedHalfGroup,
        mcq_nb: curMcqNb[i],
        mcq_th: 0,
        mcq_vd: 0,
        tf_nb: curTfNb[i],
        tf_th: curTfTh[i],
        tf_vd: curTfVd[i],
        sa_nb: curSaNb[i],
        sa_th: curSaTh[i],
        sa_vd: curSaVd[i],
        tl_nb: 0,
        tl_th: curTlTh[i],
        tl_vd: curTlVd[i],
        total_nb,
        total_th,
        total_vd,
        totalPoints,
      };
    });
  }

  const aiTlTotals = rows.map((_, i) => curTlTh[i] + curTlVd[i]);
  const aiTfTotals = rows.map((_, i) => curTfNb[i] + curTfTh[i] + curTfVd[i]);
  const aiSaTotals = rows.map((_, i) => curSaNb[i] + curSaTh[i] + curSaVd[i]);

  const tlTotal = new Array<number>(n).fill(0);
  const tfBlocks = new Array<number>(n).fill(0);
  const saTotal = new Array<number>(n).fill(0);
  const mcqNb = new Array<number>(n).fill(0);

  if (hasTwoHalves) {
    const n1 = firstHalfIndices.length;
    const n2 = secondHalfIndices.length;

    // Candidate splits (tf1, sa1, mcq1) such that 4*tf1 + 2*sa1 + mcq1 === 12 (3.00đ)
    // and remaining in secondHalf (3 TL + (2-tf1) TF + (4-sa1) SA + (12-mcq1) MCQ) === 28q (7.00đ)
    const candidates: Array<{ tf1: number; sa1: number; mcq1: number; items1: number; items2: number }> = [];
    for (let tf1 = 0; tf1 <= 2; tf1++) {
      for (let sa1 = 0; sa1 <= 4; sa1++) {
        const mcq1 = 12 - 4 * tf1 - 2 * sa1;
        if (mcq1 < 0 || mcq1 > 12) continue;
        const items1 = tf1 + sa1 + mcq1;
        const items2 = 3 + (2 - tf1) + (4 - sa1) + (12 - mcq1);
        candidates.push({ tf1, sa1, mcq1, items1, items2 });
      }
    }

    // Prefer balanced split close to official standard (tf1=1, sa1=2, mcq1=4 -> 7 items / 14 items)
    // while strictly prioritizing splits where items1 >= n1 && items2 >= n2 (ZERO empty lessons!).
    // When n1 + n2 > 21 (e.g. Toán 6 CK1 with 12+10=22 lessons), prefer covering all firstHalf rows
    // with MCQ so secondHalf (which holds TF blocks) can cleanly cover its remaining row via a 2+2 TF split.
    candidates.sort((a, b) => {
      const aCovers = a.items1 >= n1 && a.items2 >= n2 ? 1 : 0;
      const bCovers = b.items1 >= n1 && b.items2 >= n2 ? 1 : 0;
      if (aCovers !== bCovers) return bCovers - aCovers;
      const aCovCount = Math.min(n1, a.items1) + Math.min(n2, a.items2);
      const bCovCount = Math.min(n1, b.items1) + Math.min(n2, b.items2);
      if (aCovCount !== bCovCount) return bCovCount - aCovCount;
      const aFirstFull = a.items1 >= n1 ? 1 : 0;
      const bFirstFull = b.items1 >= n1 ? 1 : 0;
      if (aFirstFull !== bFirstFull) return bFirstFull - aFirstFull;
      const aDist = Math.abs(a.tf1 - 1) * 3 + Math.abs(a.sa1 - 2) * 2 + Math.abs(a.mcq1 - 4);
      const bDist = Math.abs(b.tf1 - 1) * 3 + Math.abs(b.sa1 - 2) * 2 + Math.abs(b.mcq1 - 4);
      return aDist - bDist;
    });

    const chosen = candidates[0] || { tf1: 1, sa1: 2, mcq1: 4 };
    const firstAlloc = allocateMathGroupBlocks(
      firstHalfIndices,
      periods,
      0,
      chosen.tf1,
      chosen.sa1,
      chosen.mcq1,
      aiTlTotals,
      aiTfTotals,
      aiSaTotals
    );
    const secondAlloc = allocateMathGroupBlocks(
      secondHalfIndices,
      periods,
      3,
      2 - chosen.tf1,
      4 - chosen.sa1,
      12 - chosen.mcq1,
      aiTlTotals,
      aiTfTotals,
      aiSaTotals
    );

    firstHalfIndices.forEach((idx) => {
      tlTotal[idx] = firstAlloc.tlByRow.get(idx) || 0;
      tfBlocks[idx] = firstAlloc.tfBlocksByRow.get(idx) || 0;
      saTotal[idx] = firstAlloc.saByRow.get(idx) || 0;
      mcqNb[idx] = firstAlloc.mcqByRow.get(idx) || 0;
    });
    secondHalfIndices.forEach((idx) => {
      tlTotal[idx] = secondAlloc.tlByRow.get(idx) || 0;
      tfBlocks[idx] = secondAlloc.tfBlocksByRow.get(idx) || 0;
      saTotal[idx] = secondAlloc.saByRow.get(idx) || 0;
      mcqNb[idx] = secondAlloc.mcqByRow.get(idx) || 0;
    });
  } else {
    const allIndices = rows.map((_, i) => i);
    const alloc = allocateMathGroupBlocks(
      allIndices,
      periods,
      3,
      2,
      4,
      12,
      aiTlTotals,
      aiTfTotals,
      aiSaTotals
    );
    allIndices.forEach((idx) => {
      tlTotal[idx] = alloc.tlByRow.get(idx) || 0;
      tfBlocks[idx] = alloc.tfBlocksByRow.get(idx) || 0;
      saTotal[idx] = alloc.saByRow.get(idx) || 0;
      mcqNb[idx] = alloc.mcqByRow.get(idx) || 0;
    });
  }

  // Split 4 SA slots into exact 1 NB + 2 TH + 1 VD (preserving total saTotal[i] per row)
  const saNb = new Array<number>(n).fill(0);
  const saTh = new Array<number>(n).fill(0);
  const saVd = new Array<number>(n).fill(0);
  const saRowSlots: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < saTotal[i]; k++) saRowSlots.push(i);
  }
  // Earlier rows get NB, middle rows get TH, later row gets VD
  if (saRowSlots.length >= 1) saNb[saRowSlots[0]] += 1;
  if (saRowSlots.length >= 2) saTh[saRowSlots[1]] += 1;
  if (saRowSlots.length >= 3) saTh[saRowSlots[2]] += 1;
  if (saRowSlots.length >= 4) saVd[saRowSlots[3]] += 1;

  // Split 3 TL slots into exact 1 TH + 2 VD (preserving total tlTotal[i] per row)
  const tlTh = new Array<number>(n).fill(0);
  const tlVd = new Array<number>(n).fill(0);
  const tlRowSlots: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < tlTotal[i]; k++) tlRowSlots.push(i);
  }
  if (tlRowSlots.length >= 1) tlTh[tlRowSlots[0]] += 1;
  if (tlRowSlots.length >= 2) tlVd[tlRowSlots[1]] += 1;
  if (tlRowSlots.length >= 3) tlVd[tlRowSlots[2]] += 1;

  // Initialize TF statement counts per row from whole TF blocks (each block = 2 NB + 1 TH + 1 VD = 1.00đ)
  const tfNb = tfBlocks.map((b) => b * 2);
  const tfTh = tfBlocks.map((b) => b * 1);
  const tfVd = tfBlocks.map((b) => b * 1);

  // When a group has more lessons than whole discrete items (e.g. Toán 6 CK1: 12 firstHalf + 10 secondHalf = 22 > 21),
  // split a whole TF block within the SAME halfGroup (2+2 statements = 0.50đ + 0.50đ) so ZERO lessons are empty
  // while preserving EXACT 3.00đ / 7.00đ half-group totals and EXACT 4 NB + 2 TH + 2 VD TF totals.
  const coverRemainingEmptyWithTfSplit = (groupIndices: number[]) => {
    const isRowEmpty = (idx: number) =>
      mcqNb[idx] + tfNb[idx] + tfTh[idx] + tfVd[idx] + saTotal[idx] + tlTotal[idx] === 0;

    for (const emptyIdx of groupIndices) {
      if (!isRowEmpty(emptyIdx)) continue;
      // First try splitting a whole 4-statement block (2 NB + 1 TH + 1 VD) cleanly into (1 NB + 1 TH) & (1 NB + 1 VD)
      const wholeDonor = groupIndices.find(
        (d) => d !== emptyIdx && tfNb[d] >= 2 && tfTh[d] >= 1 && tfVd[d] >= 1
      );
      if (wholeDonor !== undefined) {
        tfNb[wholeDonor] -= 1;
        tfVd[wholeDonor] -= 1;
        tfNb[emptyIdx] += 1;
        tfVd[emptyIdx] += 1;
        continue;
      }
      // Fallback for extreme >23-lesson groups: donate 1 single TF statement from any donor with >= 2 TF statements
      const partialDonor = groupIndices.find(
        (d) => d !== emptyIdx && tfNb[d] + tfTh[d] + tfVd[d] >= 2
      );
      if (partialDonor !== undefined) {
        if (tfNb[partialDonor] > 0) {
          tfNb[partialDonor] -= 1;
          tfNb[emptyIdx] += 1;
        } else if (tfTh[partialDonor] > 0) {
          tfTh[partialDonor] -= 1;
          tfTh[emptyIdx] += 1;
        } else if (tfVd[partialDonor] > 0) {
          tfVd[partialDonor] -= 1;
          tfVd[emptyIdx] += 1;
        }
      }
    }
  };

  if (hasTwoHalves) {
    coverRemainingEmptyWithTfSplit(firstHalfIndices);
    coverRemainingEmptyWithTfSplit(secondHalfIndices);
  } else {
    coverRemainingEmptyWithTfSplit(rows.map((_, i) => i));
  }

  return rows.map((r, i) => {
    const tf_nb = tfNb[i];
    const tf_th = tfTh[i];
    const tf_vd = tfVd[i];
    const total_nb = mcqNb[i] + tf_nb + saNb[i];
    const total_th = tf_th + saTh[i] + tlTh[i];
    const total_vd = tf_vd + saVd[i] + tlVd[i];
    const totalPoints = Number(
      (
        mcqNb[i] * 0.25 +
        (tf_nb + tf_th + tf_vd) * 0.25 +
        (saNb[i] + saTh[i] + saVd[i]) * 0.5 +
        (tlTh[i] + tlVd[i]) * 1.0
      ).toFixed(2)
    );
    const resolvedHalfGroup = hasTwoHalves
      ? secondHalfIndices.includes(i)
        ? "secondHalf"
        : "firstHalf"
      : r.halfGroup;
    return {
      ...r,
      halfGroup: resolvedHalfGroup,
      mcq_nb: mcqNb[i],
      mcq_th: 0,
      mcq_vd: 0,
      tf_nb,
      tf_th,
      tf_vd,
      sa_nb: saNb[i],
      sa_th: saTh[i],
      sa_vd: saVd[i],
      tl_nb: 0,
      tl_th: tlTh[i],
      tl_vd: tlVd[i],
      total_nb,
      total_th,
      total_vd,
      totalPoints,
    };
  });
}

/**
 * Normalizes all row percentages and balances question counts for BOTH Tin học and Toán học so that:
 * - Total percentage is EXACTLY 100% (or 30% firstHalf / 70% secondHalf for Final Exams).
 * - Tin học: 8 MCQ NB, 4 MCQ TH, 8 TF NB, 8 TF TH (4 whole 1.0đ TF questions), 3 TL VD = 10.00đ.
 * - Toán học: 12 MCQ NB, 2 whole TF (4 NB, 2 TH, 2 VD), 4 SA (1 NB, 2 TH, 1 VD), 3 TL (1 TH, 2 VD) = 10.00đ.
 * - Final Exams: firstHalf totalPoints === 3.00đ (30%), secondHalf totalPoints === 7.00đ (70%).
 * - Every lesson row is GUARANTEED >= 1 question (>= 0.25đ, NEVER 0 points) and proportional to `periods`.
 */
export function normalizeMatrixPercentages<T extends MatrixRowLike>(
  matrix: T[],
  isFinalExam: boolean = false,
  options?: NormalizeMatrixOptions
): T[] {
  if (!matrix || matrix.length === 0) return matrix;

  const subjectLower = (options?.subject || "").toLowerCase().trim();
  const isExplicitTinHoc = subjectLower.includes("tin");
  const isMath =
    !isExplicitTinHoc &&
    (subjectLower.includes("toán") ||
      matrix.some(
        (r) =>
          (Number(r.sa_nb) || 0) > 0 ||
          (Number(r.sa_th) || 0) > 0 ||
          (Number(r.sa_vd) || 0) > 0 ||
          String(r.topic || "").toLowerCase().includes("chương")
      ));

  let normalizedRows = matrix.map((r) => ({ ...r }));

  // For Final Exams: fill missing halfGroup on rows if needed, then enforce contiguous halfGroup order
  if (isFinalExam && normalizedRows.length > 1) {
    if (!normalizedRows.some((r) => r.halfGroup === "secondHalf")) {
      const { firstHalfIndices, secondHalfIndices } = partitionFinalExamHalves(
        normalizedRows,
        true,
        options
      );
      if (firstHalfIndices.length > 0 && secondHalfIndices.length > 0) {
        normalizedRows = normalizedRows.map((r, i) => ({
          ...r,
          halfGroup: secondHalfIndices.includes(i) ? "secondHalf" : "firstHalf",
        }));
      }
    }

    const hasFirst = normalizedRows.some((r) => r.halfGroup === "firstHalf");
    const hasSecond = normalizedRows.some((r) => r.halfGroup === "secondHalf");
    if (hasFirst && hasSecond) {
      const firstRows = normalizedRows
        .filter((r) => r.halfGroup !== "secondHalf")
        .map((r) => ({ ...r, halfGroup: "firstHalf" }));
      const secondRows = normalizedRows
        .filter((r) => r.halfGroup === "secondHalf")
        .map((r) => ({ ...r, halfGroup: "secondHalf" }));
      normalizedRows = [...firstRows, ...secondRows];
    }
  }

  if (isMath) {
    normalizedRows = balanceMathMatrixRows(normalizedRows, isFinalExam, options);
  } else {
    normalizedRows = balanceTinHocMatrixRows(normalizedRows, isFinalExam, options);
  }

  if (isFinalExam) {
    const firstHalfItems = normalizedRows.filter((r) => r.halfGroup === "firstHalf");
    const secondHalfItems = normalizedRows.filter((r) => r.halfGroup === "secondHalf");

    if (firstHalfItems.length > 0 && secondHalfItems.length > 0) {
      const firstHalfPerc = calculateBalancedPercentages(
        firstHalfItems.map((r) => r.periods || 2),
        30
      );
      const secondHalfPerc = calculateBalancedPercentages(
        secondHalfItems.map((r) => r.periods || 2),
        70
      );

      let firstIdx = 0;
      let secondIdx = 0;

      return normalizedRows.map((row) => {
        if (row.halfGroup === "firstHalf") {
          return { ...row, percentage: firstHalfPerc[firstIdx++] };
        } else if (row.halfGroup === "secondHalf") {
          return { ...row, percentage: secondHalfPerc[secondIdx++] };
        } else {
          return row;
        }
      });
    }
  }

  const periodsList = normalizedRows.map((r) => Number(r.periods) || 2);
  const balancedPerc = calculateBalancedPercentages(periodsList, 100);

  return normalizedRows.map((row, idx) => ({
    ...row,
    percentage: balancedPerc[idx],
  }));
}

export interface MatrixQuestionLabelRow {
  mcq_nb: string;
  mcq_th: string;
  mcq_vd: string;
  tf_nb: string;
  tf_th: string;
  tf_vd: string;
  sa_nb: string;
  sa_th: string;
  sa_vd: string;
  tl_nb: string;
  tl_th: string;
  tl_vd: string;
}

export interface TfLabelEntry {
  qNum: number;
  letter: string;
}

export function formatQuestionCodeList(ids: number[]): string {
  if (!ids || ids.length === 0) return "";
  return `C.${ids.join(",")}`;
}

export function formatTfSubItems(entries: TfLabelEntry[]): string {
  if (!entries || entries.length === 0) return "";
  const grouped: { qNum: number; letters: string[] }[] = [];
  for (const entry of entries) {
    const last = grouped[grouped.length - 1];
    if (last && last.qNum === entry.qNum) {
      if (!last.letters.includes(entry.letter)) {
        last.letters.push(entry.letter);
      }
    } else {
      const existing = grouped.find((g) => g.qNum === entry.qNum);
      if (existing) {
        if (!existing.letters.includes(entry.letter)) {
          existing.letters.push(entry.letter);
        }
      } else {
        grouped.push({ qNum: entry.qNum, letters: [entry.letter] });
      }
    }
  }
  return grouped.map((g) => `${g.qNum}.${g.letters.join(",")}`).join("; ");
}

/**
 * Computes exact per-row question/sub-item codes (e.g., "C.1,2", "1.a,b", "1.c,d")
 * synchronized 1:1 with extractMatrixQuestionPlan() ordering.
 */
export function computeMatrixQuestionLabels(
  rows: any[] = [],
  isMath = false
): MatrixQuestionLabelRow[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const buckets = rows.map(() => ({
    mcq_nb: [] as number[],
    mcq_th: [] as number[],
    mcq_vd: [] as number[],
    tf_nb: [] as TfLabelEntry[],
    tf_th: [] as TfLabelEntry[],
    tf_vd: [] as TfLabelEntry[],
    sa_nb: [] as number[],
    sa_th: [] as number[],
    sa_vd: [] as number[],
    tl_nb: [] as number[],
    tl_th: [] as number[],
    tl_vd: [] as number[],
  }));

  const letters = ["a", "b", "c", "d"];

  // 1. MCQ (Câu 1..12)
  let mcqCounter = 1;
  rows.forEach((row, rIdx) => {
    const nb = Number(row?.mcq_nb) || 0;
    const th = Number(row?.mcq_th) || 0;
    const vd = Number(row?.mcq_vd) || 0;
    for (let k = 0; k < nb && mcqCounter <= 12; k++) {
      buckets[rIdx].mcq_nb.push(mcqCounter++);
    }
    for (let k = 0; k < th && mcqCounter <= 12; k++) {
      buckets[rIdx].mcq_th.push(mcqCounter++);
    }
    for (let k = 0; k < vd && mcqCounter <= 12; k++) {
      buckets[rIdx].mcq_vd.push(mcqCounter++);
    }
  });

  // 2. True/False (Câu 1..2 for Math, Câu 1..4 for Tin học) — mirrors extractMatrixQuestionPlan pass 1 & pass 2
  const targetTfCount = isMath ? 2 : 4;
  let tfCounter = 1;
  const tfRowRemainders: {
    rIdx: number;
    rem: number;
    remNb: number;
    remTh: number;
    remVd: number;
  }[] = [];

  rows.forEach((row, rIdx) => {
    const rNb = Number(row?.tf_nb) || 0;
    const rTh = Number(row?.tf_th) || 0;
    const rVd = Number(row?.tf_vd) || 0;
    const totalTfStmts = rNb + rTh + rVd;
    const wholeBlocks = Math.floor(totalTfStmts / 4);
    let usedNb = 0;
    let usedTh = 0;
    let usedVd = 0;

    for (let b = 0; b < wholeBlocks && tfCounter <= targetTfCount; b++) {
      const nbPerBlock = wholeBlocks > 0 ? Math.min(rNb - usedNb, Math.round(rNb / wholeBlocks)) : 2;
      const thPerBlock = wholeBlocks > 0 ? Math.min(rTh - usedTh, Math.round(rTh / wholeBlocks)) : (isMath ? 1 : 2);
      const vdPerBlock = Math.max(0, Math.min(rVd - usedVd, 4 - nbPerBlock - thPerBlock));
      usedNb += nbPerBlock;
      usedTh += thPerBlock;
      usedVd += vdPerBlock;

      const qNum = tfCounter++;
      let letterIdx = 0;
      for (let k = 0; k < nbPerBlock && letterIdx < 4; k++) {
        buckets[rIdx].tf_nb.push({ qNum, letter: letters[letterIdx++] });
      }
      for (let k = 0; k < thPerBlock && letterIdx < 4; k++) {
        buckets[rIdx].tf_th.push({ qNum, letter: letters[letterIdx++] });
      }
      for (let k = 0; k < vdPerBlock && letterIdx < 4; k++) {
        buckets[rIdx].tf_vd.push({ qNum, letter: letters[letterIdx++] });
      }
    }

    const rem = totalTfStmts - wholeBlocks * 4;
    if (rem > 0) {
      tfRowRemainders.push({
        rIdx,
        rem,
        remNb: Math.max(0, rNb - usedNb),
        remTh: Math.max(0, rTh - usedTh),
        remVd: Math.max(0, rVd - usedVd),
      });
    }
  });

  // Pass 2: split TF blocks (<4 statements per row packed into 4-statement blocks)
  if (tfCounter <= targetTfCount && tfRowRemainders.length > 0) {
    const queue = tfRowRemainders.map((item) => ({ ...item }));
    while (tfCounter <= targetTfCount && queue.length > 0) {
      let needed = 4;
      const chunkEntries: { rIdx: number; nb: number; th: number; vd: number }[] = [];
      let qIdx = 0;
      while (needed > 0 && qIdx < queue.length) {
        const cur = queue[qIdx];
        if (cur.rem <= 0) {
          queue.splice(qIdx, 1);
          continue;
        }
        const take = Math.min(needed, cur.rem);
        const takeNb = Math.min(take, cur.remNb);
        const takeTh = Math.min(take - takeNb, cur.remTh);
        const takeVd = Math.min(take - takeNb - takeTh, cur.remVd);
        chunkEntries.push({ rIdx: cur.rIdx, nb: takeNb, th: takeTh, vd: takeVd });
        cur.rem -= take;
        cur.remNb -= takeNb;
        cur.remTh -= takeTh;
        cur.remVd -= takeVd;
        needed -= take;
        if (cur.rem <= 0) {
          queue.splice(qIdx, 1);
        } else {
          qIdx++;
        }
      }
      if (chunkEntries.length === 0) break;

      const qNum = tfCounter++;
      let letterIdx = 0;
      for (const ch of chunkEntries) {
        for (let k = 0; k < ch.nb && letterIdx < 4; k++) {
          buckets[ch.rIdx].tf_nb.push({ qNum, letter: letters[letterIdx++] });
        }
        for (let k = 0; k < ch.th && letterIdx < 4; k++) {
          buckets[ch.rIdx].tf_th.push({ qNum, letter: letters[letterIdx++] });
        }
        for (let k = 0; k < ch.vd && letterIdx < 4; k++) {
          buckets[ch.rIdx].tf_vd.push({ qNum, letter: letters[letterIdx++] });
        }
      }
    }
  }

  // 3. Short Answer (Math only, Câu 1..4)
  if (isMath) {
    let saCounter = 1;
    rows.forEach((row, rIdx) => {
      const saNb = Number(row?.sa_nb) || 0;
      const saTh = Number(row?.sa_th) || 0;
      const saVd = Number(row?.sa_vd) || 0;
      for (let k = 0; k < saNb && saCounter <= 4; k++) {
        buckets[rIdx].sa_nb.push(saCounter++);
      }
      for (let k = 0; k < saTh && saCounter <= 4; k++) {
        buckets[rIdx].sa_th.push(saCounter++);
      }
      for (let k = 0; k < saVd && saCounter <= 4; k++) {
        buckets[rIdx].sa_vd.push(saCounter++);
      }
    });
  }

  // 4. Applied / Tự luận / Thực hành (Câu 1..3)
  let tlCounter = 1;
  rows.forEach((row, rIdx) => {
    const tlNb = Number(row?.tl_nb) || 0;
    const tlTh = Number(row?.tl_th) || 0;
    const tlVd =
      row?.tl_vd !== undefined
        ? Number(row.tl_vd) || 0
        : !isMath
        ? Number(row?.vd_count ?? row?.total_vd) || 0
        : 0;
    for (let k = 0; k < tlNb && tlCounter <= 3; k++) {
      buckets[rIdx].tl_nb.push(tlCounter++);
    }
    for (let k = 0; k < tlTh && tlCounter <= 3; k++) {
      buckets[rIdx].tl_th.push(tlCounter++);
    }
    for (let k = 0; k < tlVd && tlCounter <= 3; k++) {
      buckets[rIdx].tl_vd.push(tlCounter++);
    }
  });

  return buckets.map((b) => ({
    mcq_nb: formatQuestionCodeList(b.mcq_nb),
    mcq_th: formatQuestionCodeList(b.mcq_th),
    mcq_vd: formatQuestionCodeList(b.mcq_vd),
    tf_nb: formatTfSubItems(b.tf_nb),
    tf_th: formatTfSubItems(b.tf_th),
    tf_vd: formatTfSubItems(b.tf_vd),
    sa_nb: formatQuestionCodeList(b.sa_nb),
    sa_th: formatQuestionCodeList(b.sa_th),
    sa_vd: formatQuestionCodeList(b.sa_vd),
    tl_nb: formatQuestionCodeList(b.tl_nb),
    tl_th: formatQuestionCodeList(b.tl_th),
    tl_vd: formatQuestionCodeList(b.tl_vd),
  }));
}

