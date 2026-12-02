import { getContainer } from '@ts24-htkh/core';
import { scheduleFileQuerySchema, yearMonthSchema } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { parseVi } from '../../../_lib/parse-vi';
import { requireUser } from '../../../_lib/require-user';

interface Ctx {
  params: Promise<{ month: string }>;
}

export function GET(req: Request, { params }: Ctx): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const month = parseVi(yearMonthSchema, (await params).month);
    const q = new URL(req.url).searchParams;
    const { version } = parseVi(scheduleFileQuerySchema, {
      version: q.get('version') ?? undefined,
    });
    const { fileName, bytes } = await getContainer().scheduleService.file(user, month, version);
    // Tên file chỉ có ký tự ASCII; vẫn gửi filename* cho thống nhất với file đối soát.
    return new Response(bytes as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Cache-Control': 'no-store',
      },
    });
  });
}
