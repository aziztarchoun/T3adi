# Everything runs on one OVH server

Replaced by [0004](0004-everything-on-render.md) before the server was set up.

The website, API and database run on a single OVH server under T3adi's own domain, replacing GitHub Pages and Railway. It costs about $5 a month, never sleeps when idle, and keeps everything under one name.

## Considered Options

- **Free hosting for the API**: it usually sleeps when idle, so the first driver in a storm would wait.
- **Railway with a managed database**: less upkeep, but the parts live with several providers.
- **Website on GitHub Pages under our domain**: free, but the owner does not want the site to stay on GitHub.

## Consequences

If the server is down, everything is down, and its security is ours to maintain. It needs automatic security updates, an uptime alert, and a nightly database backup stored somewhere else.
