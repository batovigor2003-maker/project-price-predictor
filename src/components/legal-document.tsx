import type { ReactNode } from 'react';
import { LegalFooter } from './legal-footer';

export function LegalDocument({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="legal-document mx-auto grid max-w-2xl gap-4 p-5 text-base leading-relaxed">
      <a href="/">← Чекбилет</a>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p>Документ действует для checkbilet.ru и app.checkbilet.ru.</p>
      <p>Редакция от 26 декабря 2026 года.</p>
      {children}
      <h2>Владелец сайтов и оператор персональных данных</h2>
      <p>Индивидуальный предприниматель Батов Игорь Николаевич, ОГРНИП 325665800264319.</p>
      <p>Адрес для обращений — 620085, Екатеринбург, б-р Самоцветный, д. 6.</p>
      <p>
        По вопросам обработки данных, работы сервиса и прав на материалы сайта пишите на{' '}
        <a href="mailto:questions2ib@yandex.ru">questions2ib@yandex.ru</a>.
      </p>
      <LegalFooter hideSettings={title === 'О данных и cookie'} />
    </main>
  );
}
