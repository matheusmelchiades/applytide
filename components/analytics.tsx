"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

// Vercel Web Analytics: page views only, no cookies. Free on Hobby
// (50k events/month; collection pauses past the limit, nothing is billed).
// Query strings are dropped so filters, searches and pager state never leave
// the browser; the route path is enough to see how the app is used.
function stripQuery(event: BeforeSendEvent): BeforeSendEvent {
  const url = new URL(event.url);
  url.search = "";
  url.hash = "";
  return { ...event, url: url.toString() };
}

export function WebAnalytics() {
  return <Analytics beforeSend={stripQuery} />;
}
