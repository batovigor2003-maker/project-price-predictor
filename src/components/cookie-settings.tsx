'use client';
import { useState, useRef, useLayoutEffect } from 'react';
import { useConsent } from './analytics';
import { FlightSheet } from './flight-sheet';
import { Button } from './ui/button';

export function CookieSettings({ details = false }: { details?: boolean }) {
  const { decision } = useConsent();
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const status = decision?.analyticsUntil
    ? decision.adsUntil
      ? 'Аналитика и реклама разрешены'
      : 'Разрешена только аналитика'
    : decision?.adsUntil
      ? 'Разрешена только реклама'
      : 'Аналитика и реклама отключены';
  return (
    <section className={details ? 'grid gap-3' : undefined}>
      {details && (
        <>
          <p>{decision ? status : 'Проверяем настройки…'}</p>
          {(decision?.analyticsUntil || decision?.adsUntil) && (
            <p>
              Чтобы отозвать согласие, откройте настройки cookie в том же браузере, где вы его дали.
            </p>
          )}
          <p>
            <a href="/consent">Согласие на обработку данных</a>
          </p>
        </>
      )}
      <div className="cookie-links">
        <a href="/cookies">О данных и cookie</a>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={!decision}
          onClick={(event) => setTrigger(event.currentTarget)}
        >
          Настройки cookie
        </button>
      </div>
      {trigger && decision && (
        <SettingsSheet key={decision.revision} trigger={trigger} close={() => setTrigger(null)} />
      )}
    </section>
  );
}

function SettingsSheet({ trigger, close }: { trigger: HTMLButtonElement; close: () => void }) {
  const { decision, choose, busy } = useConsent();
  const [analytics, setAnalytics] = useState(Boolean(decision?.analyticsUntil));
  const revision = decision?.revision;
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const ads = Boolean(decision?.adsUntil);
  const granted = ads || Boolean(decision?.analyticsUntil);
  useLayoutEffect(() => {
    content.current?.focus({ preventScroll: true });
    if (content.current) content.current.scrollTop = 0;
  }, [confirming]);

  async function save() {
    setFailed(false);
    if (await choose(confirming ? 'declined' : analytics, revision)) close();
    else setFailed(true);
  }

  return (
    <FlightSheet
      title="Настройки cookie"
      titleId="cookie-settings-title"
      closeLabel="Закрыть настройки cookie"
      className="cookie-sheet"
      trigger={trigger}
      onClose={close}
      busy={busy}
      footer={
        <div className="grid gap-2">
          <Button type="button" disabled={busy} onClick={save}>
            {confirming ? 'Подтвердить отзыв' : 'Сохранить настройки'}
          </Button>
          {confirming ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setFailed(false);
                setConfirming(false);
              }}
            >
              Отмена
            </button>
          ) : (
            granted && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setFailed(false);
                  setConfirming(true);
                }}
              >
                Отозвать согласие
              </button>
            )
          )}
        </div>
      }
    >
      <div ref={content} tabIndex={-1} className="cookie-content">
        {confirming ? (
          <>
            <h3>Отозвать согласие?</h3>
            <p>Отключим аналитику и рекламу. Проверка цены и покупка останутся доступны.</p>
            <p>
              Связанную историю удалим в срок до 30 дней, если нет другого законного основания для
              хранения. Отдельное заявление не требуется.
            </p>
          </>
        ) : (
          <>
            <p>
              Включая аналитику и сохраняя настройки, вы соглашаетесь на обработку персональных
              данных для аналитики.{' '}
              <a href="/consent" target="_blank" rel="noopener">
                Подробнее
              </a>
            </p>
            <div className="cookie-category">
              <div>
                <h3>Необходимые</h3>
                <p>Работа и безопасность сайта</p>
              </div>
              <span>Всегда включены</span>
            </div>
            <div className="cookie-category">
              <div>
                <h3>Аналитические</h3>
                <p>Яндекс Метрика, история проверок и сохранение UTM во вкладке</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Аналитические"
                aria-checked={analytics}
                disabled={busy}
                onClick={() => setAnalytics(!analytics)}
              />
            </div>
            <div className="cookie-category">
              <div>
                <h3>Рекламные</h3>
                <p>Рекламные технологии Яндекса</p>
                <p>РСЯ пока выключена</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Рекламные"
                aria-checked={ads}
                disabled
              />
            </div>
          </>
        )}
        {failed && <p role="alert">Не удалось сохранить выбор. Попробуй ещё раз.</p>}
      </div>
    </FlightSheet>
  );
}
