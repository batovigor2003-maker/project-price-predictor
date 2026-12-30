'use client';
import { countJourneyStage, trackGoal, trackStep } from '@/lib/attribution';

import { Share } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { PriceCheckNotice } from './price-check-notice';
import { Button } from './ui/button';

const hintDelayMs = 3500;
const hintDurationMs = 2800;
const noticeDurationMs = 1800;

async function copyShareUrl(url: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Try the compatibility clipboard path if the browser rejects the modern API.
  }

  const previous = document.activeElement;
  const field = document.createElement('textarea');
  field.value = url;
  field.readOnly = true;
  field.tabIndex = -1;
  Object.assign(field.style, {
    position: 'fixed',
    inset: '0 auto auto 0',
    width: '1px',
    height: '1px',
    opacity: '0',
    pointerEvents: 'none',
    fontSize: '16px',
  });
  document.body.append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, url.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  }
}

export function ForecastShareActions({
  children,
  disclosure,
  sharePath,
  prepareShare,
  showHint = false,
}: {
  children: ReactNode;
  disclosure?: ReactNode;
  sharePath?: string;
  showHint?: boolean;
  prepareShare?: () => Promise<{ sharePath?: string; notice?: string } | undefined>;
}) {
  const [notice, setNotice] = useState<{ text: string; animated?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);
  const hasShare = Boolean(sharePath || prepareShare);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), noticeDurationMs);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!showHint || !sharePath || hintDismissed) return;
    const show = window.setTimeout(() => setHintVisible(true), hintDelayMs);
    const hide = window.setTimeout(() => setHintVisible(false), hintDelayMs + hintDurationMs);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [showHint, sharePath, hintDismissed]);

  async function share() {
    setNotice(null);
    setBusy(true);
    try {
      if (!sharePath) {
        const prepared = await prepareShare?.();
        trackStep('share', prepared?.sharePath ? 'link_ready' : 'link_failed');
        setNotice({
          text: prepared?.sharePath
            ? 'Ссылка готова. Нажмите «Поделиться прогнозом» ещё раз.'
            : (prepared?.notice ?? 'Не удалось подготовить ссылку. Попробуйте ещё раз.'),
        });
        return;
      }

      const url = new URL(sharePath, window.location.origin).href;
      const shareData = { url };
      const id = sharePath.split('/').at(-1);
      void fetch(`/api/shared-forecasts/${id}`, { method: 'POST', keepalive: true }).catch(
        () => undefined,
      );

      if (navigator.share && (!navigator.canShare || navigator.canShare(shareData))) {
        try {
          await navigator.share(shareData);
          trackStep('share', 'native');
          trackGoal('forecast_share');
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') {
            trackStep('share', 'cancelled');
            return;
          }
        }
      }

      const copied = await copyShareUrl(url);
      trackStep('share', copied ? 'copied' : 'copy_failed');
      if (copied) trackGoal('forecast_share');
      setNotice({
        text: copied ? 'Ссылка сохранена' : 'Не удалось сохранить ссылку',
        animated: copied,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-auto grid gap-2">
      <div className={hasShare ? 'forecast-share-row' : undefined}>
        {children}
        {hasShare && (
          <div className="forecast-share-control relative">
            <Button
              type="button"
              variant="subtle"
              size="lg"
              className="w-full px-0"
              aria-label="Поделиться прогнозом"
              onClick={() => {
                countJourneyStage('share');
                trackStep('share', 'click');
                setHintDismissed(true);
                setHintVisible(false);
                void share();
              }}
              disabled={busy}
            >
              <Share className="size-[22px]" aria-hidden="true" />
            </Button>
            {hintVisible && (
              <span
                className="forecast-share-hint"
                style={{ animationDuration: `${hintDurationMs}ms` }}
                aria-hidden="true"
              >
                Поделиться прогнозом
              </span>
            )}
          </div>
        )}
      </div>
      {disclosure}
      {notice && (
        <PriceCheckNotice
          role="status"
          text={notice.text}
          animationDurationMs={notice.animated ? noticeDurationMs : undefined}
        />
      )}
    </div>
  );
}
