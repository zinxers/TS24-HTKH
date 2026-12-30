/** Web Locks tối thiểu cho jsdom (không có sẵn): khóa giữ tới khi promise của callback xong. Trả hàm gỡ. */
export function installFakeLocks(): () => void {
  const held: { name: string }[] = [];
  const locks = {
    request: async (name: string, _options: unknown, callback: () => Promise<void>) => {
      const lock = { name };
      held.push(lock);
      await callback();
      held.splice(held.indexOf(lock), 1);
    },
    query: async () => ({ held: [...held], pending: [] }),
  };
  Object.defineProperty(navigator, 'locks', { value: locks, configurable: true });
  return () => void Reflect.deleteProperty(navigator, 'locks');
}
