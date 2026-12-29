import { CYCLE_MS, FORECASTS, segmentFill } from "../data/forecast";

type Forecast = (typeof FORECASTS)[number];

export function initForecastCycle(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-forecast]");
  const tracks = document.querySelectorAll<HTMLElement>(".segmented");
  const fields = document.querySelectorAll<HTMLElement>("[data-field]");

  function show(forecast: Forecast) {
    document.body.dataset.forecastState = forecast.state;
    for (const field of fields) {
      const key = field.dataset.field as "advice" | "label" | "probability";
      field.textContent = forecast[key];
    }
    const probability = Number.parseInt(forecast.probability);
    for (const track of tracks) {
      track.querySelectorAll<HTMLElement>("span").forEach((segment, index) => {
        segment.style.setProperty("--filled", segmentFill(probability, index));
      });
    }
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.forecast === forecast.state));
    }
  }

  const timers = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? []
    : [
        window.setTimeout(() => show(FORECASTS[1]), CYCLE_MS),
        window.setTimeout(() => show(FORECASTS[0]), CYCLE_MS * 2),
      ];

  for (const button of buttons) {
    button.addEventListener("click", () => {
      for (const timer of timers) window.clearTimeout(timer);
      const forecast = FORECASTS.find((item) => item.state === button.dataset.forecast);
      if (forecast) show(forecast);
    });
  }
}
