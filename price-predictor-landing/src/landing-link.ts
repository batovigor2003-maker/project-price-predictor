import { segment } from './funnel-segment';

export function landingSegment(href: string) {
  return segment(Object.fromEntries(new URL(href).searchParams));
}

const sources = new Map([
  ["google.com", "google"], ["google.ru", "google"], ["yandex.ru", "yandex"],
  ["ya.ru", "yandex"], ["bing.com", "bing"], ["vk.com", "vk"], ["vk.ru", "vk"],
  ["t.me", "telegram"], ["telegram.org", "telegram"], ["vc.ru", "vc.ru"],
  ["pikabu.ru", "pikabu"], ["dzen.ru", "dzen"], ["habr.com", "habr"],
  ["chatgpt.com", "chatgpt"], ["chat.openai.com", "chatgpt"], ["max.ru", "max"],
]);

function sourceFromReferrer(referrer: string) {
  try {
    return sources.get(new URL(referrer).hostname.replace(/^www\./, ""));
  } catch {
    return undefined;
  }
}

export function landingLink(appUrl: string, search = "", referrer = "") {
  const url = new URL(appUrl);
  const incoming = new URLSearchParams(search);
  const fields = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
  let hasCampaign = false;

  for (const field of fields) {
    const value = incoming.get(field)?.trim();
    if (!value || value.length > 128 || !/^[\p{L}\d_.-]+$/u.test(value)) continue;
    if (/\d{7,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(value)) continue;
    url.searchParams.set(field, value);
    hasCampaign = true;
  }

  if (!hasCampaign) {
    const source = sourceFromReferrer(referrer);
    url.searchParams.set("utm_source", source ?? "checkbilet");
    url.searchParams.set("utm_medium", !source ? "internal" :
      ["google", "yandex", "bing"].includes(source) ? "organic" : "referral");
    url.searchParams.set("utm_campaign", "landing");
  }
  return url.href;
}
