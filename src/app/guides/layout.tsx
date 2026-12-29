import type { ReactNode } from 'react';
import './guides.css';

export default function GuidesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell guide-page">
      <header className="app-header">
        <div className="app-header-content mx-auto flex max-w-6xl items-center gap-3">
          <a href="/" className="text-base font-semibold">
            ЧЕКБИЛЕТ
          </a>
        </div>
      </header>
      {children}
    </div>
  );
}
