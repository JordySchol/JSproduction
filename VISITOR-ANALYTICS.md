# Website visitor analytics and consent

The static GitHub Pages portfolio has no shared private analytics database. The unlisted `visitor-statistics.html` page is a transparent entry point to the Google account-protected GA4 website property. It does not publish visitor metrics, credentials, or raw events in this repository. The existing publication statistics / weekly impact workflow is separate and unchanged.

## Connected GA4 property

The portfolio is configured with the public measurement ID `G-0GKFVQ17JW`. Collection remains opt-in only. Verify the property connection in Realtime after deploying.

### Setup or future configuration changes

1. Create a Google Analytics 4 property and Web data stream for https://jordyschol.github.io/JSproduction/ at https://analytics.google.com/.
2. In Admin → Data collection and modification → Data streams → Web → select the portfolio stream, copy its `G-...` measurement ID. No API key, OAuth token, or password is needed in the repository.
3. Set `MEASUREMENT_ID` in `site-privacy.js` to that value. Increment the script cache version on all pages when deploying. Consent is versioned against the measurement ID: adding/changing this configuration re-prompts visitors before tracking begins.
4. In GA4 turn off Google Signals, advertising features and data sharing you don't need. Disable Enhanced Measurement (standard page views and engagement still work); the site's explicit configuration strips URL query strings/hashes and referral paths. Do not add advertising tags, other tracking libraries or user IDs. Check property-level settings independently; this code alone cannot guarantee every GA property setting.
5. Test opt-in from a fresh profile and check GA4 Realtime, then reject and confirm zero Google Analytics / external service requests in the network panel.

The consent gate uses basic consent mode: even the GA4 script is not fetched until explicit analytics consent. Rejecting all does not send a denial ping. The separate external-services toggle covers live Dimensions and Altmetric badge scripts, Google's font service and profile icons, external featured paper figures, and Crossref / OpenAlex / Europe PMC browser calls. Primary navigation, locally available publication information and existing server-collected citation data work independently. External links are normal user-initiated navigations. GitHub Pages may still process requests as necessary to host the site.

Consent stores two booleans, the version, and a timestamp locally for 180 days, then expires. Rejection is not counted. Withdrawal turns off analytics, deletes this project's prefixed first-party analytics cookies, and reloads the page to remove previously loaded third-party code. Third-party-domain cookies and data already transmitted cannot be erased by JavaScript on this origin.

The analytics page is unlisted/noindex, not access-controlled by itself. Its actual reports are access-controlled in GA4. Counts represent only consenting and measurable users; never report them as total traffic.
