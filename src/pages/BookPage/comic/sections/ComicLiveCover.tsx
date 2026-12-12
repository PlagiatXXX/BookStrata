import { useEffect, useRef, useState, type Ref } from "react";
import { Sparkles } from "lucide-react";
import { parseAnimatedCoverUrl } from "@/utils/animatedCover";
import { ComicButton, ComicSticker } from "../ui/ComicPrimitives";

interface ComicLiveCoverProps {
  coverImageUrl: string;
  liveVideoUrl?: string | null;
  title: string;
  author?: string | null;
  ageRating?: string | null;
  publishedYear?: number | null;
  seriesOrder?: number | null;
  hasSeries?: boolean;
  /** Внешний ref на рамку обложки (React 19: ref как prop) — источник полёта на полку */
  ref?: Ref<HTMLDivElement>;
}

export function ComicLiveCover({
  coverImageUrl,
  liveVideoUrl,
  title,
  author,
  ageRating,
  publishedYear,
  seriesOrder,
  hasSeries,
  ref,
}: ComicLiveCoverProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mobileTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isHovered, setIsHovered] = useState(false);
  const [isPlayingMobile, setIsPlayingMobile] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [reducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [canHover, setCanHover] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(hover: hover) and (pointer: fine)").matches
      : true,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hoverQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    const onHoverChange = (e: MediaQueryListEvent) => setCanHover(e.matches);
    hoverQuery.addEventListener("change", onHoverChange);
    return () => hoverQuery.removeEventListener("change", onHoverChange);
  }, []);

  useEffect(() => {
    return () => {
      if (mobileTimerRef.current) {
        clearTimeout(mobileTimerRef.current);
      }
    };
  }, []);

  const hasLiveVideo = Boolean(coverImageUrl && liveVideoUrl && !reducedMotion);

  const handleMouseEnter = () => {
    if (!hasLiveVideo || !canHover || isPlayingMobile) return;
    setIsHovered(true);
    const video = videoRef.current;
    if (video) {
      video.loop = true;
      video.play().catch(() => {});
    }
  };

  const handleMouseLeave = () => {
    if (!hasLiveVideo || !canHover || isPlayingMobile) return;
    setIsHovered(false);
    const video = videoRef.current;
    if (video) {
      video.pause();
    }
  };

  const stopMobilePlayback = () => {
    if (mobileTimerRef.current) {
      clearTimeout(mobileTimerRef.current);
      mobileTimerRef.current = null;
    }
    setIsPlayingMobile(false);
    setIsHovered(false);

    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
      video.loop = false;
    }
  };

  const handleMobilePlay = () => {
    const video = videoRef.current;
    if (!video || !hasLiveVideo || isPlayingMobile) return;

    if (mobileTimerRef.current) {
      clearTimeout(mobileTimerRef.current);
    }

    video.loop = false;
    video.currentTime = 0;
    setIsHovered(false);
    setIsPlayingMobile(true);

    video.play().catch(() => {
      stopMobilePlayback();
    });

    const duration =
      (video.duration && !Number.isNaN(video.duration) ? video.duration : 5.1) *
      1000;
    mobileTimerRef.current = setTimeout(() => {
      stopMobilePlayback();
    }, duration + 300);
  };

  const isVideoVisible = (isHovered || isPlayingMobile) && isVideoReady && !reducedMotion;
  const parsedVideo = hasLiveVideo && liveVideoUrl
    ? parseAnimatedCoverUrl(liveVideoUrl)
    : null;

  return (
    <div>
      <div
        ref={ref}
        className={`bpc-cover-frame ${hasLiveVideo ? "cursor-pointer" : ""}`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {ageRating && (
          <ComicSticker
            color="magenta"
            rotate={6}
            className="absolute -top-3 -right-2 sm:-right-3 z-30"
          >
            {ageRating}
          </ComicSticker>
        )}
        {publishedYear && (
          <ComicSticker
            color="yellow"
            rotate={-6}
            className="absolute top-[16%] -left-2 sm:-left-4 z-30"
          >
            {publishedYear}
          </ComicSticker>
        )}
        {hasSeries && seriesOrder != null && (
          <ComicSticker
            color="violet"
            rotate={4}
            className="absolute bottom-[12%] -right-2 sm:-right-3 z-30"
          >
            Цикл №
            {Number.isInteger(seriesOrder)
              ? seriesOrder
              : String(seriesOrder).replace(".", ",")}
          </ComicSticker>
        )}

        <div className="bpc-cover-art aspect-2/3">
          {coverImageUrl ? (
            <>
              <img
                src={coverImageUrl}
                alt={`Обложка книги «${title}»`}
                className="w-full h-full object-cover relative z-10"
                fetchPriority="high"
              />
              {parsedVideo && (
                <video
                  ref={videoRef}
                  src={parsedVideo.cleanUrl}
                  playsInline
                  muted
                  preload="none"
                  aria-hidden="true"
                  tabIndex={-1}
                  onCanPlay={() => setIsVideoReady(true)}
                  onPlaying={() => setIsVideoReady(true)}
                  onEnded={stopMobilePlayback}
                  style={{ objectPosition: parsedVideo.objectPosition }}
                  className={`absolute inset-0 w-full h-full object-cover z-20 pointer-events-none transition-opacity duration-500 ease-out ${
                    isVideoVisible ? "opacity-100" : "opacity-0"
                  }`}
                />
              )}
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-linear-to-br from-(--bpc-grape) to-(--bpc-magenta)">
              <span className="bpc-font-comic text-xl text-(--bpc-yellow) bpc-shadow-sm">
                {title}
              </span>
              {author && (
                <span className="mt-2 text-xs text-white/80">{author}</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Подсказка для десктопа */}
      {hasLiveVideo && (
        <div
          className={`hidden md:flex items-center justify-center gap-1.5 mt-4 px-3 py-1 border-2 border-(--bpc-yellow)/50 bg-black/35 text-[11px] text-(--bpc-yellow) transition-opacity duration-300 pointer-events-none ${
            isHovered ? "opacity-0" : "opacity-100"
          }`}
        >
          <Sparkles size={13} className="shrink-0" />
          <span className="font-semibold">Наведи на обложку — она оживёт!</span>
        </div>
      )}

      {/* Мобильная кнопка «Оживить обложку» */}
      {hasLiveVideo && (
        <div className="md:hidden mt-4 flex justify-center">
          <ComicButton
            variant="mini"
            onClick={handleMobilePlay}
            disabled={isPlayingMobile}
            aria-label="Оживить обложку книги"
            className="!border-(--bpc-yellow) !text-(--bpc-yellow) disabled:opacity-70"
          >
            <Sparkles
              size={14}
              className={isPlayingMobile ? "animate-spin" : ""}
            />
            {isPlayingMobile ? "Обложка оживает..." : "Оживить обложку"}
          </ComicButton>
        </div>
      )}
    </div>
  );
}
