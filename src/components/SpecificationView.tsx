import React, { useMemo } from "react";
import { enrichSpecificationItem } from "../data/mathObjectives";
import { syncSpecificationWithMatrix, isTinHoc6GiuaKy1 } from "../data/textbooks";
import {
  normalizeMatrixPercentages,
  computeMatrixQuestionLabels,
} from "../lib/matrixUtils";

interface SpecRow {
  topic: string;
  content: string;
  nb_desc?: string;
  th_desc?: string;
  vd_desc?: string;
  nb_count?: number;
  th_count?: number;
  vd_count?: number;
}

interface SpecificationViewProps {
  subject?: string;
  specification?: SpecRow[];
  departmentName?: string;
  schoolName: string;
  schoolYear: string;
  grade: string;
  period: string;
  time?: string;
  examFormat?: string;
  endContent?: string;
  matrix?: any[];
  examDateLocation?: string;
  bghName?: string;
  bghSignature?: string | null;
  teacherHeadName?: string;
  teacherHeadSignature?: string | null;
  creatorName?: string;
  creatorSignature?: string | null;
}

const formatCount = (val?: number | string | null) => {
  const num = Number(val);
  return num > 0 ? String(num) : "";
};

const formatPoints = (val: number) => {
  if (val <= 0) return "0";
  return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, "");
};

export default function SpecificationView({
  subject = "Tin học",
  specification: rawSpecification = [],
  matrix: rawMatrix = [],
  grade,
  period,
  examFormat = "",
}: SpecificationViewProps) {
  const isFinalExam = (period || "").toLowerCase().includes("cuối");
  const normalizedMatrix = useMemo(
    () =>
      normalizeMatrixPercentages(rawMatrix, isFinalExam, {
        subject,
        grade,
        period,
        isTin6GK1: isTinHoc6GiuaKy1(subject, grade, period),
      }),
    [rawMatrix, isFinalExam, subject, grade, period]
  );

  const isMath =
    subject.toLowerCase().includes("toán") ||
    normalizedMatrix.some(
      (r) => (Number(r.sa_nb) || 0) + (Number(r.sa_th) || 0) + (Number(r.sa_vd) || 0) > 0
    );
  const subjectDisplay = isMath ? "TOÁN" : subject.toUpperCase();

  const specification: SpecRow[] = useMemo(
    () =>
      syncSpecificationWithMatrix(
        rawSpecification,
        normalizedMatrix,
        subject,
        grade,
        period
      ),
    [rawSpecification, normalizedMatrix, subject, grade, period]
  );

  const rowLabels = useMemo(
    () => computeMatrixQuestionLabels(normalizedMatrix, isMath),
    [normalizedMatrix, isMath]
  );

  const totalMcqNb = normalizedMatrix.reduce((sum, r) => sum + (Number(r.mcq_nb) || 0), 0);
  const totalMcqTh = normalizedMatrix.reduce((sum, r) => sum + (Number(r.mcq_th) || 0), 0);
  const totalMcqVd = normalizedMatrix.reduce((sum, r) => sum + (Number(r.mcq_vd) || 0), 0);

  const totalTfNb = normalizedMatrix.reduce((sum, r) => sum + (Number(r.tf_nb) || 0), 0);
  const totalTfTh = normalizedMatrix.reduce((sum, r) => sum + (Number(r.tf_th) || 0), 0);
  const totalTfVd = normalizedMatrix.reduce((sum, r) => sum + (Number(r.tf_vd) || 0), 0);

  const totalSaNb = normalizedMatrix.reduce((sum, r) => sum + (Number(r.sa_nb) || 0), 0);
  const totalSaTh = normalizedMatrix.reduce((sum, r) => sum + (Number(r.sa_th) || 0), 0);
  const totalSaVd = normalizedMatrix.reduce((sum, r) => sum + (Number(r.sa_vd) || 0), 0);

  const totalTlNb = normalizedMatrix.reduce((sum, r) => sum + (Number(r.tl_nb) || 0), 0);
  const totalTlTh = normalizedMatrix.reduce((sum, r) => sum + (Number(r.tl_th) || 0), 0);
  const totalTlVd = normalizedMatrix.reduce((sum, r) => sum + (Number(r.tl_vd) || 0), 0);

  const mcqNbPts = totalMcqNb * 0.25;
  const mcqThPts = totalMcqTh * 0.25;
  const mcqVdPts = totalMcqVd * 0.25;

  const tfNbPts = totalTfNb * 0.25;
  const tfThPts = totalTfTh * 0.25;
  const tfVdPts = totalTfVd * 0.25;

  const saNbPts = totalSaNb * 0.5;
  const saThPts = totalSaTh * 0.5;
  const saVdPts = totalSaVd * 0.5;

  const tlNbPts = totalTlNb;
  const tlThPts = totalTlTh > 0 ? totalTlTh : isMath ? 1 : 0;
  const tlVdPts = totalTlVd > 0 ? totalTlVd : isMath ? 2 : 3;

  const sumMcqPts = mcqNbPts + mcqThPts + mcqVdPts;
  const sumTfPts = tfNbPts + tfThPts + tfVdPts;
  const sumSaPts = saNbPts + saThPts + saVdPts;
  const sumTlPts = tlNbPts + tlThPts + tlVdPts;
  const sumTnPts = sumMcqPts + sumTfPts + (isMath ? sumSaPts : 0);

  const periodUpper = (period || "GIỮA HỌC KỲ I").toUpperCase();
  const isPractice = (examFormat || "").toLowerCase().includes("thực hành");

  // Calculate rowSpan and topic sequence number (TT) for consecutive identical topics in column "Chương/ Chủ đề"
  const topicSpans: number[] = new Array(specification.length).fill(1);
  const topicSeqNumbers: number[] = new Array(specification.length).fill(1);
  let topicIdx = 0;
  let currentSeq = 1;
  while (topicIdx < specification.length) {
    let count = 1;
    const currentTopic = (specification[topicIdx].topic || "").trim();
    while (
      topicIdx + count < specification.length &&
      currentTopic !== "" &&
      (specification[topicIdx + count].topic || "").trim() === currentTopic
    ) {
      count++;
    }
    topicSpans[topicIdx] = count;
    topicSeqNumbers[topicIdx] = currentSeq;
    for (let j = 1; j < count; j++) {
      topicSpans[topicIdx + j] = 0;
      topicSeqNumbers[topicIdx + j] = currentSeq;
    }
    currentSeq++;
    topicIdx += count;
  }

  const renderDescriptionBlock = (title: string, descText?: string, count?: number) => {
    if (!descText || !descText.trim()) return null;
    const lines = descText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    return (
      <div className="text-left">
        <p className="font-bold text-black">{title}</p>
        <div className="space-y-0.5 mt-0.5">
          {lines.map((line, lIdx) => {
            const formattedLine =
              line.startsWith("–") ||
              line.startsWith("-") ||
              line.startsWith("+") ||
              line.endsWith(":")
                ? line
                : `– ${line}`;
            return (
              <p
                key={lIdx}
                className={`leading-relaxed text-[11.5px] text-gray-900 ${
                  isMath && count && count > 0 ? "underline underline-offset-2" : ""
                }`}
              >
                {formattedLine}
              </p>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className="space-y-3 w-full font-times exam-preview-document"
      style={{ fontFamily: '"Times New Roman", Times, "Liberation Serif", serif' }}
    >
      {/* Header tiêu đề bảng đặc tả */}
      <div className="font-bold text-[13pt] uppercase tracking-wide text-black pb-1 text-left">
        II. KHUNG BẢN ĐẶC TẢ ĐỀ KIỂM TRA {periodUpper}, MÔN {subjectDisplay} {grade}
      </div>
      <p className="text-[11pt] italic text-black text-justify">
        <span className="font-bold not-italic">Ghi chú:</span>{" "}
        Ký hiệu <span className="font-semibold not-italic">C.1,2</span> là Câu 1, 2 của phần tương ứng (mỗi phần đều đánh số từ Câu 1);{" "}
        <span className="font-semibold not-italic">1.a,b</span> là ý a, b của Câu 1 (phần Đúng - Sai).{" "}
        Các mã đề (<span className="font-semibold not-italic">001, 002, 003, 004…</span>) dùng chung 01 Bảng đặc tả khớp 1:1 với Ma trận và từng câu hỏi trong đề.
      </p>

      {/* Specification Table matching reference layout */}
      <div className="overflow-x-auto pt-1">
        <table className="w-full border-collapse border border-black text-[11.5px] leading-snug">
          <thead>
            <tr className="bg-white font-bold text-center">
              <th className="border border-black p-1 w-8 align-middle" rowSpan={4}>
                TT
              </th>
              <th className="border border-black p-1.5 w-28 align-middle" rowSpan={4}>
                Chủ đề/<br />Chương
              </th>
              <th className="border border-black p-1.5 w-36 align-middle" rowSpan={4}>
                Nội dung/<br />Đơn vị kiến thức
              </th>
              <th className="border border-black p-1.5 min-w-[220px] align-middle" rowSpan={4}>
                Yêu cầu cần đạt<br />
                <span className="font-bold text-[11px]">(được tách ra theo 3 mức độ)</span>
              </th>
              <th className="border border-black p-1 align-middle" colSpan={isMath ? 12 : 9}>
                Số câu hỏi/ý hỏi ở các mức độ đánh giá
              </th>
            </tr>
            <tr className="bg-white font-bold text-center">
              <th className="border border-black p-1 align-middle" colSpan={isMath ? 9 : 6}>
                Trắc nghiệm khách quan
              </th>
              <th className="border border-black p-1 align-middle" colSpan={3} rowSpan={2}>
                {isPractice ? "Thực hành" : "Tự luận"}
              </th>
            </tr>
            <tr className="bg-white font-bold text-center">
              <th className="border border-black p-1 align-middle" colSpan={3}>
                Nhiều lựa chọn
              </th>
              <th className="border border-black p-1 align-middle" colSpan={3}>
                Đúng/Sai
              </th>
              {isMath && (
                <th className="border border-black p-1 align-middle bg-amber-50/50" colSpan={3}>
                  Trả lời ngắn
                </th>
              )}
            </tr>
            <tr className="bg-white font-bold text-center text-[10.5px]">
              {/* MCQ */}
              <th className="border border-black p-0.5 min-w-[38px] align-middle">Biết</th>
              <th className="border border-black p-0.5 min-w-[38px] align-middle">Hiểu</th>
              <th className="border border-black p-0.5 min-w-[40px] align-middle">Vận dụng</th>
              {/* TF */}
              <th className="border border-black p-0.5 min-w-[44px] align-middle">Biết</th>
              <th className="border border-black p-0.5 min-w-[44px] align-middle">Hiểu</th>
              <th className="border border-black p-0.5 min-w-[44px] align-middle">Vận dụng</th>
              {/* SA (Math) */}
              {isMath && (
                <>
                  <th className="border border-black p-0.5 min-w-[38px] align-middle bg-amber-50/50">Biết</th>
                  <th className="border border-black p-0.5 min-w-[38px] align-middle bg-amber-50/50">Hiểu</th>
                  <th className="border border-black p-0.5 min-w-[40px] align-middle bg-amber-50/50">Vận dụng</th>
                </>
              )}
              {/* TL / TH */}
              <th className="border border-black p-0.5 min-w-[38px] align-middle">Biết</th>
              <th className="border border-black p-0.5 min-w-[38px] align-middle">Hiểu</th>
              <th className="border border-black p-0.5 min-w-[40px] align-middle">Vận dụng</th>
            </tr>
          </thead>
          <tbody>
            {specification.map((row, idx) => {
              const topicSpan = topicSpans[idx];
              const topicSeq = topicSeqNumbers[idx];
              const enriched = isMath
                ? enrichSpecificationItem(row.content, row.topic, row.nb_desc, row.th_desc, row.vd_desc)
                : { nb: row.nb_desc || "", th: row.th_desc || "", vd: row.vd_desc || "" };
              const labels = rowLabels[idx];

              return (
                <tr key={idx} className="hover:bg-blue-50/30">
                  {topicSpan > 0 && (
                    <td
                      className="border border-black p-1.5 text-center font-bold align-middle"
                      rowSpan={topicSpan}
                    >
                      {topicSeq}
                    </td>
                  )}
                  {topicSpan > 0 && (
                    <td
                      className="border border-black p-1.5 font-bold align-middle text-left"
                      rowSpan={topicSpan}
                    >
                      {row.topic}
                    </td>
                  )}
                  <td className="border border-black p-1.5 font-normal text-black align-middle text-left">
                    {row.content}
                  </td>
                  <td className="border border-black p-1.5 text-left space-y-1.5 leading-relaxed align-top">
                    {renderDescriptionBlock("Nhận biết", enriched.nb, row.nb_count)}
                    {renderDescriptionBlock("Thông hiểu", enriched.th, row.th_count)}
                    {renderDescriptionBlock("Vận dụng", enriched.vd, row.vd_count)}
                  </td>
                  {/* MCQ */}
                  <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap">
                    {labels?.mcq_nb || ""}
                  </td>
                  <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap">
                    {labels?.mcq_th || ""}
                  </td>
                  <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap">
                    {labels?.mcq_vd || ""}
                  </td>
                  {/* TF */}
                  <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap">
                    {labels?.tf_nb || ""}
                  </td>
                  <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap">
                    {labels?.tf_th || ""}
                  </td>
                  <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap">
                    {labels?.tf_vd || ""}
                  </td>
                  {/* SA (Math) */}
                  {isMath && (
                    <>
                      <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap bg-amber-50/30">
                        {labels?.sa_nb || ""}
                      </td>
                      <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap bg-amber-50/30">
                        {labels?.sa_th || ""}
                      </td>
                      <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap bg-amber-50/30">
                        {labels?.sa_vd || ""}
                      </td>
                    </>
                  )}
                  {/* TL / TH */}
                  <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap">
                    {labels?.tl_nb || ""}
                  </td>
                  <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap">
                    {labels?.tl_th || ""}
                  </td>
                  <td className="border border-black p-1 text-center font-medium align-middle whitespace-nowrap">
                    {labels?.tl_vd || ""}
                  </td>
                </tr>
              );
            })}

            {/* Summary Row 1 */}
            <tr className="font-bold text-center bg-white border-t-2 border-black">
              <td className="border border-black p-1.5 text-center font-bold" colSpan={4}>
                {isPractice ? "Số lệnh hỏi TN/Số câu thực hành" : "Số lệnh hỏi TN/Số câu tự luận"}
              </td>
              <td className="border border-black p-1">{formatCount(totalMcqNb)}</td>
              <td className="border border-black p-1">{formatCount(totalMcqTh)}</td>
              <td className="border border-black p-1">{totalMcqVd > 0 ? formatCount(totalMcqVd) : "0"}</td>
              <td className="border border-black p-1">{formatCount(totalTfNb)}</td>
              <td className="border border-black p-1">{formatCount(totalTfTh)}</td>
              <td className="border border-black p-1">{totalTfVd > 0 ? formatCount(totalTfVd) : "0"}</td>
              {isMath && (
                <>
                  <td className="border border-black p-1 bg-amber-50/50">{formatCount(totalSaNb)}</td>
                  <td className="border border-black p-1 bg-amber-50/50">{formatCount(totalSaTh)}</td>
                  <td className="border border-black p-1 bg-amber-50/50">{formatCount(totalSaVd)}</td>
                </>
              )}
              <td className="border border-black p-1">{totalTlNb > 0 ? formatCount(totalTlNb) : "0"}</td>
              <td className="border border-black p-1">{totalTlTh > 0 ? formatCount(totalTlTh) : (isMath ? "1" : "0")}</td>
              <td className="border border-black p-1">{formatCount(totalTlVd) || (isMath ? "2" : "3")}</td>
            </tr>

            {/* Summary Row 2 */}
            <tr className="font-bold text-center bg-white">
              <td className="border border-black p-1.5 text-center font-bold" colSpan={4}>
                Tổng số điểm
              </td>
              <td className="border border-black p-1">{formatPoints(mcqNbPts)}</td>
              <td className="border border-black p-1">{formatPoints(mcqThPts)}</td>
              <td className="border border-black p-1">{formatPoints(mcqVdPts)}</td>
              <td className="border border-black p-1">{formatPoints(tfNbPts)}</td>
              <td className="border border-black p-1">{formatPoints(tfThPts)}</td>
              <td className="border border-black p-1">{formatPoints(tfVdPts)}</td>
              {isMath && (
                <>
                  <td className="border border-black p-1 bg-amber-50/50">{formatPoints(saNbPts)}</td>
                  <td className="border border-black p-1 bg-amber-50/50">{formatPoints(saThPts)}</td>
                  <td className="border border-black p-1 bg-amber-50/50">{formatPoints(saVdPts)}</td>
                </>
              )}
              <td className="border border-black p-1">{formatPoints(tlNbPts)}</td>
              <td className="border border-black p-1">{formatPoints(tlThPts)}</td>
              <td className="border border-black p-1">{formatPoints(tlVdPts)}</td>
            </tr>

            {/* Summary Row 3 */}
            <tr className="font-bold italic text-center bg-white">
              <td className="border border-black p-1.5 text-center font-bold italic" colSpan={4}>
                Tỉ lệ %
              </td>
              <td className="border border-black p-1" colSpan={3}>
                {sumMcqPts > 0 ? `${Math.round(sumMcqPts * 10)}%` : "30%"}
              </td>
              <td className="border border-black p-1" colSpan={3}>
                {sumTfPts > 0 ? `${Math.round(sumTfPts * 10)}%` : (isMath ? "20%" : "40%")}
              </td>
              {isMath && (
                <td className="border border-black p-1 bg-amber-50/50" colSpan={3}>
                  {sumSaPts > 0 ? `${Math.round(sumSaPts * 10)}%` : "20%"}
                </td>
              )}
              <td className="border border-black p-1" colSpan={3}>
                {sumTlPts > 0 ? `${Math.round(sumTlPts * 10)}%` : "30%"}
              </td>
            </tr>

            {/* Summary Row 4 */}
            <tr className="font-bold text-center bg-white">
              <td className="border border-black p-1.5 text-center font-bold" colSpan={4}>
                Tỉ lệ chung
              </td>
              <td className="border border-black p-1" colSpan={isMath ? 9 : 6}>
                {sumTnPts > 0 ? `${Math.round(sumTnPts * 10)}%` : "70%"}
              </td>
              <td className="border border-black p-1" colSpan={3}>
                {sumTlPts > 0 ? `${Math.round(sumTlPts * 10)}%` : "30%"}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}


