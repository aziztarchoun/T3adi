# T3adi project plan

T3adi is an open-source community map that answers one question for drivers in
Tunisia: **can I get through?** People who were just on a road tell the people
about to take it.

This page describes what T3adi does and how, and says what is not built yet.
Words such as Report, Passage and Confidence are defined in the
[glossary](../GLOSSARY.md). The reasons for the big choices are in the decision
records:

- [Floods and cut roads come first](adr/0001-floods-and-cut-roads-first.md)
- [The map runs without a moderator](adr/0002-the-map-runs-without-a-moderator.md)
- [Everything runs on one OVH server](adr/0003-everything-on-one-ovh-server.md)

## Launch scope

- **Main job:** floods and cut roads, when it rains. Potholes, accidents,
  obstacles and other Hazards can be reported too.
- **Where:** Reports are accepted from all of Tunisia. The launch is promoted in
  Grand Tunis and Sousse, because a map with few Reports spread everywhere
  helps nobody.
- **When:** a quiet launch, planned for mid-January 2027.
- **It works if:** after the first real storm there are 30 Reports from at
  least 10 people the owner doesn't know. No features are added beyond this
  scope before that.

### Rules that don't change

- T3adi is free and open source. It never charges drivers or sells location
  data, and a sponsor never influences the map.
- It is not an official source. It never says that a road is safe, and it says
  that no Reports doesn't mean the road is clear.
- Nobody needs an account to warn others.
- Nobody should touch the app while driving.

### Out of scope for the launch

- Accounts, sign-in and reputation
- Photos and free text
- Notifications
- Importing official or press lists of closed roads
- Turn-by-turn directions, and new features for drive mode, which stays a beta
- A public API, data exports and anything paid
- Native mobile apps

## Status

Built, on the `dev` branch:

- The map, search, filters and three languages (Arabic, French and English)
- Reports, Votes, Passages, Cleared reports and Confidence in words
- Comparing routes, and drive mode (beta)
- Reports saved without signal and sent later
- Automatic hiding and 30-day blocks
- The daily summary for the owner
- The privacy page, and a page that explains how T3adi works
- The production setup, releases and encrypted backups

Not done yet:

- Buying the server and the domain, and creating the service keys
  ([#5](https://github.com/aziztarchoun/T3adi/issues/5))
- Putting T3adi online
  ([#9](https://github.com/aziztarchoun/T3adi/issues/9))
- Testing on a real phone, and the first release
  ([#10](https://github.com/aziztarchoun/T3adi/issues/10))
- The launch ([#22](https://github.com/aziztarchoun/T3adi/issues/22))

## Rules

These are the exact values. The API's tests check them.

### Expiry

| Type                | Fresh for | Expires after |
| ------------------- | --------- | ------------- |
| Flooding            | 2 hours   | 8 hours       |
| Blocked road        | 1 hour    | 6 hours       |
| Accident / obstacle | 1 hour    | 6 hours       |
| Pothole             | 14 days   | 90 days       |
| Other               | 6 hours   | 24 hours      |

The time counts from the last time someone vouched for the Report: when it was
made, a Still there, or another Report that joined it.

### Joining Reports

A new Report joins an existing one of the same type within 75 m that is still on
the map, and counts as a Still there. A worse Severity replaces the earlier one;
a milder one only does if it comes from the same person. A Report saved without
signal counts from the time it was made, not the time it was sent.

### Answering

`docs/test-plan-answers.md` lists every case and the test that covers it.

- Each person has one answer per Report, the latest.
- Repeating the same answer changes nothing for an hour, unless someone else
  said something different since. Otherwise one person could keep a Report
  fresh, or contested, by tapping.
- Answers are only taken within 2 km of the Report. Nobody should answer while
  driving, so this leaves room to stop first. The position is used for the check
  and not stored. A phone can lie about its position: this stops mistakes and
  idle taps, not someone determined.
- Flags are taken from anywhere.
- A Cleared report only takes Still there. A Report that left the map takes no
  answers.

### Confidence

| Level             | When                                                          |
| ----------------- | ------------------------------------------------------------- |
| Not confirmed yet | Only the reporter vouched for it                              |
| Confirmed         | At least two people vouched for it, counting the reporter     |
| Contested         | A Passage or a Cleared came after someone last vouched for it |

Contested wins over the other two. Severity never changes the level. The app
always shows the level with an age and says what it is based on.

### Clearing

- One Cleared from the reporter, or two from other people, clears a Report.
  Only answers given after someone last vouched for it count.
- A Cleared report stays on the map for one hour, faded. It is not a Hazard for
  routes or drive mode.
- During that hour, one Still there or a new Report at the same place makes it
  current again. A Report made before the clearing but sent later does not.

### Hiding and blocking

- Flags from three different devices hide a Report at once. Several Flags from
  one device count once.
- Restoring a Hidden report closes its Flags. Hiding it again takes three other
  devices.
- A device is blocked when three of its Reports were hidden by Flags within 30
  days of each other. For 30 days after the last one, it can't send Reports,
  Votes, Passages or Flags. It can still use the map and routes. Restoring one
  of the Reports can lift the block.
- Reports hidden by hand, through the API, don't count towards a block.
- Each device and each address can only send a limited number of things every
  15 minutes.
- At 20:00 in Tunisia, the owner gets a Telegram message about the Reports that
  Flags hid, or none when nothing was hidden.

### Comparing routes

Each current Report within 150 m of a route counts for
**Severity × recency × Confidence × distance**:

- Recency goes from 1, while the Report is fresh, down to 0 when it expires.
- Confirmed counts 1.0, Not confirmed yet 0.7 and Contested 0.4.
- Distance goes from 1 on the route down to 0 at 150 m.

The fastest route is recommended, unless another one has a clearly lower score
and takes at most 15% plus one minute longer.

## How it is built

| Part     | Choice                                                                      |
| -------- | --------------------------------------------------------------------------- |
| Web app  | React, TypeScript, Vite, Tailwind CSS, installable and usable offline       |
| Map      | MapLibre GL, with MapTiler tiles or OpenFreeMap when there is no key        |
| API      | Node.js, Express, TypeScript, Zod                                           |
| Database | PostgreSQL with PostGIS, plain SQL                                          |
| Routes   | OpenRouteService, or the OSRM demo server during development                |
| Search   | Photon, or OpenRouteService when Photon doesn't answer                      |
| Hosting  | One server with Docker Compose and Caddy, see [deploy](../deploy/README.md) |

- `packages/shared` holds the types and validation used by both the API and the
  web app.
- `apps/api` keeps its rules in `src/services`. Routes only read the request
  and send the answer.
- `apps/web` writes all the text. The API sends levels, numbers and dates, so
  that everything can be translated.

A device is identified by a random code that the browser creates and sends with
each Report, Vote, Passage or Flag. The app's privacy page explains what is
stored and who receives it.

## Database

```mermaid
erDiagram
  DEVICES ||--o{ REPORTS : makes
  DEVICES ||--o{ CONFIRMATIONS : answers
  DEVICES ||--o{ FLAGS : sends
  REPORTS ||--o{ CONFIRMATIONS : receives
  REPORTS ||--o{ FLAGS : receives
  REPORTS ||--o{ MODERATION_ACTIONS : receives

  DEVICES {
    uuid id PK
    text device_token
    int reputation_score "not used"
    timestamptz created_at
  }
  REPORTS {
    uuid id PK
    uuid reporter_device_id FK
    geography location
    text type
    text severity
    text status
    timestamptz created_at
    timestamptz last_confirmed_at
    timestamptz resolved_at
    timestamptz auto_hidden_at
    timestamptz summarized_hidden_at
  }
  CONFIRMATIONS {
    uuid id PK
    uuid report_id FK
    uuid device_id FK
    text vote
    text vehicle
    timestamptz created_at
  }
  FLAGS {
    uuid id PK
    uuid report_id FK
    uuid device_id FK
    text reason
    boolean resolved
    timestamptz created_at
  }
  MODERATION_ACTIONS {
    uuid id PK
    uuid report_id FK
    text action
    text reason
    timestamptz created_at
  }
```

- `reports.status` is `active`, `resolved` (a Cleared report) or `hidden`.
  Expiry is worked out from the dates when Reports are read.
- `reports.resolved_at` is when the Report was cleared. Hiding keeps it, so a
  restored Report comes back as it was.
- `reports.auto_hidden_at` is set only when Flags hid the Report. Blocks are
  worked out from it, not stored. `summarized_hidden_at` is the hiding the owner
  was last told about.
- `confirmations` holds each device's current answer to a Report: a Vote or a
  Passage. A new answer replaces the earlier one.
- Rows are never deleted automatically.

Migrations are numbered SQL files, applied once each. Never edit one that was
released: add another.

## API

| Method and path                            | Who       | Purpose                                      |
| ------------------------------------------ | --------- | -------------------------------------------- |
| `GET /api/reports`                         | anyone    | Current and just cleared Reports, by area    |
| `POST /api/reports`                        | device    | Make a Report                                |
| `POST /api/reports/:id/confirmations`      | device    | Answer Still there, Cleared or a Passage     |
| `POST /api/reports/:id/flags`              | device    | Flag a Report                                |
| `GET /api/routes/risk`                     | anyone    | Compare routes by the Reports on them        |
| `GET /api/search`                          | anyone    | Find a place                                 |
| `GET /api/search/reverse`                  | anyone    | Name a point on the map                      |
| `GET /api/search/link`                     | anyone    | Read a place from a Google Maps link         |
| `GET /api/moderation/flags`                | moderator | Reports that were flagged or hidden by Flags |
| `POST /api/moderation/reports/:id/hide`    | moderator | Hide a Report                                |
| `POST /api/moderation/reports/:id/unhide`  | moderator | Restore a Report and close its Flags         |
| `POST /api/moderation/reports/:id/dismiss` | moderator | Close a Report's Flags without hiding it     |
| `GET /api/health`, `GET /api/health/ready` | anyone    | Is the API running, and can it use its data  |

- "Device" means the `X-Device-Token` header, "moderator" the
  `MODERATOR_TOKEN` setting as a bearer token.
- A blocked device gets `403` with the code `device_blocked` and the end date.
- Sending too much gets `429`.

## Known limits

- Device identities are free to create. A determined person can hide true
  Reports or avoid a block. The second decision record explains why this is
  accepted for now.
- One server means that when it is down, everything is down.
- A Report is a point, not a stretch of road.
