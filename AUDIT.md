# Repository audit: 2026-12-01

Scope: application source, IndexedDB storage, scoring replay, exports, server,
package configuration, PWA setup, and repository documentation. No UI redesign.
The user's private `.env` was preserved; its contents were not inspected or copied.

## Cloud removal

Removed client push/pull/background sync, sync status controls, MongoDB connection,
models, API routes, middleware, Mongoose, and CORS. Express remains for static
hosting and the health endpoint. `.env.example` now contains only `PORT`.
Any existing MongoDB setting in the private `.env` is unused.

The existing `CricketScorerDB` is upgraded in place. Version 1 remains declared
only to support upgrades; version 2 removes sync indexes and metadata without
changing player IDs, match IDs, or events. Reset affects only local records.
No remote database was connected to or erased.

## Opening selections

Fixed `createMatch` dropping the `openers` object supplied by setup. Opening
striker, non-striker, and bowler now persist in each match. The second-innings
transition updates React's match state as well as IndexedDB. Opening selections
are no longer passed through a separate app-wide state that could belong to a
different match. Scoring components are keyed by match ID.

## Saved stats

Career statistics and match summaries now supply saved openers when replaying
both innings. The engine also honors player IDs on recorded deliveries and swaps,
including the older `strikerId` spelling. Previously, replay could credit runs to
the first roster member even when the stored delivery identified another batter.

Legacy boolean deletion flags are handled consistently. Player-profile requests
ignore stale responses after changing profiles. Zero-run bowling spells now count
as best figures when they are the player's first spell.

Recovery is limited to information that still exists: correct recorded player IDs
or saved openers can restore attribution during replay. Missing or previously
overwritten historical identities cannot be inferred reliably. No historical
events are rewritten by these fixes.

## CSV exports

Match exports now read the engine's `batsmanStats` and `bowlerStats` maps, actual
player IDs, dismissal types, wicket fields, and rule names. Strike rates are
calculated from runs and balls in both scorecard and career exports. Match roster
snapshots provide names when the current player list is unavailable.

## Validation

- `npm test`: 36 passing tests, including six new persistence/export regressions.
- Legacy database upgrade preserves records and removes obsolete sync metadata.
- Both innings' selected openers survive closing and reopening storage.
- Hasan's 62 remains his after reload, completion, creation of another match,
  career replay, CSV export, and undo.
- Production Vite build and offline Workbox precache generation pass.
- Server startup succeeds without a database connection. HTTP smoke checking was
  blocked by localhost access errors, including after retrying outside the sandbox;
  endpoint responses could not be verified in this environment.
- Browser tool could not reach the local server, so interactive browser testing
  and testing on the user's phone remain unverified.

## Additional findings outside the requested fixes

1. **Unequal team sizes:** setup permits different roster sizes but stores the
   larger size as `playersPerSide`. Wicket limits and last-man transitions on the
   smaller side can therefore be wrong. This needs a decision between enforcing
   equal teams and supporting a separate batting-side size per innings.
2. **Overlapping scoring actions:** scoring buttons do not serialize pending
   writes. Rapid taps or simultaneous tabs can derive events from the same prior
   state and assign duplicate sequence numbers. Event insertion and UI actions
   need concurrency handling before claiming support for these cases.

## Running this version

Use `npm run client` for development. Use `npm run build` followed by `npm start`
for the production app. Deploy the rebuilt app to the existing origin so the phone
can receive the new service worker while online. An offline phone cannot obtain
this update. Keep its existing site data: clearing it deletes locally held records.
CSV exports are readable reports, not restorable database backups.
