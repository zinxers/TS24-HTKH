import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { scheduleSheetName, type ScheduleWorkbookData } from './schedule-common';
import { scheduleSheetXml } from './schedule-sheet';
import { scheduleSummarySheetXml, summaryBlock3 } from './schedule-summary-sheet';

const TEMPLATE_SHEET = 'Lịch T12.2026';

/** Điền mẫu lich-lam-viec.xlsx: 2 sheet, đổi tên sheet 1 theo tháng, biểu đồ trỏ đúng khối 3. */
export function scheduleWorkbook(template: Uint8Array, d: ScheduleWorkbookData): Uint8Array {
  const files = unzipSync(template);
  const read = (p: string) => {
    const f = files[p];
    if (!f) throw new Error(`Không thấy ${p} trong file mẫu`);
    return strFromU8(f);
  };
  const name = scheduleSheetName(d.plan.month);
  const xmlName = name.replace(/&/g, '&amp;');
  files['xl/workbook.xml'] = strToU8(
    read('xl/workbook.xml').replace(`name="${TEMPLATE_SHEET}"`, `name="${xmlName}"`),
  );
  if (files['docProps/app.xml'])
    files['docProps/app.xml'] = strToU8(read('docProps/app.xml').replace(TEMPLATE_SHEET, xmlName));
  files['xl/worksheets/sheet1.xml'] = strToU8(
    scheduleSheetXml(read('xl/worksheets/sheet1.xml'), d),
  );
  files['xl/worksheets/sheet2.xml'] = strToU8(
    scheduleSummarySheetXml(read('xl/worksheets/sheet2.xml'), d, name),
  );
  const { title, header, first, last } = summaryBlock3(d.plan.weeks.length, d.plan.people.length);
  if (files['xl/charts/chart1.xml']) {
    files['xl/charts/chart1.xml'] = strToU8(
      read('xl/charts/chart1.xml')
        .replace(/\$([A-E])\$38:\$\1\$41/g, (_m, c: string) => `$${c}$${first}:$${c}$${last}`)
        .replace(/\$([A-E])\$37(?!\d)/g, (_m, c: string) => `$${c}$${header}`),
    );
  }
  if (files['xl/drawings/drawing1.xml']) {
    files['xl/drawings/drawing1.xml'] = strToU8(
      read('xl/drawings/drawing1.xml').replace(
        /<xdr:row>\d+<\/xdr:row>/,
        `<xdr:row>${title - 1}</xdr:row>`,
      ),
    );
  }
  return zipSync(files, { level: 6 });
}
