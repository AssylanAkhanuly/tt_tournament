import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // No Next.js badge in dev: it sits on top of the scoreboard overlays.
  devIndicators: false,
  // Dev server opened from a phone on the local network (http://192.168.x.x:3001): without this
  // Next blocks its dev resources for other hosts, the page never hydrates and no button works
  // (the site burger, 11.12.2026). Dev only — production builds ignore it.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  // API addresses end with a slash (as they did under Django, and the clients
  // still call them that way); don't let Next redirect them away.
  skipTrailingSlashRedirect: true,
  // Routes are English since 10.09.2026 (product owner's decision). The old
  // transliterated paths were already shared, so they redirect; the query
  // string (e.g. /vhod?next=…) is carried over by Next.
  async redirects() {
    return [
      { source: "/reyting/:id", destination: "/rating/:id", permanent: true },
      { source: "/reyting", destination: "/rating", permanent: true },
      { source: "/vhod", destination: "/login", permanent: true },
      { source: "/setka", destination: "/bracket", permanent: true },
      // «Протоколы» became «Турниры» on 11.09.2026; «Турниры» were removed from
      // the ГСК chairman on 28.10.2026 — all tournaments live in the calendar.
      { source: "/rating/protocols/:path*", destination: "/gsk/calendar", permanent: true },
      { source: "/rating/tournaments/:path*", destination: "/gsk/calendar", permanent: true },
      // The ГСК chairman's sections live under his cabinet /gsk since 24.11.2026,
      // like every other role (/dashboard, /chief, /coach…). /rating and
      // /rating/<id> stay public pages.
      { source: "/rating/journal", destination: "/gsk/journal", permanent: true },
      { source: "/rating/calibration", destination: "/gsk/calibration", permanent: true },
      // /calendar itself is the site calendar since 03.12.2026 (SITE.md); it used to
      // redirect to the chairman's calendar /gsk/calendar.
      // The tournament page lives in each role's cabinet since 30.10.2026
      // (product owner's decision): /dashboard/tournaments/<id>,
      // /gsk/tournaments/<id>, /referee/tournaments/<id>. The ГСК chairman's
      // old /calendar/<id> pages moved to /gsk; /tournaments/<id> is a share
      // link that sends the viewer into their own cabinet (a page, not here).
      { source: "/calendar/:id/:section", destination: "/gsk/tournaments/:id/:section", permanent: true },
      { source: "/calendar/:id", destination: "/gsk/tournaments/:id", permanent: true },
    ];
  },
};

export default nextConfig;
