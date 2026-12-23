# FTC Intel

Scouting and alliance selection for the 2026–27 FIRST Tech Challenge season (BIOBUZZ). Not associated with FIRST or FTCScout.

- `site/` is the whole app: plain HTML, CSS and JavaScript, with no build step, server code or database. Cloudflare Pages settings: no framework, no build command, output directory `site`.
- To try it on this computer: `python3 -m http.server 8026 --bind 127.0.0.1 --directory site`, then open http://localhost:8026
- Official results, averages and world ranks come live from ftcscout.org and are cached on each device.
- Scouting reports, pit notes and pick lists are kept in the browser's local storage, and video clips in its IndexedDB. Nothing is shared between devices, and clearing the browser's data deletes them.
- Match videos come from an event's YouTube stream (lined up once per event) or from videos added by hand.
- Averages are alliance scores, because official scoring records both robots together. "Own points" (OPR) estimates one robot's share.
- `designs/` holds the design mockups. It is not part of the site.
