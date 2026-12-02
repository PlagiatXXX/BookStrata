import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { TrendingUp, Heart, Layers } from "lucide-react";
import { getPublicTierLists, type TierListShort } from "@/lib/tierListApi";
import { proxyImageUrl } from "@/utils/imageProxy";
import { booksCountText } from "@/lib/plural";
import "./TrendingNow.css";

function CommunityTierCard({ item }: { item: TierListShort }) {
  const author = item.user?.username || item.authorName || "Читатель";
  const href = `/tier-lists/${item.slug || item.id}`;

  return (
    <Link to={href} className="trending-card group bg-slate-900/80 border border-white/10">
      {item.coverImageUrl ? (
        <img
          src={proxyImageUrl(item.coverImageUrl, 480)}
          alt={item.title}
          className="trending-card__img"
          loading="lazy"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-linear-to-br from-cyan-950/80 via-slate-900 to-indigo-950/80 text-cyan-300/70">
          <Layers size={32} />
          {item.booksCount != null && item.booksCount > 0 && (
            <span className="text-xs font-medium text-white/60">
              {booksCountText(item.booksCount)}
            </span>
          )}
        </div>
      )}
      <div className="trending-card__overlay" />
      <div className="trending-card__content">
        <span className="trending-card__source">
          <span>{author}</span>
          {item.likesCount != null && item.likesCount > 0 && (
            <span className="inline-flex items-center gap-1 ml-2 text-rose-300">
              <Heart size={10} fill="currentColor" />
              {item.likesCount}
            </span>
          )}
        </span>
        <p className="trending-card__title">{item.title}</p>
      </div>
    </Link>
  );
}

export function PopularCommunityTierLists() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", "communityTierLists"],
    queryFn: () => getPublicTierLists(1, 4, "likes"),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const items = data?.data ?? [];

  if (isLoading || items.length === 0) return null;

  return (
    <section className="trending-now">
      <div className="trending-now__container">
        <div className="trending-now__header">
          <h2 className="trending-now__title">
            <TrendingUp size={20} />
            Популярные тир-листы сообщества
          </h2>
          <Link to="/templates?section=public" className="trending-now__link">
            Все тир-листы →
          </Link>
        </div>

        <div className="trending-now__grid">
          {items.slice(0, 4).map((item) => (
            <CommunityTierCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
