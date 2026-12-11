import { useCallback, useEffect, useRef, useState } from 'react';

/** Hộp đăng nhập TS24 dạng promise; nhiều nơi hỏi cùng lúc thì dùng chung một lần chờ. */
export function useLoginPrompt() {
  const [open, setOpen] = useState(false);
  const pending = useRef<{ promise: Promise<boolean>; resolve: (ok: boolean) => void } | null>(null);

  const ask = useCallback(() => {
    if (!pending.current) {
      let resolve!: (ok: boolean) => void;
      const promise = new Promise<boolean>((r) => (resolve = r));
      pending.current = { promise, resolve };
      setOpen(true);
    }
    return pending.current.promise;
  }, []);
  const done = useCallback((ok: boolean) => {
    setOpen(false);
    pending.current?.resolve(ok);
    pending.current = null;
  }, []);
  useEffect(() => () => pending.current?.resolve(false), []);
  return { open, ask, done };
}
