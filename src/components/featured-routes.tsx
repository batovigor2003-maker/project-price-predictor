'use client';

import { useId, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cityFlag, cityName } from '@/lib/demo-data';
import type { StoryRoute } from '@/lib/home-stories';

export function FeaturedRoutes<T extends StoryRoute & { id: number }>({
  routes,
  onSelect,
}: {
  routes: T[];
  onSelect: (route: T) => void;
}) {
  const carouselRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  function moveCarousel(direction: -1 | 1) {
    const track = carouselRef.current;
    if (!track) return;
    track.scrollBy({
      left: direction * track.clientWidth * 0.75,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }

  return (
    <section className="pt-4 sm:pt-6" aria-labelledby={titleId}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-xl font-semibold">
          Что ищут другие 👀
        </h2>
        <div className="hidden gap-2 sm:flex">
          <button
            type="button"
            aria-label="Предыдущие маршруты"
            onClick={() => moveCarousel(-1)}
            className="carousel-arrow"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            aria-label="Следующие маршруты"
            onClick={() => moveCarousel(1)}
            className="carousel-arrow"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
      <div
        ref={carouselRef}
        className="carousel-track -mx-1 flex snap-x snap-mandatory scroll-px-1 gap-2 overflow-x-auto p-1 sm:gap-3"
      >
        {routes.map((ticket) => {
          const flag = cityFlag(ticket.destinationCode);
          return (
            <button
              key={ticket.id}
              type="button"
              onClick={() => onSelect(ticket)}
              className="carousel-card inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 whitespace-nowrap px-3.5 sm:min-h-12 sm:px-5"
            >
              {flag && (
                <span aria-hidden="true" className="text-base leading-none sm:text-xl">
                  {flag}
                </span>
              )}
              <span className="text-sm font-semibold">
                {cityName(ticket.originCode)} — {cityName(ticket.destinationCode)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
