export default function ForecastNotFound() {
  return <main className="app-main mx-auto max-w-[960px] py-8">
    <h1 className="mb-4 text-xl font-semibold">Прогноз по ссылке недоступен</h1>
    <a className="text-[var(--brand)] underline" href="/?new=1">Проверить новый билет</a>
  </main>;
}
