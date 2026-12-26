import { CookieSettings } from './cookie-settings';

export function LegalFooter({ hideSettings = false }: { hideSettings?: boolean } = {}) {
  return (
    <nav aria-label="Документы" className="legal-footer">
      <a href="/privacy">Политика конфиденциальности</a>
      <a href="/terms">Пользовательское соглашение</a>
      {hideSettings ? <a href="/cookies">О данных и cookie</a> : <CookieSettings />}
    </nav>
  );
}
