# @fifthbell/brokaw

Server-side renderer and Handlebars template bundle for fifthbell pages.

## What it does

- Renders canonical content documents into HTML
- Supports every layout declared by the packaged Cronkite manifest, including
  article, homepage, category, search, 404, live-story, link-in-bio, media, and
  standalone pages
- Ships reusable Handlebars templates, partial dependency metadata, and compiled CSS
- Ships the complete Fifthbell live-program page, renderer media, local fonts, and a versioned integrity manifest
- Ships a CLS-owned social-image renderable and provider-neutral Remotion short-video renderable

## Installation

```bash
npm install @fifthbell/brokaw
```

## Basic usage

```ts
import { render } from "@fifthbell/brokaw";

const html = render(doc);
```

`doc` must match the normative canonical schema in
[src/schemas/canonical-document.schema.json](src/schemas/canonical-document.schema.json).
TypeScript declarations are generated from that schema; runtime rendering validates
against the same artifact.

### Optional real user monitoring

Public pages render without monitoring unless a complete `rumConfig` is supplied. The contract requires the public app monitor ID, application version, AWS region, Cognito identity pool ID, and guest role ARN. Brokaw validates the complete configuration and does not embed tenant deployment identifiers in the package. Members it does not know are ignored and counted, never rendered (see [docs/cronkite-compatibility.md](docs/cronkite-compatibility.md#unrecognized-input)).

When enabled, the shared standard and 404 shells collect only performance and filtered JavaScript-error telemetry. Page IDs use `window.location.pathname`; cookies, HTTP telemetry, resource URLs, X-Ray, and replay are disabled. Loader failures are isolated from page rendering and navigation.

## Exports

- `@fifthbell/brokaw` -> renderer entrypoint
- `@fifthbell/brokaw/cronkite-manifest.json` -> data-only CLS capability manifest
- `@fifthbell/brokaw/video` -> bundleable Remotion short-video entrypoint
- `@fifthbell/brokaw/schemas/canonical-document.schema.json` -> canonical input contract
- `@fifthbell/brokaw/schemas/cronkite-manifest.schema.json` -> CLS manifest contract
- `@fifthbell/brokaw/schemas/feed-renderable-input.schema.json` -> CMS-owned feed renderable input boundary
- `@fifthbell/brokaw/schemas/redirect-input.schema.json` -> redirect page input: one active redirect intent (gaulatti/ariston#211)
- `@fifthbell/brokaw/schemas/robots-input.schema.json` -> robots.txt input: the site's rules and sitemap URLs (fifthbell/cronkite#156)
- `@fifthbell/brokaw/schemas/sitemap-input.schema.json` -> sitemap file input: story URLs with real lastmod (fifthbell/cronkite#155)
- `@fifthbell/brokaw/schemas/sitemap-index-input.schema.json` -> sitemap index input: the sitemap files with their lastmod (fifthbell/cronkite#155)
- `@fifthbell/brokaw/schemas/feed-input.schema.json` -> Atom feed input: the latest released stories of one language (fifthbell/cronkite#157)
- `@fifthbell/brokaw/schemas/live-program-release-input.schema.json` -> generic live-program release input
- `@fifthbell/brokaw/partial-deps.json` -> partial-to-layout dependency map
- `@fifthbell/brokaw/program-widgets` -> generic program-output widgets (Ticker, ChyronHolder, BroadcastHeader, ClockWidget, QRCodeWidget, LiveIndicator, LogoWidget, Slideshow, StreamWall, WebrtcGuestSource, Scoreboard, CornerBug, SceneTransitionOverlay, FadeToBlack, FullScreen, LowerThird, SceneNotice, BroadcastLayout), moved from `@gaulatti/bleecker` 0.1.66 with the same names and props
- `@fifthbell/brokaw/program-widgets/program-widgets.css` -> their styles; every class and keyframe is prefixed `brokaw-`

The root module also exports `cronkiteManifest`, `outletConfig`, `version`,
`render`, `fontFiles`, `buildInstagramImageHtml`, and
`liveProgramReleaseFiles`. See [docs/cronkite-compatibility.md](docs/cronkite-compatibility.md)
for ownership, validation, system-page, asset, and release-ordering details.

`@fifthbell/brokaw/program-widgets` also exports the optional program audio output
contract: `PROGRAM_AUDIO_OUTPUT_PORT` (value `1`), `ProgramAudioOutputPort`, and
`ProgramAudioAttachment`. Pass an `audioOutputPort` to `WebrtcGuestSource` to route
the received guest audio track to the host's `program` channel. The host may return
`null` when it cannot attach; in that case the widget keeps its existing element
playback and panning behavior. The port receives gain and pan updates and is detached
when the track or source ends. `suppressAudio` prevents port attachment. Video audio
is not sent through this contract.

A document may carry an optional `capturedSelection`. When it does, every runtime
reader on the page (weather, menu navigation and previews, search, Mediathek)
reads that captured generation instead of its current source. Without one, the
page is unchanged. See [docs/captured-catalog-readers.md](docs/captured-catalog-readers.md).

## Fifthbell live-program bundle

`liveProgramPageFiles()` returns the deployable bundle as deterministic `{ key, body, contentType }` entries. It includes `index.html`, versioned JavaScript and CSS, every image/audio/font dependency, and `live-program-manifest.json`. The manifest records the Brokaw package version, renderer schema version, file byte sizes, content types, and SHA-256 digests. It is also an `alcantara.program-template` contract: it declares the renderer entrypoint, supported capabilities, accepted signals, and the runtime parameters Alcantara supplies. A publisher such as Cronkite must upload every returned key under the same public prefix; the relative URLs then work at any Cronkite-owned path.

**Publishing (fifthbell/cronkite#175).** The package's `dist/cronkite-manifest.json` lists the fifthbell
release as static assets: immutable files under `html/program-releases/<version>/` and then `html/program.html`
(`no-store`). Cronkite writes them with the rest of its basement when it publishes the basement of this version,
into targets the CMS signs, and the basement receipt records the version and keys. There is no upload by hand.
Rolling back is making an earlier version (0.1.89 or later) npm's `latest` and publishing the basement again.

A fifthbell release is done only after all of these:

1. Release this package (its tag publishes to npm).
2. Redeploy Cronkite: `gh workflow run Deploy -R fifthbell/cronkite`.
3. Check `https://cdn.fifthbell.com/_cronkite/basement.json` names the version.
4. Register the new manifest on the Alcántara show, with the Alcántara action `program_rename_program`:
   `program_id` and `next_program_id` both `fifthbell`, `template_url`
   `https://cdn.fifthbell.com/html/program-releases/<version>/live-program-manifest.json`.
5. Load `https://cdn.fifthbell.com/html/program.html`: it draws the scene on air, with no console errors.

The released manifest names `html/program.html` as its `stableEntrypoint`, so Alcántara renders that page and its
address is the same for every version. Step 4 therefore reloads the page on air and does not interrupt the
broadcast; its dry run says so ("the broadcast is not interrupted"). If the dry run instead says the renderer
restarts, the program is off air for about 20 seconds: that happens once, the first time a show moves from a
release-folder address to the stable page, and whenever a rollback goes to a version before 0.1.97.

A rollback ends with steps 3 to 5 for the earlier version.

`liveProgramReleaseFiles({ programId, apiBaseUrl })` is the manifest-declared
request renderable. It preserves the raw bundle export, emits versioned release
objects, and places the configured `html/program.html` commit point last.

```ts
import { liveProgramPageFiles } from "@fifthbell/brokaw";

for (const file of liveProgramPageFiles()) {
  await publish({
    key: file.key,
    body: file.body,
    contentType: file.contentType,
  });
}
```

The standalone renderer uses Alcantara's public, program-scoped contract:

- initial snapshot: `GET /program/:programId/state`
- updates: `GET /program/:programId/events` as server-sent events
- state ordering: the non-negative integer `version` supplied by Alcantara
- renderer schema: `schemaVersion` 1 or 2 when present; absent schema versions remain compatible with Alcantara's public payload
- the manifest declares template contract version 2, which is what delivers `fade_to_black` and `chyron_update`

On its own page the renderer draws the layers the scene on air names: the Fifth Bell program (`fifthbell*`), `video-stream` (HLS or a file), `toni-chyron`, the clock corner and `toni-logo`, and it fades to black with the program. A `webrtc-guest` scene draws its slot from the program's public output (`POST /webrtc/public-output-token`, gaulatti/alcantara#905) and stays empty where Alcántara does not offer it. It does not draw or the animated scene transitions other than the program's stinger video. A chyron sequence advances by itself, and a take with `webm-stinger` plays the program's first stinger over the cut. A host that passes `sceneMetadata` draws the other layers itself.

Alcantara registers the versioned public URL of `live-program-manifest.json`, resolves the relative `entrypoint`, and uses the declared `capabilities` to expose only applicable controls. The `control.signals` allowlist is the complete set of SSE signal types this renderer accepts; adding renderer behavior requires updating that contract in the same release.

A scene with the program content can carry a live radio stream under it. Set these beside the other content settings in the scene metadata (`fifthbell` or `fifthbell-content`):

- `radioStreamUrl`: an absolute https address of a live audio stream; empty (the default) or anything else is off
- `radioStreamVolume`: 0 to 1, default 1
- `radioStreamName` and `radioStreamOrigin`: the station and place on the on-screen credit; no name, no credit

The level also follows the mixer's Stream channel (`streamMasterVolume`, `streamMuted`), the host's `masterGain` and fade to black, and drops to a fifth while the pipes cue sounds. Scenes that share an address keep one connection. A stream that fails, ends or stops advancing for 15 seconds is opened again after 3 to 30 seconds. The credit shows only while the stream is playing, and stays hidden during the callsign and in scenes with a chyron. The browser must allow autoplay with sound.

Cronkite can configure a published bundle at runtime by defining `window.__FIFTHBELL_LIVE_PROGRAM_CONFIG__ = { programId, apiBaseUrl }` before the module script runs, or by supplying `programId` and `apiBaseUrl` query parameters. Build-time `VITE_PROGRAM_ID` (default `fifthbell`) and `VITE_API_BASE_URL` are fallbacks. The API base can be an Alcantara origin, an origin ending in `/program`, or the complete `/program/:programId` endpoint; the complete endpoint form remains compatible with existing builds.

The renderer keeps its last valid state while SSE is unavailable, reconnects automatically, and fetches a fresh snapshot before consuming each new stream. Newer snapshots reconcile missed events; malformed, cross-program, incompatible-schema, stale, and out-of-order updates are ignored with a diagnostic console warning.

All presentation files are owned and packaged by Brokaw. Alcantara supplies state and events only; it is not an asset origin.

## Development

```bash
npm install
npm run typecheck
npm run test:unit
npm run build
npm run verify:packed-contract
npm pack --dry-run
npm run storybook
```

`npm run storybook`, `npm run build-storybook`, and `npm run test:storybook`
first build the package and prepare its public declaration and outlet metadata.
The metadata stories read those actual build artifacts from `package-metadata/`;
they do not import the Node renderer into a browser. Preparation rejects missing
or inconsistent package/version/manifest artifacts and removes previously served
metadata on failure. Only `cronkite-manifest.json` and `outlet-config.json` are
served from the generated `.cache/storybook-package-metadata` directory.

For headless browser checks, install the repository-pinned Chromium with
`npx playwright install chromium`, then run `npm run test:storybook`. These checks
exercise the registered stories in a real browser; unit tests remain available
separately through `npm run test:unit`.

`npm run test:coverage` runs the unit and browser projects together and writes
native Istanbul measurements to `coverage/coverage-final.json`. Each run keeps
its original reports and config observations in a new `coverage/run-*` directory.
The config supplement evaluates the unchanged actual Vitest config in two Node
ESM host contexts: with `__dirname` absent and with its real directory explicitly
provided. This exercises both supported config branches; it does not establish
historical CommonJS-loader acceptance. The collector verifies exact runtime
text, source identity and native ranges, then uses the same official AST
remapper and upstream Istanbul aggregation as the test toolchain. Overlapping
application/config records or changed source identities fail rather than
replacing counters.

Failed tests remain failures even when their native measurements are retained.
A generated report is not a 100% coverage claim or a Clouseau approval. The
complete-source gate also checks the scripts and configuration, not only `src`.
After coverage, generated `dist` and `storybook-static` JavaScript are removed
so they cannot duplicate the actual source inventory; run `npm run build` or
`npm run build-storybook` again when those artifacts are needed.

Live program refreshes adopt post-relevance changes even when event/post IDs and
counts stay the same. Audio bus updates preserve each instant's base gain and
apply mute/gain changes to an already playing song. Scene crossfades keep progress
within its valid range, and old fade/load callbacks cannot clear a newer scene's
media ownership. Unmounting cancels the component's pending media work and stops
its own media without stopping unrelated players. Acceptance stories use actual
browser decoding/playback with valid local PCM WAVs and normal pointer activation;
they do not claim physical audio-output verification.

## Publish flow

- CI validates typecheck, unit tests, and package build on pull requests and `main` pushes.
- Package publish is triggered by pushing a `v*` tag.

### Versions, rollout and rollback

- A published version is immutable: npm never lets the same number be published
  again, even after an unpublish. A defect is fixed in a new version. Check
  `npm view @fifthbell/brokaw versions` before choosing a number.
- Publishing changes nothing on the site by itself. Cronkite takes the package
  at npm's `latest` dist-tag when it next starts, and the CMS then requests the
  basement refresh. A tenant never pins a version.
- Captured-catalog readers stay off until the selection producer supplies
  `capturedSelection` ([captured catalog readers](docs/captured-catalog-readers.md)).
- Rollback: move `latest` back to the last good version
  (`npm dist-tag add @fifthbell/brokaw@<version> latest`) and restart Cronkite.
  Never edit an extracted package in place. To turn off only the captured
  readers, stop supplying `capturedSelection`.
- Cronkite's `docs/OPERATING.md` ("Upgrade a CLS") has the checks to run after
  either restart.

### Mediathek

The `media-page` renderer emits one shared page for `/mediathek/<assignment-key>`.
Its browser script selects the assignment from the URL and fetches
`contents/assignments/<key>.json`; neither the HTML nor its canonical document is
assignment-specific. Storybook `Pages/MediaPage` uses Mediathek URLs.

Every `media-page` document must supply `assignmentMediaBaseUrl`: a completed
absolute HTTP(S) directory ending in `/contents/assignments/`, including its
trailing slash, without credentials, query or fragment. The browser appends only
the encoded opaque assignment key and `.json`; it does not infer an origin from
the page URL or use a package fallback. The static manifest document explicitly
supplies Fifthbell's preview value. Cronkite replaces it from its configured
tenant CDN directory for basement publication; a direct CMS render supplies its
own completed value.

The manifest declares this shell as a single `media-page` system variant at
`html/mediathek/index.html`. A basement refresh publishes it alongside search,
404 pages, and static assets. Ariston's successful-publication receipt handler
requests that refresh when it detects a new CLS version. Restarting Cronkite
loads npm `latest`; publication follows the CMS refresh, rather than startup.
Storybook `Pages/MediaPage/SharedSystemPage` previews the manifest document.

Local packed-consumer checks verify the source candidate; they do not publish or
adopt it. The current-main `0.1.72` article candidate and the earlier Mediathek
`0.1.72` rehearsal have different contents. A combined package needs its own
reviewed release artifact and explicit publication decision before normal
Cronkite adoption and the CMS-triggered refresh are verified together.

## Pull request verification

Local agent review uses the shared `clouseau` skill with the developer's
authenticated coding harness and the `.clouseau-local.json` recipe; it needs no
CI provider keys. `AGENTS.md` owns the rule: run it against the final committed
change before opening a PR, repair findings, and publish the passing signed
receipt in the initial ready PR body. Never push directly to `main`.

Every PR runs:

- `npm run typecheck`,
- the Vitest `unit` project also covers `scripts/*.test.ts` (packed-contract checks run against a fictional package through an offline `npm` shim) and `.storybook/*.test.ts` (Storybook main configuration),
- `npm run test:coverage`: the Vitest `unit`, `dom` (component tests that need a DOM) and `storybook` projects under V8 coverage, with exactly 100% line and branch coverage required over `src`,
- `npm run build` and the packed declarative contract check (`node scripts/verify-packed-contract.mjs`),
- the workflow-contract tests in `.github/tests`.

The Clouseau gate requires exactly 100% line and branch coverage over every
non-test file in `src`; new behaviour needs a test, never a coverage pragma.
Until the suite reaches that bar the coverage step fails, so a PR stays in
human review and is merged by the owner rather than automatically.

A PR carrying an authenticated local review stamp is verified by the pinned
Clouseau engine without AI credentials; unstamped PRs use the CI reviewer.
Passing reviews receive a bot approval and native auto-merge. Unresolved
product-direction questions go to the owner, and changes to review controls need
the owner's `/approve-intent <head SHA>` comment. See [the purpose
contract](.github/clouseau.md). The CI engine is resolved from protected
Clouseau `main` at the start of each run (see
[automatic Clouseau CI upgrades](https://github.com/gaulatti/clouseau/blob/main/docs/automatic-ci-upgrades.md)).

Package publication and the Storybook deployment stay separate, explicitly
authorized workflows outside this review contract.

CI needs these repository secrets: `DEEPSEEK_API_KEY` and `TYPESAFE_API_KEY` for
the CI reviewer, and `DEPLOYMENT_TOKEN` (a token with contents write access
from an identity other than `github-actions[bot]`) for automatic repairs.
