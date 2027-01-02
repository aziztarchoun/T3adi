# T3adi?

![github_image_logo](docs/github.png)

An open-source community map that answers one question for drivers in Tunisia:
**can I get through?** It is made for floods and cut roads when it rains, and
also shows potholes, accidents and obstacles.

> **This project shows user-submitted, unverified reports.** It is not an
> official source of road-condition information and should never be the
> only thing you rely on when deciding whether a road is safe to drive on.

## Why this exists

When it rains hard, drivers don't know which roads they can still get through.
Information is scattered, late, or by city rather than by road. T3adi lets
people who were just on a road tell the people about to take it.

## How it works

1. Someone makes a Report: the place, the type and how hard it is to get
   through.
2. It shows up on the map with its age and how sure we are: Not confirmed yet,
   Confirmed or Contested.
3. Drivers who were just there answer with one tap: "Still there", "Cleared" or
   "I got through".
4. Old Reports count less and expire by themselves, a flood after 8 hours.

You can also compare routes by the Reports on them, and get warnings on the way
with drive mode, which is a beta. No Reports doesn't mean the road is clear.

There are no accounts. Nobody watches the map either: a Report flagged by three
people is hidden automatically.

The [project plan](docs/PROJECT_PLAN.md) has the exact rules, the database and
the API. The [glossary](GLOSSARY.md) defines the words, and the
[decision records](docs/adr/) explain the big choices.

## Current status

T3adi is getting ready for a quiet launch, planned for mid-January 2027. It will
accept Reports from all of Tunisia and be promoted in Grand Tunis and Sousse
first. There is no public server yet, so
[the current website](https://aziztarchoun.github.io/T3adi/) can't show or send
Reports.

Accounts, photos, free text, notifications and turn-by-turn directions are not
part of the launch. See
[what is done and what is left](docs/PROJECT_PLAN.md#status).

## Tech stack

- **Web app**: React, TypeScript, Vite, MapLibre GL and Tailwind CSS
- **API**: Node.js, Express and TypeScript
- **Database**: PostgreSQL with PostGIS

## Getting started (local development)

### Prerequisites

- Node.js 20+
- Docker (for the local database)

### Setup

```bash
git clone https://github.com/aziztarchoun/T3adi.git
cd T3adi
npm install
cp .env.example .env      # then fill in any values you need (see comments)
docker compose up -d      # starts Postgres + PostGIS on localhost:55432
npm run db:migrate --workspace=apps/api   # creates the tables
npm run db:seed --workspace=apps/api      # optional: adds two sample reports
```

Run `db:seed` again whenever the sample reports have expired. It only works on
a database on your own computer.

Then, in separate terminals:

```bash
npm run dev:api   # starts the backend on http://localhost:4000
npm run dev:web   # starts the frontend on http://localhost:5173
```

Open http://localhost:5173 in your browser. For phone testing, use the LAN
address printed by Vite, for example `http://192.168.0.118:5173`.

See [`.env.example`](.env.example) for every environment variable and what
it's for.

## Putting it online

Render runs the website, the API and the database, as described in
[`render.yaml`](render.yaml). [`deploy/render.md`](deploy/render.md) explains the
setup. [`deploy/README.md`](deploy/README.md) explains how to try it on your
computer or run it on your own server.

Until Render is set up, merging into `main` still publishes the website alone
to GitHub Pages.

## Project structure

```
apps/web       React frontend
apps/api       Express backend
packages/shared   Types and validation schemas shared by both
deploy         Production setup, releases and backups
docs/          Project plan, decision records and brand guidelines
```

## Contributing

Contributions are very welcome, including from beginners. Please read
[`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a pull request, and
[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) for community expectations.

Good first places to look: the open issues, and
[what is left before the launch](docs/PROJECT_PLAN.md#status).

## Security

Please see [`SECURITY.md`](SECURITY.md) for how to report a vulnerability
— do not open a public issue for security problems.

## License

[MIT](LICENSE)
