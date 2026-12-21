export type IntentSurveySourceGroup = "search" | "unknown" | "excluded";

const SEARCH_ENGINE_HOSTS = [
  "google.com",
  "google.ru",
  "google.co.uk",
  "google.ca",
  "google.de",
  "google.fr",
  "google.es",
  "google.it",
  "google.com.tr",
  "google.co.jp",
  "google.co.in",
  "google.com.au",
  "google.com.br",
  "google.co.kr",
  "google.nl",
  "google.pl",
  "google.com.mx",
  "google.ch",
  "yandex.ru",
  "yandex.com",
  "yandex.kz",
  "yandex.by",
  "yandex.uz",
  "yandex.com.tr",
  "ya.ru",
  "bing.com",
  "search.yahoo.com",
  "duckduckgo.com",
  "ecosia.org",
  "search.brave.com",
] as const;

const BOT_USER_AGENT_PATTERN =
  /bot|crawl|spider|slurp|headless|meta-externalagent|preview|monitor|scrapy|phantomjs|python-requests|wget|curl\/|go-http-client|okhttp|axios|node-fetch|inspectiontool|google-inspection|chrome-lighthouse|lighthouse|pagespeed/i;

function isSearchEngineHost(hostname: string): boolean {
  return SEARCH_ENGINE_HOSTS.some(
    (host) => hostname === host || hostname.endsWith(`.${host}`),
  );
}

export function classifyIntentSurveySource(
  referrer: string | null,
): IntentSurveySourceGroup {
  if (!referrer) return "unknown";

  try {
    return isSearchEngineHost(new URL(referrer).hostname.toLowerCase())
      ? "search"
      : "excluded";
  } catch {
    return "unknown";
  }
}

export function isKnownBotUserAgent(userAgent: string): boolean {
  return BOT_USER_AGENT_PATTERN.test(userAgent);
}
