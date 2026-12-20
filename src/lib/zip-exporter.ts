import JSZip from "jszip";
import { saveAs } from "file-saver";
import { buildExamDocxBlob, StudyGuideData } from "./docx-generator";
import { buildStudyGuideDocxBlob } from "./docx-study-guide";
import { buildShortBundleZipName, ShortNameMeta } from "./export-naming";

export interface BundleExportOptions {
  examData?: any | null;
  studyGuideData?: StudyGuideData | null;
  meta: ShortNameMeta;
}

export interface BundleExportResult {
  zipFilename: string;
  includedFiles: string[];
}

export async function exportFullBundleZip({
  examData,
  studyGuideData,
  meta,
}: BundleExportOptions): Promise<BundleExportResult> {
  if (!examData && !studyGuideData) {
    throw new Error("Chưa có dữ liệu Đề thi hoặc Đề cương ôn tập để nén.");
  }

  const zip = new JSZip();
  const includedFiles: string[] = [];

  if (examData) {
    const variants: any[] = Array.isArray(examData.examVariants) ? examData.examVariants : [];
    const hasMultipleVariants = variants.length > 1;

    // 1. Full combined dossier (Ma trận + Đặc tả + Tất cả các mã đề + Đáp án)
    const fullExam = await buildExamDocxBlob(
      examData,
      undefined,
      hasMultipleVariants ? "Trọn bộ" : undefined
    );
    zip.file(fullExam.filename, fullExam.blob);
    includedFiles.push(fullExam.filename);

    // 2. If multiple exam codes exist, also include separate Word files per code for quick printing
    if (hasMultipleVariants) {
      for (const v of variants) {
        if (!v?.code) continue;
        const single = await buildExamDocxBlob(examData, v.code);
        zip.file(single.filename, single.blob);
        includedFiles.push(single.filename);
      }
    }
  }

  if (studyGuideData) {
    const sg = await buildStudyGuideDocxBlob(studyGuideData);
    zip.file(sg.filename, sg.blob);
    includedFiles.push(sg.filename);
  }

  const zipFilename = buildShortBundleZipName(meta, !examData && Boolean(studyGuideData));
  const zipBlob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  saveAs(zipBlob, zipFilename);

  return { zipFilename, includedFiles };
}
