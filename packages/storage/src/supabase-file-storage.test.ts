import { describe, expect, it, vi } from 'vitest';
import { StorageError } from './file-storage';
import { SupabaseFileStorage } from './supabase-file-storage';

const URL_ = 'https://noi-bo.example.test';
const KEY = 'khoa-bi-mat';
const PATH = 'u1/k1.jpg';
const BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0x01]);
const config = () => ({ url: URL_, serviceRoleKey: KEY, bucket: 'avatars' });

type Call = [input: string, init: RequestInit];

function setup(respond: (...call: Call) => Response | Promise<Response>, timeoutMs?: number) {
  const calls: Call[] = [];
  const fetchFn = (async (input: string, init: RequestInit) => {
    calls.push([input, init]);
    return respond(input, init);
  }) as typeof fetch;
  return { storage: new SupabaseFileStorage(config, fetchFn, timeoutMs), calls };
}

const json = (status: number, body: unknown) => Response.json(body, { status });

async function failure(p: Promise<unknown>): Promise<StorageError> {
  const e = await p.then(() => undefined, (x: unknown) => x);
  expect(e).toBeInstanceOf(StorageError);
  return e as StorageError;
}

function expectNoSecret(e: Error) {
  const text = `${e.message} ${e.stack} ${String(e.cause)}`;
  expect(text).not.toContain(URL_);
  expect(text).not.toContain('noi-bo');
  expect(text).not.toContain(KEY);
}

describe('put', () => {
  it('POST đúng đường dẫn, header và nội dung, không ghi đè, không theo chuyển hướng', async () => {
    const { storage, calls } = setup(() => json(200, { Key: 'x' }));
    await storage.put(PATH, BYTES, 'image/jpeg');
    const [url, init] = calls[0]!;
    expect(url).toBe(`${URL_}/storage/v1/object/avatars/u1/k1.jpg`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      apikey: KEY,
      authorization: `Bearer ${KEY}`,
      'content-type': 'image/jpeg',
      'x-upsert': 'false',
    });
    expect(init.body).toEqual(BYTES);
    expect(init.redirect).toBe('error');
  });

  it('url có dấu / cuối vẫn ra đúng đường dẫn', async () => {
    const fetchFn = vi.fn(async () => json(200, {}));
    const storage = new SupabaseFileStorage(() => ({ ...config(), url: `${URL_}/` }), fetchFn as typeof fetch);
    await storage.put(PATH, BYTES, 'image/jpeg');
    expect(fetchFn).toHaveBeenCalledWith(`${URL_}/storage/v1/object/avatars/u1/k1.jpg`, expect.anything());
  });

  it('file đã có (409) → StorageError', async () => {
    const { storage } = setup(() => json(400, { statusCode: '409', error: 'Duplicate', message: 'đã có' }));
    expectNoSecret(await failure(storage.put(PATH, BYTES, 'image/jpeg')));
  });
});

describe('get', () => {
  it('trả bytes, gọi đường dẫn cần khóa', async () => {
    const { storage, calls } = setup(() => new Response(BYTES));
    expect(await storage.get(PATH)).toEqual(BYTES);
    const [url, init] = calls[0]!;
    expect(url).toBe(`${URL_}/storage/v1/object/authenticated/avatars/u1/k1.jpg`);
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({ apikey: KEY, authorization: `Bearer ${KEY}` });
  });

  it('không có file: HTTP 404, hoặc HTTP 400 kèm statusCode "404" → null', async () => {
    expect(await setup(() => new Response('', { status: 404 })).storage.get(PATH)).toBeNull();
    expect(await setup(() => json(400, { statusCode: '404', error: 'not_found' })).storage.get(PATH)).toBeNull();
  });

  it('thiếu bucket không bị coi là không có file', async () => {
    const body = { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found', code: 'NoSuchBucket' };
    const bodies = [body, { ...body, code: undefined }, { ...body, error: 'đổi câu chữ' }];
    for (const status of [400, 404]) for (const b of bodies) {
      const e = await failure(setup(() => json(status, b)).storage.get(PATH));
      expect(e.message).toBe('Kho file thiếu bucket');
      expectNoSecret(e);
    }
  });

  it('HTTP 400 khác → StorageError', async () => {
    await failure(setup(() => json(400, { statusCode: '400' })).storage.get(PATH));
    await failure(setup(() => new Response('không phải json', { status: 400 })).storage.get(PATH));
  });
});

describe('remove', () => {
  it('chờ tối đa 3 giây, ngắn hơn put và get', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const { storage } = setup(() => json(200, []));
    await storage.put(PATH, BYTES, 'image/jpeg');
    await storage.remove(PATH);
    expect(timeout.mock.calls).toEqual([[10_000], [3_000]]);
    timeout.mockRestore();
  });

  it('DELETE theo danh sách, không có file (trả []) vẫn thành công', async () => {
    const { storage, calls } = setup(() => json(200, []));
    await storage.remove(PATH);
    const [url, init] = calls[0]!;
    expect(url).toBe(`${URL_}/storage/v1/object/avatars`);
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(init.body as string)).toEqual({ prefixes: [PATH] });
    expect(init.headers).toMatchObject({ apikey: KEY, 'content-type': 'application/json' });
  });
});

describe('lỗi không lộ khóa hay URL nội bộ', () => {
  const ops = (s: SupabaseFileStorage) => [s.put(PATH, BYTES, 'image/jpeg'), s.get(PATH), s.remove(PATH)];

  it('HTTP 500', async () => {
    const { storage } = setup(() => json(500, { message: `${URL_} ${KEY}` }));
    for (const p of ops(storage)) expectNoSecret(await failure(p));
  });

  it('lỗi mạng', async () => {
    const { storage } = setup(() => Promise.reject(new TypeError(`fetch failed ${URL_} ${KEY}`)));
    for (const p of ops(storage)) expectNoSecret(await failure(p));
  });

  it('hết giờ khi chờ phản hồi', async () => {
    const { storage } = setup(
      (_url, init) => new Promise((_ok, fail) => init.signal!.addEventListener('abort', () => fail(init.signal!.reason))),
      20,
    );
    expectNoSecret(await failure(storage.get(PATH)));
  });

  it('hết giờ khi đang đọc body', async () => {
    const { storage } = setup(
      (_url, init) =>
        new Response(
          new ReadableStream({
            start(c) {
              c.enqueue(BYTES);
              init.signal!.addEventListener('abort', () => c.error(init.signal!.reason));
            },
          }),
        ),
      20,
    );
    expectNoSecret(await failure(storage.get(PATH)));
  });
});

describe('cấu hình đọc lười', () => {
  it('constructor không gọi config; gọi ở lần dùng đầu tiên, một lần', async () => {
    const lazy = vi.fn(config);
    const storage = new SupabaseFileStorage(lazy, (async () => json(200, [])) as typeof fetch);
    expect(lazy).not.toHaveBeenCalled();
    await storage.remove(PATH);
    await storage.remove(PATH);
    expect(lazy).toHaveBeenCalledTimes(1);
  });

  it('config ném lỗi thì lỗi đó đi thẳng ra, không gọi mạng', async () => {
    const fetchFn = vi.fn();
    const storage = new SupabaseFileStorage(() => {
      throw new Error('Thiếu biến môi trường SUPABASE_URL');
    }, fetchFn);
    await expect(storage.get(PATH)).rejects.toThrow('Thiếu biến môi trường SUPABASE_URL');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
