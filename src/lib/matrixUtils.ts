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

    // Pick tfInFirst ∈ {0, 1, 2} so both halves have enough discrete question items to cover every lesson
    // Exact identity:
    //   firstHalf  = 4*tfInFirst + (12 - 4*tfInFirst) = 12 quarters = 3.00đ (30%)
    //   secondHalf = 3*4 + 4*(4 - tfInFirst) + 4*tfInFirst = 28 quarters = 7.00đ (70%)
    let tfInFirst = 1; // Default: 1 TF + 8 MCQ = 3.00đ in firstHalf; 3 TL + 3 TF + 4 MCQ = 7.00đ in secondHalf
    if (n1 > 9) {
      tfInFirst = 0; // 0 TF + 12 MCQ = 3.00đ in firstHalf; 3 TL + 4 TF + 0 MCQ = 7.00đ in secondHalf
    } else if (n2 > 10 && n1 <= 6) {
      tfInFirst = 2; // 2 TF + 4 MCQ = 3.00đ in firstHalf; 3 TL + 2 TF + 8 MCQ = 7.00đ in secondHalf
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
 * Normalizes all row percentages and (for Tin học) balances question counts so that:
 * - Total percentage is EXACTLY 100% (or 30% firstHalf / 70% secondHalf for Final Exams).
 * - For Tin học: 8 MCQ NB, 4 MCQ TH, 8 TF NB, 8 TF TH (4 whole 1.0đ TF questions), 3 TL VD = 10.00đ.
 * - For Tin học Final Exams: firstHalf totalPoints === 3.00đ (30%), secondHalf totalPoints === 7.00đ (70%).
 * - Every lesson's totalPoints aligns closely with its `% Thời lượng` (never 0 points).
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

  // For Final Exams: fill missing halfGroup on Tin học rows if needed, then enforce contiguous halfGroup order
  if (isFinalExam && normalizedRows.length > 1) {
    if (!isMath && !normalizedRows.some((r) => r.halfGroup === "secondHalf")) {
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

  if (!isMath) {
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
