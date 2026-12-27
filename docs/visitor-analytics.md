# Website visitor analytics and consent

The static GitHub Pages portfolio has no shared private analytics database. The `visitor-statistics.html` page is linked in the public site footer and has a noindex directive. It is a custom dashboard that authorizes report requests in the browser using Google Identity Services and the GA4 Data API. Non-authorized viewers receive no report data; only the Google account with access to the property can fetch the reports. It does not publish visitor metrics, credentials, or raw events in this repository. The existing publication statistics / weekly impact workflow is separate and unchanged.

## Connected GA4 property

The portfolio is configured with the public measurement ID `G-0GKFVQ17JW`. Collection remains opt-in only. Verify the property connection in Realtime after deploying.

### Setup or future configuration changes

1. Create a Google Analytics 4 property and Web data stream for https://jordyschol.github.io/JSproduction/ at https://analytics.google.com/.
2. In Admin → Data collection and modification → Data streams → Web → select the portfolio stream, copy its `G-...` measurement ID. No API key, OAuth token, or password is needed in the repository.
3. Set `MEASUREMENT_ID` in `assets/js/site-privacy.js` to that value. Increment the script cache version on all pages when deploying. Consent is versioned against the measurement ID: adding/changing this configuration re-prompts visitors before tracking begins.
4. In GA4 turn off Google Signals, advertising features and data sharing you don't need. Disable Enhanced Measurement (standard page views and engagement still work); the site's explicit configuration strips URL query strings/hashes and referral paths. Do not add advertising tags, other tracking libraries or user IDs. Check property-level settings independently; this code alone cannot guarantee every GA property setting.
5. Test opt-in from a fresh profile and check GA4 Realtime, then reject and confirm zero Google Analytics / external service requests in the network panel.

The consent gate uses basic consent mode: even the GA4 script is not fetched until explicit analytics consent. Rejecting all does not send a denial ping. The separate external-services toggle covers live Dimensions and Altmetric badge scripts, Google's font service and profile icons, external featured paper figures, and Crossref / OpenAlex / Europe PMC browser calls. Primary navigation, locally available publication information and existing server-collected citation data work independently. External links are normal user-initiated navigations. GitHub Pages may still process requests as necessary to host the site.

Consent stores two booleans, the version, and a timestamp locally for 180 days, then expires. Rejection is not counted. Withdrawal turns off analytics, deletes this project's prefixed first-party analytics cookies, and reloads the page to remove previously loaded third-party code. Third-party-domain cookies and data already transmitted cannot be erased by JavaScript on this origin.

The analytics page is unlisted/noindex, not access-controlled by itself. Its actual reports are access-controlled in GA4. Counts represent only consenting and measurable users; never report them as total traffic.


## Custom read-only dashboard connection

The visitor page is excluded from collection. It requires explicit external-services consent plus a user-requested Google authorization; the Google Identity Services library itself is not loaded before that action. The OAuth access token is kept in memory only, reports are requested with the Analytics read-only scope, and report data are cleared on disconnect, token expiry, or page exit. No API token is written to localStorage, cookies, logs, or GitHub. Google enforces property access on every API request. This is not an authentication wall around the public HTML shell.

The dashboard is now configured with GA4 Property ID `570271760` and a public OAuth web client ID. Live access depends on the owner enabling the Analytics Data API, keeping the account on the OAuth test-user list, and authorizing the read-only scope.

Google Cloud setup:

1. At https://console.cloud.google.com/ create or select a Google Cloud project. In APIs & Services → Library, enable **Google Analytics Data API** (not Analytics Admin API).
2. In Google Auth Platform, configure Branding with app name "Jordy Schol Website Statistics", your Google account as support email, and your own developer contact. For an owner-only dashboard, use External audience in Testing and add your Google account as a test user (or Google's Personal mode if offered and suitable). Retain restricted audience; do not publish an unverified app to the public.
3. In Data Access, add the read-only scope `https://www.googleapis.com/auth/analytics.readonly`.
4. Clients → Create client → Web application. Add **https://jordyschol.github.io** as the Authorized JavaScript origin, no path or trailing slash. The browser token popup flow does not need a redirect URI or client secret.
5. Copy the client ID ending in `.apps.googleusercontent.com`. In Google Analytics, locate the numeric Property ID under Admin → Property details. The Measurement ID starting G- and numeric Stream ID are different.
6. Set the public `clientId` and `propertyId` in `assets/js/visitor-dashboard.js`, update its script cache version on `visitor-statistics.html`, and deploy. The report queries filter to the site web stream `16559280189`. Do not publish the OAuth client secret or any access tokens.
7. Open the visitor page, permit external services, prepare Google sign-in, then connect with the authorized GA4 account. Check reports against Google Analytics for the same date range. If sign-in is blocked, check the test-user list, OAuth client origin, read-only scope and enabled API.

Report methods: authenticated `batchRunReports` requests (at most five per batch; per-report fallback for bad requests); periods use complete calendar days in the property time zone, ending yesterday. Day, ISO week and month user counts are queried independently, not summed. The map uses the local world geometry already used by the publication-statistics geography chart. Reports may be delayed, thresholded, sampled or otherwise incomplete. No absent values are imputed. Auto-refresh runs every five minutes while the tab is visible and authorization remains valid; manually refresh at any time. This does not change the weekly publication-impact collector.

## Private website comparison

The visitor dashboard includes a separate 7-, 30-, or 365-day comparison. All sites use the same explicit calendar-date range ending three days before the current Pacific date to reduce Search Console processing lag. Google Analytics uses each property's configured time zone. Unique users are requested directly for the whole date range, never summed from shorter periods. Search Console returns property-level clicks, impressions, CTR and average position, not a fixed keyword rank.

Jordy and Luca are defined in `COMPARISON_SITES` in `assets/js/visitor-dashboard.js`. Luca's GA4 property ID is 571728772 (owner supplied; live reporting access remains to be verified); his web stream ID is 16633725906. Search Console requires verification of the new domain. To add Akira, Clara or other sites, add a new entry with a unique key, display name, domain, numeric property ID, numeric stream ID, Search Console property identifier and colour. Verify each site in Search Console and grant the same Google account read access to each GA4 and Search Console property. For each property, use the actual identifier (for example, `sc-domain:lucaambrosio.com` for a verified domain property). The existing read-only Analytics and Search Console authorization is reused; no metrics, access tokens, or private reports are stored in the repository. Missing or denied reports are rendered as unavailable, never invented zero counts.
