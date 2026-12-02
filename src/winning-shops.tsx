import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ExternalLink, MapPin } from "lucide-react";
import type { WinningShops } from "../shared/domain";
import { publishedCandidate } from "../shared/domain";
import { useApi, timeLabel } from "./lib";

function ShopListViewport({
  rank,
  children,
}: {
  rank: 1 | 2;
  children: ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [scrollable, setScrollable] = useState(false);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const list = listRef.current;
    if (!viewport || !list) return;

    const measure = () =>
      setScrollable(viewport.scrollHeight > viewport.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={viewportRef}
      className="shop-list"
      data-scrollable={scrollable || undefined}
      role="region"
      aria-label={rank + "등 당첨 판매처"}
      tabIndex={scrollable ? 0 : undefined}
    >
      <ul ref={listRef}>{children}</ul>
    </div>
  );
}

function ShopList({ round }: { round: number }) {
  const [rank, setRank] = useState<1 | 2>(1);
  const { data, error } = useApi<WinningShops>(
    "/draws/" + round + "/shops",
    15 * 60_000,
  );
  const selected = data?.ranks.find((item) => item.rank === rank);
  return (
    <div className="shop-content">
      <div className="shop-filters" role="group" aria-label="당첨 판매점 등위">
        {([1, 2] as const).map((n) => (
          <button
            type="button"
            className="filter-chip"
            key={n}
            aria-pressed={rank === n}
            onClick={() => setRank(n)}
          >
            {n}등
          </button>
        ))}
        {selected?.complete && (
          <span>
            당첨 {selected.expected}게임 · 판매처 {selected.shops.length}곳
          </span>
        )}
      </div>
      {error && <p role="status">{error}</p>}
      {!selected ? (
        !error && <p role="status">판매점을 확인하고 있습니다.</p>
      ) : (
        <>
          {!selected.complete && (
            <p role="status">
              {data?.failed
                ? "동행복권 판매점 조회가 지연되고 있습니다."
                : round < publishedCandidate() - 1
                  ? "이 회차의 공식 판매점 목록이 확인되지 않았습니다."
                  : "공식 판매점 자료를 기다리고 있습니다."}
              {selected.shops.length > 0 && " 이전에 확인한 목록입니다."}
              {data?.checkedAt && (
                <small className="shop-check-time">
                  최근 확인 {timeLabel(new Date(data.checkedAt).toISOString())}
                </small>
              )}
            </p>
          )}
          {selected.complete && !selected.shops.length && (
            <p>해당 등위 당첨 게임이 없습니다.</p>
          )}
          {selected.shops.length > 0 && (
            <ShopListViewport key={rank} rank={rank}>
              {selected.shops.map((shop) => (
                <li key={shop.id}>
                  <div>
                    <strong>{shop.name}</strong>
                    {shop.games > 1 && (
                      <span className="shop-meta"> {shop.games}게임</span>
                    )}
                    {shop.methods.length > 0 && (
                      <span className="shop-meta">
                        {" "}
                        · {shop.methods.join("·")}
                      </span>
                    )}
                    <small>
                      {shop.online
                        ? "온라인 판매"
                        : shop.address || "주소 미제공"}
                    </small>
                  </div>
                  {!shop.online && shop.mapQuery && (
                    <a
                      className="text-link shop-map"
                      href={
                        "https://map.naver.com/p/search/" +
                        encodeURIComponent(shop.mapQuery)
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={shop.name + " 네이버 지도 열기 (새 창)"}
                    >
                      네이버 지도 <ExternalLink size={13} />
                    </a>
                  )}
                </li>
              ))}
            </ShopListViewport>
          )}
        </>
      )}
      <a
        className="text-link shop-source"
        href={`https://www.dhlottery.co.kr/wnprchsplcsrch/home?ltGds=lt645&ltEpsd=${round}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        동행복권 공식 판매점 조회 <ExternalLink size={13} />
      </a>
    </div>
  );
}
export function WinningShopPanel({ round }: { round: number }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="winning-shops"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <MapPin size={16} />이 회차 당첨 판매점
        <ChevronDown size={16} />
      </summary>
      {open && <ShopList round={round} key={round} />}
    </details>
  );
}
