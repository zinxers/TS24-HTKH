function Blocks({ cards }: { cards: number }) {
  return (
    <>
      {cards > 0 && (
        <div className="sk-cards">
          {Array.from({ length: cards }, (_, i) => (
            <span key={i} className="sk" />
          ))}
        </div>
      )}
      <div className="sk-tbl">
        <span className="sk" style={{ width: '40%' }} />
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="sk" />
        ))}
        <span className="sk" style={{ width: '70%' }} />
      </div>
      {/* CSS cho hiện sau 2 giây. */}
      <p className="sk-slow">Mạng chậm, vẫn đang tải…</p>
    </>
  );
}

/** Khung chờ khi chưa có người dùng: tiêu đề + 4 thẻ + 1 bảng. */
export function PageSkeleton() {
  return (
    <div className="skel" role="status" aria-busy="true" aria-label="Đang tải">
      <span className="sk sk-title" />
      <Blocks cards={4} />
    </div>
  );
}

/** Khung chờ phần nội dung, khi màn hình đã có tiêu đề: `cards` thẻ số + 1 bảng. */
export function ContentSkeleton({ cards = 0 }: { cards?: number }) {
  return (
    <div className="skel" role="status" aria-busy="true" aria-label="Đang tải">
      <Blocks cards={cards} />
    </div>
  );
}
