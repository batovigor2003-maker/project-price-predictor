'use client';

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowDownRight, Plane, Play, TrendingDown, X } from 'lucide-react';
import {
  homeStories,
  staticStoryDuration,
  type HomeStory,
  type StoryRoute,
} from '@/lib/home-stories';
import { Button } from './ui/button';

const storyIcons = { blue: TrendingDown, coast: Plane, mint: ArrowDownRight, sky: Play };
const viewedStoryKey = (id: string) => `checkbilet:story-viewed:${id}`;

type StoryPosition = { index: number };

export function HomeStories({
  onRoute,
  routeActionLabel,
  coverLabels = false,
}: {
  onRoute: (route: StoryRoute) => void;
  routeActionLabel?: string;
  coverLabels?: boolean;
}) {
  const [position, setPosition] = useState<StoryPosition | null>(null);
  const [viewed, setViewed] = useState<ReadonlySet<string>>(() => new Set());
  const activePosition = useRef<StoryPosition | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const screenRef = useRef<HTMLElement>(null);
  const keyboardInteraction = useRef(false);
  useEffect(() => {
    try {
      const saved = homeStories.filter(
        ({ id }) => window.localStorage.getItem(viewedStoryKey(id)) === '1',
      );
      setViewed((current) => new Set([...current, ...saved.map(({ id }) => id)]));
    } catch {
      // Browsers with storage disabled can still track views for the current screen.
    }
  }, []);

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
    const { id } = homeStories[index];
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
    if (next === homeStories.length) close();
    else if (next >= 0) show(next);
  }

  const currentStory = position ? homeStories[position.index] : null;
  const storyForScreen =
    currentStory?.action && routeActionLabel
      ? { ...currentStory, action: { ...currentStory.action, label: routeActionLabel } }
      : currentStory;

  return (
    <>
      <section
        className={coverLabels ? 'story-list story-list-covers' : 'story-list'}
        aria-label="Сторис"
      >
        {coverLabels && <h2 className="col-span-full text-base font-semibold">Полезно знать 👀</h2>}
        {homeStories.map((story, index) => {
          const isViewed = viewed.has(story.id);
          return (
            <button
              key={story.id}
              type="button"
              className="story-trigger"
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
              <span
                className={`story-icon story-theme-${story.theme}${isViewed ? ' story-icon-viewed' : ''}`}
              >
                <img src={story.thumbnail} alt="" />
              </span>
              {coverLabels ? null : <span>{story.label}</span>}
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
        {position && storyForScreen && (
          <StoryScreen
            key={position.index}
            index={position.index}
            story={storyForScreen}
            screenRef={screenRef}
            onClose={() => close()}
            onMove={(direction) => move(position, direction)}
            onRoute={(route) => {
              close(false);
              onRoute(route);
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
  screenRef,
  onClose,
  onMove,
  onRoute,
}: {
  index: number;
  story: HomeStory;
  screenRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onMove: (direction: -1 | 1) => void;
  onRoute: (route: StoryRoute) => void;
}) {
  const progressRef = useRef<HTMLSpanElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const [mediaReady, setMediaReady] = useState(story.content.kind === 'text');
  const [videoState, setVideoState] = useState<'playing' | 'paused' | 'error'>('playing');
  const content = story.content;
  const ThemeIcon = storyIcons[story.theme];

  useLayoutEffect(() => {
    if (!mediaReady || content.kind === 'video') return;
    const progress = progressRef.current;
    if (!progress) return;
    let remaining = staticStoryDuration;
    let previous: number | null = null;
    let frame = 0;

    const tick = (now: number) => {
      if (previous !== null) remaining = Math.max(0, remaining - (now - previous));
      previous = now;
      progress.style.transform = `scaleX(${1 - remaining / staticStoryDuration})`;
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
  }, [content.kind, mediaReady, onMove]);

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
  return (
    <article
      ref={screenRef}
      tabIndex={-1}
      className={`story-screen story-theme-${story.theme} ${content.kind === 'text' ? '' : 'story-screen-media'}`}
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
          {homeStories.map(({ id }, step) => (
            <span key={id}>
              <span
                ref={step === index ? progressRef : undefined}
                style={{ transform: `scaleX(${step < index ? 1 : 0})` }}
              />
            </span>
          ))}
        </div>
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
        <p>{story.text}</p>
        {videoState === 'error' && <p role="status">Видео не загрузилось</p>}
      </div>
      {action && (
        <div className="story-footer">
          <Button
            type="button"
            variant="highlight"
            className="w-full"
            onClick={() => onRoute(action.route)}
          >
            {action.label}
          </Button>
        </div>
      )}
    </article>
  );
}
