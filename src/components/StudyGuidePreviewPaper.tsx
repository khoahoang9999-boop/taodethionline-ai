import React from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FolderArchive,
  Loader2,
  RefreshCw,
  Sparkles,
  BookOpen
} from "lucide-react";
import { parseAppliedQuestion } from "../lib/formatter";
import { buildShortBundleZipName } from "../lib/export-naming";
import PracticeTableView from "./PracticeTableView";

interface StudyGuidePreviewPaperProps {
  studyGuideData: any;
  isGenerating?: boolean;
  isExportingZip?: boolean;
  onBackToExam: () => void;
  onRegenerateStudyGuide: () => void;
  onDownloadStudyGuide: () => void;
  onDownloadBundleZip: () => void;
  onSaveStudyGuide?: (guideData: any) => void;
  onOpenFullStudyGuideTab?: () => void;
}

function renderFormattedQuestion(text: string) {
  if (!text) return null;
  const parsed = parseAppliedQuestion(text);
  const lines = parsed.rawLines.length > 0 ? parsed.rawLines : text.split("\n");
  return (
    <div className="space-y-1">
      {lines.map((line, lIdx) => {
        const isSubItem =
          lIdx > 0 &&
          /^\*{0,2}(?:[a-eA-E][\.\)]|[1-9][0-9]?[\.\)]|Bước\s+[1-9][0-9]?\s*[:\.])/i.test(line);
        const parts = line.split(/(\*\*.*?\*\*)/g);
        return (
          <p key={lIdx} className={`leading-relaxed text-black ${isSubItem ? "pl-4" : ""}`}>
            {parts.map((part, pIdx) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={pIdx} className="font-bold">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                part
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

export default function StudyGuidePreviewPaper({
  studyGuideData,
  isGenerating = false,
  isExportingZip = false,
  onBackToExam,
  onRegenerateStudyGuide,
  onDownloadStudyGuide,
  onDownloadBundleZip,
  onSaveStudyGuide,
  onOpenFullStudyGuideTab,
}: StudyGuidePreviewPaperProps) {
  if (isGenerating) {
    return (
      <div className="bg-white rounded-2xl border border-emerald-200 shadow-lg p-10 text-center space-y-4 max-w-xl mx-auto">
        <div className="relative w-14 h-14 mx-auto flex items-center justify-center">
          <Loader2 className="w-14 h-14 text-emerald-600 animate-spin" />
          <Sparkles className="w-5 h-5 text-amber-500 absolute" />
        </div>
        <h3 className="text-base font-bold text-slate-800">
          Đang biên soạn Đề cương ôn tập bám sát đề kiểm tra...
        </h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          AI đang tổng hợp kiến thức trọng tâm, hệ thống câu hỏi ôn tập và đáp án chi tiết. Sau khi tạo xong, thầy/cô sẽ xem trước để kiểm tra — đạt yêu cầu mới tải về, chưa ưng ý có thể bấm Soạn lại ngay.
        </p>
      </div>
    );
  }

  if (!studyGuideData) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-10 text-center space-y-4 max-w-xl mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <BookOpen className="w-7 h-7" />
        </div>
        <h3 className="text-base font-bold text-slate-800">Chưa tạo Đề cương ôn tập cho đề này</h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          Bấm tạo đề cương để AI biên soạn bản xem trước bám sát 100% khung Ma trận & Đặc tả vừa lập. Thầy/cô xem kiểm tra kỹ, ưng ý mới tải về.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={onBackToExam}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay lại Xem đề
          </button>
          <button
            type="button"
            onClick={onRegenerateStudyGuide}
            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            Tạo Đề cương ôn tập ngay
          </button>
        </div>
      </div>
    );
  }

  const zipPreviewName = buildShortBundleZipName({
    subject: studyGuideData.subject,
    grade: studyGuideData.grade,
    period: studyGuideData.period,
    schoolYear: studyGuideData.schoolYear,
  });

  return (
    <div className="space-y-4 w-full">
      {/* Review & Approval Action Bar */}
      <div className="bg-white rounded-xl border border-emerald-200 shadow-sm p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToExam}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại Xem đề</span>
          </button>
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-emerald-800 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Xem duyệt đề cương ({studyGuideData.topics?.length || 0} chủ đề •{" "}
              {(studyGuideData.mcq?.length || 0) +
                (studyGuideData.tf?.length || 0) +
                (studyGuideData.shortAnswer?.length || 0) +
                (studyGuideData.applied?.length || 0)}{" "}
              câu)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRegenerateStudyGuide}
            disabled={isGenerating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            title="Chưa ưng ý? Bấm để AI soạn lại bản đề cương mới"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Soạn lại đề cương</span>
          </button>

          {onSaveStudyGuide && (
            <button
              type="button"
              onClick={() => onSaveStudyGuide(studyGuideData)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Lưu đề cương</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDownloadStudyGuide}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải Đề cương (.docx)</span>
          </button>

          <button
            type="button"
            onClick={onDownloadBundleZip}
            disabled={isExportingZip}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            title={`Tải file nén trọn bộ: ${zipPreviewName}`}
          >
            {isExportingZip ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FolderArchive className="w-3.5 h-3.5" />
            )}
            <span>{isExportingZip ? "Đang nén..." : "Tải ZIP (Đề + ĐC)"}</span>
          </button>

          {onOpenFullStudyGuideTab && (
            <button
              type="button"
              onClick={onOpenFullStudyGuideTab}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer"
              title="Mở tab Đề cương ôn tập để tùy chỉnh chi tiết số câu và bài học"
            >
              <span>Tùy chỉnh sâu →</span>
            </button>
          )}
        </div>
      </div>

      {/* A4 Formatted Study Guide Preview */}
      <div
        className="bg-white shadow-xl rounded-sm p-6 md:pt-[1.5cm] md:pb-[1.5cm] md:pl-[2.0cm] md:pr-[1.5cm] border border-slate-200 text-black w-full overflow-x-auto exam-preview-document font-times space-y-6 text-[14px] leading-relaxed"
        style={{ fontFamily: '"Times New Roman", Times, "Liberation Serif", serif' }}
      >
        {/* Official Header */}
        <div className="grid grid-cols-2 gap-4 border-b border-slate-300 pb-4 text-center font-bold">
          <div>
            <p className="uppercase text-[13px]">{studyGuideData.departmentName || "PHÒNG GD&ĐT"}</p>
            <p className="uppercase text-[13px]">{studyGuideData.schoolName || "TRƯỜNG THCS"}</p>
          </div>
          <div>
            <p className="uppercase text-[13px]">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
            <p className="text-[12.5px] underline">Độc lập - Tự do - Hạnh phúc</p>
          </div>
        </div>

        {/* Title */}
        <div className="text-center space-y-1">
          <h2 className="text-[17px] font-bold uppercase text-black">
            {studyGuideData.title ||
              `ĐỀ CƯƠNG ÔN TẬP KIỂM TRA ${(studyGuideData.period || "").toUpperCase()}`}
          </h2>
          <p className="text-[14px] font-bold text-black">
            MÔN: {(studyGuideData.subject || "TIN HỌC").toUpperCase()} LỚP {studyGuideData.grade || ""} — NĂM HỌC{" "}
            {studyGuideData.schoolYear || "2026 - 2027"}
          </p>
        </div>

        {/* PHẦN A: TÓM TẮT KIẾN THỨC */}
        {Array.isArray(studyGuideData.topics) && studyGuideData.topics.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-bold text-[15px] uppercase text-black border-b border-slate-300 pb-1">
              PHẦN A. TÓM TẮT KIẾN THỨC TRỌNG TÂM
            </h3>
            {studyGuideData.topics.map((topic: any, idx: number) => {
              const cleanTopic = (topic.topic || "").replace(/^[-•*+\s]+/, "").trim();
              const cleanLesson = (topic.lessonName || "").replace(/^[-•*+\s]+/, "").trim();
              return (
                <div key={idx} className="space-y-1 pl-2">
                  <p className="font-bold text-black">
                    {cleanTopic}
                    {cleanLesson ? `: ${cleanLesson}` : ""}
                  </p>
                  <ul className="list-disc pl-6 space-y-0.5 text-black">
                    {(topic.summaryPoints || []).map((pt: string, pIdx: number) => (
                      <li key={pIdx}>{(pt || "").replace(/^[-•*+\s]+/, "").trim()}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        {/* PHẦN B: HỆ THỐNG CÂU HỎI VÀ BÀI TẬP */}
        <div className="space-y-4">
          <h3 className="font-bold text-[15px] uppercase text-black border-b border-slate-300 pb-1">
            PHẦN B. HỆ THỐNG CÂU HỎI VÀ BÀI TẬP
          </h3>

          {/* I. Trắc nghiệm nhiều lựa chọn */}
          {Array.isArray(studyGuideData.mcq) && studyGuideData.mcq.length > 0 && (
            <div className="space-y-3">
              <p className="font-bold text-black">I. Trắc nghiệm nhiều lựa chọn</p>
              {studyGuideData.mcq.map((q: any, idx: number) => (
                <div key={idx} className="space-y-1 pl-2">
                  <p>
                    <span className="font-bold text-blue-700">Câu {idx + 1}. </span>
                    <span className="font-semibold">{q.question}</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pl-4 text-[13.5px]">
                    {(q.options || []).map((opt: string, oIdx: number) => (
                      <div key={oIdx}>{opt}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* II. Trắc nghiệm Đúng - Sai */}
          {Array.isArray(studyGuideData.tf) && studyGuideData.tf.length > 0 && (
            <div className="space-y-3">
              <p className="font-bold text-black">II. Trắc nghiệm Đúng - Sai</p>
              {studyGuideData.tf.map((q: any, idx: number) => (
                <div key={idx} className="space-y-2 pl-2">
                  <p>
                    <span className="font-bold text-blue-700">Câu {idx + 1}. </span>
                    <span className="font-semibold">{q.question}</span>
                  </p>
                  <div className="pl-4">
                    <table className="w-full border-collapse border border-black text-[13px]">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-black p-1.5 text-left font-bold">Các phát biểu</th>
                          <th className="border border-black p-1.5 text-center font-bold w-16">Đúng</th>
                          <th className="border border-black p-1.5 text-center font-bold w-16">Sai</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(q.statements || []).map((st: any, sIdx: number) => (
                          <tr key={sIdx}>
                            <td className="border border-black p-1.5">
                              <span className="font-bold">{st.id}) </span>
                              {st.text}
                            </td>
                            <td className="border border-black p-1.5 text-center font-bold text-emerald-700">
                              {st.isTrue ? "Đ" : ""}
                            </td>
                            <td className="border border-black p-1.5 text-center font-bold text-rose-700">
                              {!st.isTrue ? "S" : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* III. Trả lời ngắn (nếu có - Toán) */}
          {Array.isArray(studyGuideData.shortAnswer) && studyGuideData.shortAnswer.length > 0 && (
            <div className="space-y-2.5">
              <p className="font-bold text-black">III. Trả lời ngắn</p>
              {studyGuideData.shortAnswer.map((q: any, idx: number) => (
                <div key={idx} className="pl-2">
                  <span className="font-bold text-blue-700">Câu {idx + 1}. </span>
                  <span>{q.question}</span>
                </div>
              ))}
            </div>
          )}

          {/* IV. Tự luận / Vận dụng */}
          {Array.isArray(studyGuideData.applied) && studyGuideData.applied.length > 0 && (
            <div className="space-y-3">
              <p className="font-bold text-black">
                {Array.isArray(studyGuideData.shortAnswer) && studyGuideData.shortAnswer.length > 0
                  ? "IV. Bài tập Tự luận & Vận dụng"
                  : "III. Bài tập Tự luận & Vận dụng"}
              </p>
              {studyGuideData.applied.map((q: any, idx: number) => (
                <div key={idx} className="pl-2 space-y-1.5">
                  <div className="flex items-start gap-1.5">
                    <span className="font-bold text-blue-700 shrink-0">Câu {idx + 1}.</span>
                    <div className="flex-1">{renderFormattedQuestion(q.question)}</div>
                  </div>
                  {q.practiceTable && <PracticeTableView table={q.practiceTable} />}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* PHẦN C: ĐÁP ÁN & HƯỚNG DẪN CHẤM */}
        <div className="space-y-3 pt-4 border-t-2 border-slate-300">
          <h3 className="font-bold text-[15px] uppercase text-black border-b border-slate-300 pb-1">
            PHẦN C. ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM
          </h3>

          {Array.isArray(studyGuideData.mcq) && studyGuideData.mcq.length > 0 && (
            <div>
              <p className="font-bold mb-1.5">I. Đáp án Trắc nghiệm nhiều lựa chọn</p>
              <div className="flex flex-wrap gap-1.5 text-[12.5px]">
                {studyGuideData.mcq.map((q: any, idx: number) => (
                  <span
                    key={idx}
                    className="inline-flex items-center border border-slate-400 rounded px-2 py-0.5 bg-slate-50"
                  >
                    <strong className="mr-1">{idx + 1}.</strong>
                    <span className="font-bold text-blue-700">{q.correctAnswer}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(studyGuideData.shortAnswer) && studyGuideData.shortAnswer.length > 0 && (
            <div>
              <p className="font-bold mb-1">II. Đáp án Trả lời ngắn</p>
              <div className="space-y-1 pl-2 text-[13.5px]">
                {studyGuideData.shortAnswer.map((q: any, idx: number) => (
                  <p key={idx}>
                    <strong>Câu {idx + 1}:</strong>{" "}
                    <span className="font-bold text-blue-700">
                      {q.answer} {q.unit || ""}
                    </span>
                    {q.explanation ? ` — ${q.explanation}` : ""}
                  </p>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(studyGuideData.applied) && studyGuideData.applied.length > 0 && (
            <div className="space-y-2">
              <p className="font-bold">Hướng dẫn giải Tự luận / Vận dụng</p>
              {studyGuideData.applied.map((q: any, idx: number) => (
                <div key={idx} className="pl-2 border-l-2 border-emerald-400 ml-1 space-y-1 text-[13.5px]">
                  <p className="font-bold text-blue-800">Câu {idx + 1}:</p>
                  <p className="whitespace-pre-line text-black">{q.answer}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
