export function landingLink(appUrl: string, search = "") {
  const url = new URL(appUrl);
  const incoming = new URLSearchParams(search);
  const fields = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
  let hasCampaign = false;

  for (const field of fields) {
    const value = incoming.get(field);
    if (!value || value.length > 128 || !/^[\p{L}\d_.-]+$/u.test(value)) continue;
    if (/\d{7,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(value)) continue;
    url.searchParams.set(field, value);
    hasCampaign = true;
  }

  if (!hasCampaign) {
    url.searchParams.set("utm_source", "checkbilet");
    url.searchParams.set("utm_medium", "internal");
    url.searchParams.set("utm_campaign", "landing");
  }
  return url.href;
}
