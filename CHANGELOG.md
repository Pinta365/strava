# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Live smoke-test scripts for development (`deno task live:auth`, `deno task live:smoke`), which use credentials from the git-ignored
  `local_test/.env` (template: `.env.example`)
- README "Requirements" section, covering the Strava subscription required for Standard-tier API access since June 2026
- README "Known Issues" section

## [0.1.0] - 2026-12-25

### Added

- `StravaClient.revoke()` and `OAuthManager.revoke()` to deauthorize the app and clear the token store
- `revokeToken()` OAuth helper that calls `POST https://www.strava.com/oauth/revoke` with HTTP Basic auth (the only deauthorization endpoint from
  2027-06-01)
- `DEFAULT_BASE_URL` constant and a public read-only `StravaClient.baseUrl` accessor
- `oauthBaseUrl` client option to override the OAuth base URL (revoke endpoint derived from it)
- Types regenerated from the live Strava Swagger spec: new `SportType` values (`Basketball`, `Cricket`, `Dance`, `HybridRacing`, `Padel`,
  `PhysicalTherapy`, `Volleyball`), `id_str` on activities/athletes, activity `tags`, `UpdatableActivity.tags` and `UpdatableActivity.visibility`
- `CreateActivityData`/`UpdateActivityData`: `tags` (add/remove activity tags; `Commute` cannot be combined with the legacy `commute` parameter) and
  `visibility` (can only be made more restrictive: `followers_only` or `only_me`); `sportType` is now also available on `CreateActivityData`
- `CreateUploadOptions.visibility` (appended to the upload as the `visibility` form field)

### Changed

- All API requests now honour the configured `baseUrl`, including `uploads.create()`, `routes.downloadAsGPX()` and `routes.downloadAsTCX()`
  (previously hardcoded `https://www.strava.com/api/v3`)
- The default base URL is now defined once (`DEFAULT_BASE_URL`) and shared by the client and HTTP layer
- Type generation uses `@pinta365/openapi-typegen` 0.1.0 (fixes arrays of union types, e.g. activity `tags`), with `propertyNaming: "camel"`

### Deprecated

- `clubs.getMembers()`, `clubs.getActivities()` and `clubs.getAdmins()` — Strava removed these endpoints on 2026-09-01

### Fixed

- JSON request bodies are now sent with snake_case keys (e.g. `start_date_local`, `elapsed_time`, `sport_type`, `gear_id`) instead of camelCase
- `uploads.create()` and `routes.downloadAsGPX()`/`downloadAsTCX()` now throw the library's typed errors (`StravaAuthError`, `StravaNotFoundError`,
  `StravaRateLimitError`, `StravaServerError`, `StravaError`) instead of plain `Error`

## [0.0.3] - 2026-01-04

### Added

- Additional JSDoc/TSDoc documentation for TokenStore interface and implementations
- Parameter and return type documentation for OAuthManager methods
- Property descriptions for ClientOptions and AuthCredentials interfaces
- Documentation for StravaClient resource getters and methods
- Constructor and method documentation for PaginatedIterator class
- Installation instructions for multiple package managers (Deno via JSR, Node.js via npm/JSR/pnpm, Bun via JSR/npm)

## [0.0.2] - 2026-01-03

### Added

- Comprehensive JSDoc/TSDoc documentation for all exported symbols
- Parameter and return type documentation for utility functions
- Property descriptions for interfaces and types
- Enhanced documentation coverage to meet JSR publishing requirements

## [0.0.1] - 2026-01-03

### Added

- Initial implementation of Strava API v3 client
- OAuth 2.0 authentication flow with automatic token refresh
- Resource classes for all Strava API endpoints:
  - Athletes (get, getStats, update, getStatsWithActivities)
  - Activities (getById, list, create, update, delete, getWithDetails, analyze)
  - Segments (getById, explore, star/unstar)
  - Segment Efforts (getById, list)
  - Clubs (getById, list, getMembers, getActivities, getAdmins)
  - Gears (getById)
  - Routes (getById, list, downloadAsGPX, downloadAsTCX)
  - Uploads (create, getById)
  - Streams (getForActivity, getForSegmentEffort, getForSegment, getForRoute)
- HTTP layer with:
  - Rate limit tracking and queue management
  - Request retry logic with exponential backoff
  - Request deduplication
  - Automatic error mapping
- Token storage implementations:
  - MemoryTokenStore (default)
  - LocalStorageTokenStore (browser)
  - FileSystemTokenStore (Node.js/Deno)
- Opinionated response transformations:
  - Date string to Date object conversion
  - Response flattening
  - Computed fields (pace, duration, average speed)
- Pagination helpers with auto-pagination iterators
- Build-time type generation from Strava Swagger specification
- Cross-runtime support (Deno, Node.js 18+, Bun, browsers)
- Comprehensive error classes
- Unit tests for core functionality
- Build-time type generation from `https://developers.strava.com/swagger/swagger.json` with automatic external `$ref` resolution
- Opinionated helper methods:
  - `activities.analyze()` - Comprehensive activity analysis with zones, laps, best efforts, and computed insights
  - `athletes.getStatsWithActivities()` - Athlete profile with stats, recent activities, and gear

[Unreleased]: https://github.com/Pinta365/strava/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Pinta365/strava/compare/0.0.3...v0.1.0
[0.0.3]: https://github.com/Pinta365/strava/compare/v0.0.2...0.0.3
[0.0.2]: https://github.com/Pinta365/strava/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/Pinta365/strava/releases/tag/v0.0.1
