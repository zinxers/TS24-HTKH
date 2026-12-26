/** Trả file .xlsx để tải về. `asciiName` là tên cho trình duyệt cũ, cần khi `fileName` có dấu. */
export const xlsxResponse = ({ fileName, bytes }: { fileName: string; bytes: Uint8Array }, asciiName = fileName) =>
  new Response(bytes as BodyInit, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'Cache-Control': 'no-store',
    },
  });
