'use client';

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowDown,
  ArrowDownRight,
  ArrowRight,
  Plane,
  Play,
  Share,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  forecastStories,
  homeStories,
  staticStoryDuration,
  type HomeStory,
  type StoryRoute,
} from '@/lib/home-stories';
import { Button } from './ui/button';
import {
  ForecastAdvice,
  PriceHistoryTrack,
  ProbabilityTrack,
  PurchaseLabel,
} from './price-check-results';
import { AirlineLogo } from './airline-logo';
import { PriceField } from './price-input';

const storyIcons = { blue: TrendingDown, coast: Plane, mint: ArrowDownRight, sky: Play };
const viewedStoryKey = (id: string) => `checkbilet:story-viewed:${id}`;

type StoryPosition = { index: number };

export function HomeStories({
  onRoute,
  onForm,
  coverLabels = false,
}: {
  onRoute?: (route: StoryRoute) => void;
  onForm?: () => void;
  coverLabels?: boolean;
}) {
  const stories = coverLabels ? forecastStories : homeStories;
  const [position, setPosition] = useState<StoryPosition | null>(null);
  const [viewed, setViewed] = useState<ReadonlySet<string>>(() => new Set());
  const activePosition = useRef<StoryPosition | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const screenRef = useRef<HTMLElement>(null);
  const keyboardInteraction = useRef(false);
  useEffect(() => {
    try {
      const saved = stories.filter(
        ({ id }) => window.localStorage.getItem(viewedStoryKey(id)) === '1',
      );
      setViewed((current) => new Set([...current, ...saved.map(({ id }) => id)]));
    } catch {
      // Browsers with storage disabled can still track views for the current screen.
    }
  }, [stories]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!position || !dialog) return;
    if (!dialog.open) dialog.showModal();
    screenRef.current?.focus({ preventScroll: true });
  }, [position]);

  function show(index: number) {
    const next = { index };
    activePosition.current = next;
    setPosition(next);
    const { id } = stories[index];
    setViewed((current) => (current.has(id) ? current : new Set([...current, id])));
    try {
      window.localStorage.setItem(viewedStoryKey(id), '1');
    } catch {
      // Keep the view mark in memory when browser storage is unavailable.
    }
  }

  function close(restoreFocus = true) {
    const trigger = restoreFocus ? triggerRef.current : null;
    trigger?.toggleAttribute('data-pointer-restored', !keyboardInteraction.current);
    activePosition.current = null;
    dialogRef.current?.querySelector('video')?.pause();
    dialogRef.current?.close();
    setPosition(null);
    trigger?.focus({ preventScroll: true });
  }

  function move(from: StoryPosition, direction: -1 | 1) {
    if (activePosition.current !== from) return;
    const next = from.index + direction;
    if (next === stories.length) close();
    else if (next >= 0) show(next);
  }

  const currentStory = position ? stories[position.index] : null;

  return (
    <>
      <section
        className={coverLabels ? 'story-list story-list-covers' : 'story-list'}
        aria-label="Сторис"
      >
        {coverLabels && <h2 className="col-span-full text-base font-semibold">Полезно знать</h2>}
        {stories.map((story, index) => {
          const isViewed = viewed.has(story.id);
          return (
            <button
              key={story.id}
              type="button"
              className="story-trigger"
              onPointerDown={(event) => {
                if (event.isPrimary && event.button === 0) {
                  event.currentTarget.dataset.pressed = 'true';
                }
              }}
              onPointerUp={(event) => delete event.currentTarget.dataset.pressed}
              onPointerCancel={(event) => delete event.currentTarget.dataset.pressed}
              onPointerLeave={(event) => delete event.currentTarget.dataset.pressed}
              aria-label={coverLabels ? story.coverTitle : undefined}
              aria-haspopup="dialog"
              aria-description={isViewed ? 'Просмотрено' : 'Новая сторис'}
              onBlur={(event) => event.currentTarget.removeAttribute('data-pointer-restored')}
              onKeyDown={(event) => event.currentTarget.removeAttribute('data-pointer-restored')}
              onClick={(event) => {
                keyboardInteraction.current = event.detail === 0;
                triggerRef.current = event.currentTarget;
                show(index);
              }}
            >
              <span className="story-cover" onContextMenu={(event) => event.preventDefault()}>
                <span
                  className={`story-icon story-theme-${story.theme}${isViewed ? ' story-icon-viewed' : ''}`}
                >
                  <img src={story.thumbnail} alt="" draggable={false} />
                </span>
              </span>
              <span>{coverLabels ? story.coverTitle : story.label}</span>
            </button>
          );
        })}
      </section>
      <dialog
        ref={dialogRef}
        className="story-dialog"
        aria-labelledby="story-title"
        onPointerDownCapture={() => {
          keyboardInteraction.current = false;
        }}
        onKeyDown={(event) => {
          keyboardInteraction.current = true;
          if (!position || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
          event.preventDefault();
          if (!event.repeat) move(position, event.key === 'ArrowLeft' ? -1 : 1);
        }}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        {position && currentStory && (
          <StoryScreen
            key={position.index}
            index={position.index}
            story={currentStory}
            stories={stories}
            screenRef={screenRef}
            onClose={() => close()}
            onMove={(direction) => move(position, direction)}
            onAction={() => {
              const action = currentStory.action;
              if (!action) return;
              if ('target' in action && action.target === 'next') return move(position, 1);
              close(false);
              if ('route' in action) onRoute?.(action.route);
              else onForm?.();
            }}
          />
        )}
      </dialog>
    </>
  );
}

function StoryScreen({
  index,
  story,
  stories,
  screenRef,
  onClose,
  onMove,
  onAction,
}: {
  index: number;
  story: HomeStory;
  stories: readonly HomeStory[];
  screenRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onMove: (direction: -1 | 1) => void;
  onAction: () => void;
}) {
  const progressRef = useRef<HTMLSpanElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const [mediaReady, setMediaReady] = useState(
    story.content.kind === 'text' || story.content.kind === 'guide',
  );
  const [videoState, setVideoState] = useState<'playing' | 'paused' | 'error'>('playing');
  const content = story.content;
  const ThemeIcon = storyIcons[story.theme];

  useLayoutEffect(() => {
    if (!mediaReady || content.kind === 'video') return;
    const progress = progressRef.current;
    if (!progress) return;
    const duration = story.guide ? 15000 : staticStoryDuration;
    let remaining = duration;
    let previous: number | null = null;
    let frame = 0;

    const tick = (now: number) => {
      if (previous !== null) remaining = Math.max(0, remaining - (now - previous));
      previous = now;
      progress.style.transform = `scaleX(${1 - remaining / duration})`;
      if (remaining > 0) frame = requestAnimationFrame(tick);
      else onMove(1);
    };

    function updateVisibility() {
      cancelAnimationFrame(frame);
      previous = null;
      if (!document.hidden) frame = requestAnimationFrame(tick);
    }

    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, [content.kind, mediaReady, onMove, story.guide]);

  useLayoutEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    return () => video.pause();
  }, []);

  function startGesture(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function finishGesture(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    gesture.current = null;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (dy > 48 && dy > Math.abs(dx)) onClose();
    else if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) onMove(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      const { left, width } = event.currentTarget.getBoundingClientRect();
      onMove(event.clientX < left + width / 2 ? -1 : 1);
    }
  }

  const action = story.action;
  const isNext = action && 'target' in action && action.target === 'next';
  return (
    <article
      ref={screenRef}
      tabIndex={-1}
      className={`story-screen story-theme-${story.theme} ${story.guide ? 'story-guide' : content.kind === 'text' ? '' : 'story-screen-media'}`}
    >
      {content.kind === 'image' && (
        <img
          className="story-media"
          src={content.src}
          alt={content.alt}
          onLoad={() => setMediaReady(true)}
          onError={() => setMediaReady(true)}
        />
      )}
      {content.kind === 'guide' && <GuideVisual visual={content.visual} />}
      {content.kind === 'video' && (
        <video
          ref={videoRef}
          className="story-media"
          src={content.src}
          poster={content.poster}
          playsInline
          muted
          preload="metadata"
          onLoadedData={(event) => {
            void event.currentTarget.play().catch(() => setVideoState('paused'));
          }}
          onPlaying={() => setVideoState('playing')}
          onError={() => setVideoState('error')}
          onTimeUpdate={({ currentTarget: video }) => {
            if (progressRef.current && Number.isFinite(video.duration) && video.duration > 0) {
              progressRef.current.style.transform = `scaleX(${video.currentTime / video.duration})`;
            }
          }}
          onEnded={() => onMove(1)}
        />
      )}
      <div
        className="story-gesture"
        aria-hidden="true"
        onPointerDown={startGesture}
        onPointerUp={finishGesture}
        onPointerCancel={() => {
          gesture.current = null;
        }}
      />
      <div className="story-top">
        <div className="story-progress" aria-hidden="true">
          {stories.map(({ id }, step) => (
            <span key={id}>
              <span
                ref={step === index ? progressRef : undefined}
                style={{ transform: `scaleX(${step < index ? 1 : 0})` }}
              />
            </span>
          ))}
        </div>
        {story.guide && <span className="story-brand">ЧЕКБИЛЕТ</span>}
        <button
          type="button"
          className="story-control story-close"
          aria-label="Закрыть сторис"
          onClick={onClose}
        >
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      {videoState === 'paused' && (
        <button
          type="button"
          className="story-control story-play"
          aria-label="Воспроизвести видео"
          onClick={() => {
            void videoRef.current?.play().catch(() => setVideoState('error'));
          }}
        >
          <Play size={24} aria-hidden="true" />
        </button>
      )}
      <div className="story-copy">
        {content.kind === 'text' && <ThemeIcon size={48} strokeWidth={1.6} aria-hidden="true" />}
        <h2 id="story-title">{story.title}</h2>
        {story.guide ? (
          story.text.split('\n').map((paragraph) => <p key={paragraph}>{paragraph}</p>)
        ) : (
          <p>{story.text}</p>
        )}
        {videoState === 'error' && <p role="status">Видео не загрузилось</p>}
      </div>
      {action && (
        <div className="story-footer">
          <Button
            type="button"
            variant={isNext ? 'outline' : 'highlight'}
            className={
              isNext ? 'guide-next w-full border-transparent bg-[var(--check-wait)]' : 'w-full'
            }
            onClick={onAction}
          >
            {action.label}
          </Button>
        </div>
      )}
    </article>
  );
}

function GuideVisual({ visual }: { visual: 'forecast' | 'fare' | 'scales' | 'purchase' }) {
  return (
    <div className={`guide-visual guide-${visual}`} aria-hidden="true">
      {visual === 'fare' && (
        <div className="guide-fare-example">
          <span>На сайте авиакомпании</span>
          <div className="guide-ticket">
            <div>
              <span>Москва — Сочи</span>
              <strong>
                08:30 <Plane size={16} /> 12:05
              </strong>
              <span>Прямой · 3 ч 35 мин</span>
            </div>
            <strong>9 500 ₽</strong>
          </div>
          <ArrowDown />
          <span>В Чекбилете</span>
          <PriceField>
            <span className="text-base font-medium">9 500 ₽</span>
          </PriceField>
        </div>
      )}
      {visual === 'scales' && (
        <div className="guide-scales-example">
          <div>
            <strong>26%</strong>
            <span>Вероятность снижения цены</span>
            <ProbabilityTrack probability={26} />
          </div>
          <div>
            <strong>9 500 ₽</strong>
            <span>Цена относительно обычной</span>
            <PriceHistoryTrack percent={50} />
          </div>
        </div>
      )}
      {(visual === 'forecast' || visual === 'purchase') && (
        <div className="guide-result">
          {visual === 'forecast' && (
            <>
              <div className="guide-route">
                <span>
                  <AirlineLogo code="SU" localOnly /> Аэрофлот
                </span>
                <strong>
                  Москва <ArrowRight size={16} /> Санкт-Петербург
                </strong>
                <span>SVO → LED</span>
                <span>1 янв.</span>
              </div>
              <ArrowDown className="justify-self-center text-[var(--check-blue)]" />
            </>
          )}
          <div className="result-card">
            <ForecastAdvice shouldWait={false} />
          </div>
          {visual === 'purchase' && (
            <div className="guide-buy">
              <div>
                <PurchaseLabel />
              </div>
              <div>
                <Share size={22} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
