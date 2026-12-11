import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import { readSheet } from 'read-excel-file/browser';
import { buildScoreSheetRows, SCORE_SHEET_COLUMNS, type SheetCell } from '../core/score-sheet.ts';
import type { EvaluationReport } from '../types/workbench.ts';

const FAILED_ROW_COLOR = '#FDE2E1';
const HEADER_COLOR = '#EEF2FB';
const MANUAL_HEADER_COLOR = '#FFF4D6';
const MANUAL_COLUMN_COUNT = 6;
const COLUMN_WIDTHS = [38, 12, 40, 40, 40, 10, 10, 10, 12, 10, 18, 30, 10, 10, 10, 12, 30, 18];

/** 导出评分表：未通过的样本整行标红，人工评分列用浅黄表头区分。 */
export async function downloadScoreSheet(report: EvaluationReport): Promise<void> {
  const manualStart = SCORE_SHEET_COLUMNS.length - MANUAL_COLUMN_COUNT;
  const header: Row = SCORE_SHEET_COLUMNS.map((title, index) => ({ value: title, fontWeight: 'bold',
    backgroundColor: index >= manualStart ? MANUAL_HEADER_COLOR : HEADER_COLOR }));
  const rows: Row[] = buildScoreSheetRows(report).map(row => row.cells.map(value => ({ value: value ?? undefined, wrap: true,
    ...(row.passed ? {} : { backgroundColor: FAILED_ROW_COLOR }) })));
  await writeXlsxFile([header, ...rows], { columns: COLUMN_WIDTHS.map(width => ({ width })) }).toFile(`${report.topic}_评分表.xlsx`);
}

export async function readScoreSheet(file: File): Promise<SheetCell[][]> {
  return readSheet(file);
}
