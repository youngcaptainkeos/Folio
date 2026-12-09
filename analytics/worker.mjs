const DAY = 86_400_000;
const DATASET = "rumPageloadEventsAdaptiveGroups";
const date = timestamp => new Date(timestamp).toISOString().slice(0, 10);

async function queryAnalytics(env, selection, variables = {}, parameters = "") {
  const query = `query Archive($accountTag: String!${parameters}) {
    viewer { accounts(filter: { accountTag: $accountTag }) { ${selection} } }
  }`;
  const response = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.ANALYTICS_API_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({query, variables: {accountTag: env.ACCOUNT_TAG, ...variables}}),
    signal: AbortSignal.timeout(20_000)
  });
  if (!response.ok) throw new Error(`Cloudflare Analytics HTTP ${response.status}.`);
  const payload = await response.json();
  const accounts = payload.data?.viewer?.accounts;
  if (payload.errors?.length || accounts?.length !== 1) {
    throw new Error("Cloudflare Analytics query failed. Check account, dataset access, and token permissions.");
  }
  return accounts[0];
}

export async function archive(env, now) {
  const trackingStart = Date.parse(env.TRACKING_START);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(env.TRACKING_START) ||
      !Number.isFinite(trackingStart) || date(trackingStart) !== env.TRACKING_START ||
      !env.ACCOUNT_TAG || !env.SITE_TAG || !env.ANALYTICS_API_TOKEN) {
    throw new Error("Configure the analytics account, site, tracking start, and API token.");
  }
  const today = Math.floor(now / DAY) * DAY;
  if (trackingStart >= today) return;

  const {settings} = await queryAnalytics(env,
    `settings { ${DATASET} { enabled maxDuration maxPageSize notOlderThan } }`);
  const limits = settings?.[DATASET];
  const daysPerQuery = Math.min(30, Math.floor(limits?.maxDuration / 86400), limits?.maxPageSize);
  if (!limits?.enabled || !Number.isSafeInteger(daysPerQuery) || daysPerQuery < 1 ||
      !Number.isSafeInteger(limits.notOlderThan) || limits.notOlderThan <= 0) {
    throw new Error("Cloudflare Analytics does not expose a usable daily archive window.");
  }

  const oldest = Math.ceil((now - limits.notOlderThan * 1000) / DAY) * DAY;
  const {through_day: latest} = await env.ARCHIVE.prepare(
    "SELECT MAX(day) AS through_day FROM daily_analytics"
  ).first();
  // Refresh recent days and continue after the last committed batch after interruptions.
  const resume = latest ? Math.min(Date.parse(latest) + DAY, today - 7 * DAY) : trackingStart;
  const first = Math.max(trackingStart, oldest, resume);
  if (first >= today) throw new Error("No complete UTC day is available to archive.");

  const upsert = env.ARCHIVE.prepare(`
    INSERT INTO daily_analytics (day, visits, page_views) VALUES (?, ?, ?)
    ON CONFLICT (day) DO UPDATE SET visits = excluded.visits, page_views = excluded.page_views
  `);
  for (let start = first; start < today; start += daysPerQuery * DAY) {
    const end = Math.min(today, start + daysPerQuery * DAY);
    const count = (end - start) / DAY;
    const account = await queryAnalytics(env, `
      ${DATASET}(limit: $limit, orderBy: [date_ASC], filter: {
        siteTag: $siteTag, datetime_geq: $from, datetime_lt: $until
      }) { dimensions { date } count sum { visits } }
    `, {
      limit: count,
      siteTag: env.SITE_TAG,
      from: new Date(start).toISOString(),
      until: new Date(end).toISOString()
    }, ", $limit: Int!, $siteTag: String!, $from: Time!, $until: Time!");

    const groups = account[DATASET];
    if (!Array.isArray(groups)) throw new Error("Cloudflare returned no analytics dataset.");
    const rows = new Map();
    for (const group of groups) {
      const day = group.dimensions?.date;
      const visits = group.sum?.visits;
      const pageViews = group.count;
      if (typeof day !== "string" || day < date(start) || day >= date(end) || rows.has(day) ||
          !Number.isSafeInteger(visits) || visits < 0 ||
          !Number.isSafeInteger(pageViews) || pageViews < 0) {
        throw new Error("Cloudflare returned an invalid daily analytics row.");
      }
      rows.set(day, [visits, pageViews]);
    }

    const batch = [];
    for (let day = start; day < end; day += DAY) {
      const key = date(day);
      batch.push(upsert.bind(key, ...(rows.get(key) ?? [0, 0])));
    }
    await env.ARCHIVE.batch(batch);
  }
}

export default {
  async scheduled(_event, env) {
    await archive(env, Date.now());
  },

  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    if (request.method !== "GET" || !["/", "/total.json", "/badge.json"].includes(pathname)) {
      return new Response("Not found", {status: 404});
    }
    const total = await env.ARCHIVE.prepare("SELECT * FROM lifetime_analytics").first();
    const stale = !total.through_day || Date.now() - Date.parse(total.through_day) > 3 * DAY;
    const headers = {"Cache-Control": "public, max-age=3600"};
    if (pathname === "/total.json") {
      return Response.json({...total, stale}, {headers});
    }
    if (pathname === "/badge.json") {
      return Response.json({
        schemaVersion: 1,
        label: total.first_day ? `Folio visits since ${total.first_day}` : "Folio visits",
        message: total.first_day
          ? total.visits.toLocaleString("en-US") + (stale || total.missing_days ? " (partial)" : "")
          : "awaiting data",
        color: stale || total.missing_days ? "lightgrey" : "blue",
        cacheSeconds: 3600
      }, {headers});
    }
    const summary = total.first_day
      ? `${total.visits.toLocaleString("en-US")} recorded visits
${total.page_views.toLocaleString("en-US")} page views
Coverage: ${total.first_day} through ${total.through_day} (UTC)
Days missing within that range: ${total.missing_days}${stale ? "\nArchive update overdue." : ""}`
      : "The analytics archive has not collected data yet.";
    return new Response(`Folio Web analytics\n\n${summary}\n`, {headers});
  }
};
