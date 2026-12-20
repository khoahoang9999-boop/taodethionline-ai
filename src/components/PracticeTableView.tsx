import React from "react";

export interface PracticeTable {
  type?: "spreadsheet" | "document";
  title?: string;
  headers: string[];
  rows: string[][];
  caption?: string;
}

interface PracticeTableViewProps {
  table: PracticeTable;
  compact?: boolean;
}

const getExcelColumnLetter = (idx: number): string => {
  let n = idx;
  let result = "";
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
};

const isNumericCell = (val: string): boolean => {
  const s = (val || "").trim();
  if (!s) return false;
  return /^[+-]?\d+([.,]\d+)?%?$/.test(s);
};

export default function PracticeTableView({ table, compact = false }: PracticeTableViewProps) {
  if (!table || (!Array.isArray(table.headers) && !Array.isArray(table.rows))) {
    return null;
  }

  const headers = Array.isArray(table.headers) ? table.headers : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const colCount = Math.max(
    headers.length,
    ...rows.map((r) => (Array.isArray(r) ? r.length : 0)),
    1
  );

  const isSpreadsheet = table.type !== "document";
  const hasTitle = Boolean(table.title && table.title.trim());

  const padRow = (row: string[]) => {
    const arr = Array.isArray(row) ? [...row] : [];
    while (arr.length < colCount) arr.push("");
    return arr.slice(0, colCount);
  };

  const paddedHeaders = headers.length > 0 ? padRow(headers) : [];
  const fontSizeClass = compact ? "text-[11px]" : "text-[12.5px]";
  const cellPadClass = compact ? "px-1.5 py-1" : "px-2 py-1";

  if (isSpreadsheet) {
    let currentRowNum = 1;
    const titleRowNum = hasTitle ? currentRowNum++ : null;
    const headerRowNum = paddedHeaders.length > 0 ? currentRowNum++ : null;

    return (
      <div className="my-2.5 flex flex-col items-center w-full">
        <div className="w-full overflow-x-auto flex justify-center">
          <table
            className={`border-collapse border border-slate-500 bg-white text-black ${fontSizeClass} min-w-[78%] max-w-full`}
            style={{ fontFamily: '"Times New Roman", Times, serif' }}
          >
            <thead>
              {/* Excel Column Letters Row: A, B, C... */}
              <tr className="bg-slate-200 text-slate-700 font-sans text-[11px] font-bold">
                <th className="border border-slate-400 w-7 bg-slate-200 select-none text-center px-1 py-0.5" />
                {Array.from({ length: colCount }).map((_, cIdx) => (
                  <th
                    key={cIdx}
                    className="border border-slate-400 text-center px-2 py-0.5 font-semibold"
                  >
                    {getExcelColumnLetter(cIdx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Optional Merged Title Row (Row 1) */}
              {hasTitle && titleRowNum !== null && (
                <tr>
                  <td className="border border-slate-400 bg-slate-200 text-slate-700 font-sans text-[11px] font-semibold text-center px-1 py-0.5">
                    {titleRowNum}
                  </td>
                  <td
                    colSpan={colCount}
                    className={`border border-slate-400 text-center font-bold uppercase text-blue-950 bg-blue-50/40 ${cellPadClass}`}
                  >
                    {table.title}
                  </td>
                </tr>
              )}

              {/* Column Headers Row */}
              {paddedHeaders.length > 0 && headerRowNum !== null && (
                <tr className="bg-emerald-50 font-bold text-center">
                  <td className="border border-slate-400 bg-slate-200 text-slate-700 font-sans text-[11px] font-semibold text-center px-1 py-0.5">
                    {headerRowNum}
                  </td>
                  {paddedHeaders.map((h, hIdx) => (
                    <td
                      key={hIdx}
                      className={`border border-slate-400 text-center font-bold text-black ${cellPadClass}`}
                    >
                      {h}
                    </td>
                  ))}
                </tr>
              )}

              {/* Data Rows */}
              {rows.map((row, rIdx) => {
                const rowNum = currentRowNum + rIdx;
                const cells = padRow(row);
                return (
                  <tr key={rIdx} className="bg-white">
                    <td className="border border-slate-400 bg-slate-200 text-slate-700 font-sans text-[11px] font-semibold text-center px-1 py-0.5">
                      {rowNum}
                    </td>
                    {cells.map((cell, cIdx) => {
                      const trimmed = (cell ?? "").toString().trim();
                      const isFormulaPlaceholder = trimmed === "?" || trimmed === "??";
                      const isFirstColIndex = cIdx === 0 && isNumericCell(trimmed);
                      const alignClass = isFormulaPlaceholder || isFirstColIndex
                        ? "text-center"
                        : isNumericCell(trimmed)
                          ? "text-right"
                          : "text-left";
                      return (
                        <td
                          key={cIdx}
                          className={`border border-slate-400 ${cellPadClass} ${alignClass} ${
                            isFormulaPlaceholder
                              ? "font-bold text-blue-700 bg-amber-50/70"
                              : "text-black"
                          }`}
                        >
                          {trimmed}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {table.caption && (
          <p className="text-[12px] italic text-slate-600 mt-1 text-center">
            ({table.caption})
          </p>
        )}
      </div>
    );
  }

  // Word Document Table ("document")
  return (
    <div className="my-2.5 flex flex-col items-center w-full">
      {hasTitle && (
        <div
          className={`font-bold uppercase text-center text-black mb-1 ${
            compact ? "text-[12px]" : "text-[13px]"
          }`}
          style={{ fontFamily: '"Times New Roman", Times, serif' }}
        >
          {table.title}
        </div>
      )}
      <div className="w-full overflow-x-auto flex justify-center">
        <table
          className={`border-collapse border border-black bg-white text-black ${fontSizeClass} min-w-[78%] max-w-full`}
          style={{ fontFamily: '"Times New Roman", Times, serif' }}
        >
          {paddedHeaders.length > 0 && (
            <thead>
              <tr className="bg-slate-100 font-bold text-center">
                {paddedHeaders.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className={`border border-black text-center font-bold text-black ${cellPadClass}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((row, rIdx) => {
              const cells = padRow(row);
              return (
                <tr key={rIdx}>
                  {cells.map((cell, cIdx) => {
                    const trimmed = (cell ?? "").toString().trim();
                    const alignClass =
                      cIdx === 0 && isNumericCell(trimmed)
                        ? "text-center"
                        : isNumericCell(trimmed)
                          ? "text-right"
                          : "text-left";
                    return (
                      <td
                        key={cIdx}
                        className={`border border-black ${cellPadClass} ${alignClass} text-black`}
                      >
                        {trimmed}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {table.caption && (
        <p className="text-[12px] italic text-slate-600 mt-1 text-center">
          ({table.caption})
        </p>
      )}
    </div>
  );
}
