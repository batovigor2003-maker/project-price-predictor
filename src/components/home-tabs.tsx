type Tab = 'search' | 'check';
export function HomeTabs({ tab, select }: { tab: Tab; select: (tab: Tab) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Выбор действия"
      className="home-tabs mb-3 grid grid-cols-2 gap-2"
    >
      {(['search', 'check'] as const).map((item) => (
        <button
          type="button"
          key={item}
          role="tab"
          id={item + '-tab'}
          aria-controls={item + '-panel'}
          aria-selected={tab === item}
          tabIndex={tab === item ? 0 : -1}
          className={tab === item ? 'pb-3 pt-2 font-semibold' : 'pb-3 pt-2 text-[var(--muted)]'}
          onClick={() => select(item)}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const next =
              event.key === 'Home'
                ? 'search'
                : event.key === 'End'
                  ? 'check'
                  : item === 'search'
                    ? 'check'
                    : 'search';
            select(next);
            document.getElementById(next + '-tab')?.focus();
          }}
        >
          {item === 'search' ? 'Найти билеты' : 'Проверить цену'}
        </button>
      ))}
    </div>
  );
}
