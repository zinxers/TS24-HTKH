export type Sort = { col: string; desc: boolean } | null;

/** `text`: so theo bảng chữ cái tiếng Việt, bấm lần đầu tăng dần. Cột số bấm lần đầu giảm dần. */
export interface SortCol<R> {
  name: string;
  value: (r: R) => string | number;
  text?: boolean;
}

/** null = thứ tự API. Bằng nhau thì giữ thứ tự API (sort ổn định). */
export function sortRows<R>(rows: R[], cols: SortCol<R>[], sort: Sort): R[] {
  const col = cols.find((c) => c.name === sort?.col);
  if (!sort || !col) return rows;
  const cmp = (a: R, b: R) =>
    col.text ? String(col.value(a)).localeCompare(String(col.value(b)), 'vi') : Number(col.value(a)) - Number(col.value(b));
  return [...rows].sort((a, b) => (sort.desc ? cmp(b, a) : cmp(a, b)));
}

/** Hàng tiêu đề bấm để sắp xếp; bấm lại thì đảo chiều. Cột đầu là cột tên. */
export function SortHead<R>({ cols, sort, onSort }: { cols: SortCol<R>[]; sort: Sort; onSort: (next: Sort) => void }) {
  return (
    <tr>
      {cols.map(({ name, text }, i) => {
        const dir = sort?.col === name ? (sort.desc ? 'descending' : 'ascending') : undefined;
        return (
          <th key={name} scope="col" className={i === 0 ? 'name' : text ? 'txt' : undefined} aria-sort={dir}>
            <button type="button" onClick={() => onSort({ col: name, desc: dir ? dir === 'ascending' : !text })}>
              {name}
              <span className="arr" aria-hidden="true">
                {dir && (dir === 'descending' ? '↓' : '↑')}
              </span>
            </button>
          </th>
        );
      })}
    </tr>
  );
}
