# Everything runs on Render

The website, API and database run on Render, replacing the plan for a single OVH server ([0003](0003-everything-on-one-ovh-server.md)). It costs about $13 a month instead of $5, never sleeps when idle, and leaves no server for us to secure, update and back up.

## Considered Options

- **One OVH server**: cheaper, but its updates, firewall, alerts and backups are ours to maintain, and T3adi is run by one person with few hours.
- **Render's free plans**: the API sleeps after 15 minutes, so the first driver in a storm would wait about a minute, and the database expires after 30 days.

## Consequences

The website and the API have different addresses, so the API must allow the website's address. The website still opens when the API is down. The database can be restored to any moment of the last 3 days; anything older needs a copy we make ourselves.

The workspace must stay on the Hobby plan: higher plans record every request, and the privacy page says we keep no log of visits.
