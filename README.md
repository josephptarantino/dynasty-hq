# Dynasty HQ

A one-page command center for a 12-team dynasty fantasy football league (Sleeper, 1QB, full PPR). It answers the questions a dynasty manager actually has: *what is my roster worth, when is my window, should I make this trade, who do I take at my pick, and what does this week look like?*

**Live site:** https://dynasty-hq-joe.vercel.app

Built by Joe Tarantino with Claude (Anthropic's AI) as the engineering team: Claude Code wrote the data pipeline, the models, the tests and this page, under one rule: *nothing ships unless it beats a simple baseline on data it never saw.*

---

## What it does

| Area | What you see |
|---|---|
| **Home** | League header, my snapshot (record, race for the 1.01 pick, 2028–29 outlook), power rankings that open into strengths and weaknesses, standings, this week's matchups |
| **Weekly** | Lineup alerts (with a "Win / Tank" switch that keeps tank lineups legal), scoreboard, week-by-week history |
| **Team Outlook** | Projected best lineups for 2027–2029 for every team, with a back-tested "how far to trust these ranks" card |
| **Trade Lab + Offseason planner** | Price any trade at market value, then simulate *hold vs. trade* for the next three seasons with roster limits |
| **Draft** | Rookie draft board from many dated sources, a 10,000-draft simulator, per-pick "take now / move on" calls |
| **Players** | Every player opens a card: value from three markets, forecast with ranges, stats, news |
| **Under the hood** | Formula sheet in plain English, model report card, and every rule of thumb listed as one |

Every value comes from one shared module (`core.js`), so the same player, under the same settings, shows the same number on every tab.

## How it was built: AI agents

- **Claude Code (builder).** Wrote the Python data pipeline (Sleeper, nflverse, FantasyPros/DynastyProcess, KeepTradeCut, FantasyCalc, college stats), the models, the evaluation harness, the page and the tests. Each change runs the full test suite before it can be published.
- **Scheduled agents (operations).** A daily task on the owner's Mac pulls fresh league data every morning, rebuilds the data files, refuses to publish if a file's structure looks wrong, publishes, and commits the result. A second task is set up to send an email alert if the sync is missed. Another refreshes the rookie prospect sources twice a week.
- **GM agent (advice).** A Claude agent with read-only tools that run this page's own engines headlessly (Trade Lab, Outlook, planner). It answers with a verdict, the numbers, how sure it can be, and what would change its mind, and writes a Tuesday briefing. It can prepare fixes but never publishes and never writes to the league.

## Honest testing

The project's rule: **a model is shown as a forecast only if it beats a simple baseline in a rolling, chronological test.** The method is chosen on a development period (with a Holm correction when several are compared), then scored once on a later final period. Training-set numbers are never called "unseen."

What that rule produced, including the failures:

- **Look-ahead found and removed.** The original backtest leaked the future: scrambling later seasons changed 1,591 of 1,633 earlier forecasts. After the rebuild, 0 of 1,718 change (`test_no_lookahead`, run on every change).
- **Most fancy models lost.** In the rolling re-test only the wide-receiver next-season blend beat plain market value; other positions use market value or last season's points. College stats did not beat NFL draft slot, so draft slot is used alone.
- **Withdrawn after failing:** breakout odds, opportunity scores, value-driver edges, a "sell high" signal from a month's value change (36 mispricing tests, none passed), and a weekly win-chance model for this league (worse than a coin flip on weeks 9–12). Where a model failed, the page shows labelled base rates (what actually happened) instead.
- **Tested on other people's leagues.** Team Outlook ranks were back-tested on 147 public leagues of the same format (rank agreement about 0.5; they tie a simple sum of market values, so the page says exactly that). A "stud premium" in trades was tested on 6,715 trades from 200 public leagues: none was found, so Trade Lab adds values up plainly.
- **Rules of thumb are labelled.** Anything not tested (tank lineups, strengths/weaknesses thresholds, fairness bands, the draft simulator's behaviour) carries a "heuristic" tag and appears in one list on the page.
- **29 automated check suites** (hundreds of individual checks) cover cross-tab consistency, legal lineups, pick ownership against Sleeper, phone layout and tap targets, and that every number quoted on the formula sheet equals the number the page uses.

## Technical notes

- Static site: `index.html` plus plain JavaScript data and view files. No framework, no server, no tracking, no accounts.
- Data files are rebuilt every morning from public, read-only sources (Sleeper API GET requests only).
- Settings (dials, plans, watchlist) live only in the owner's own browser; visitors get a view-only page where nothing they change is saved.
- This repository holds only the website. The pipeline, raw data and evaluation code stay in a private project.

*Fantasy football analysis for fun. Not affiliated with Sleeper, the NFL or any data source.*
