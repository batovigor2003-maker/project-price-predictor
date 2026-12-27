'use client';
import { useRefreshStatus } from '@/components/pull-to-refresh';
import { useEffect } from 'react';
import { trackStep } from '@/lib/attribution';

export default function ForecastNotFound() {
  useRefreshStatus('error');
  useEffect(() => trackStep('shared_view', 'not_found'), []);
  return (
    <main className="app-main mx-auto max-w-[960px] py-8">
      <h1 className="mb-4 text-xl font-semibold">Прогноз по ссылке недоступен</h1>
      <a className="text-[var(--brand)] underline" href="/?new=1">
        Проверить новый билет
      </a>
    </main>
  );
}
