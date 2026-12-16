# Homepage data

Homepage.js renders metrics and news from the same publication, career and update archives as the rest of the site. Citation counts are tracked Dimensions DOI-collection counts from the latest saved impact snapshot and include coverage.

The daily **Homepage data refresh** workflow reads the official public YouTube Atom feed. Set the repository Actions variable `YOUTUBE_CHANNEL_ID` to the channel ID (starts with UC) if channel metadata discovery is unavailable. No login or browser-side third-party embed is used. Failed feed or thumbnail requests are handled gracefully; previously verified video metadata is preserved.

The workflow commits the cached data and requests a Pages build. If the site's branch-based deployment refuses the built-in token's build request, the owner may optionally configure `HOMEPAGE_REFRESH_TOKEN` with repository contents and Pages write permission. No credential is required for reading YouTube's public feed.

LinkedIn personal posts require approved API access. The homepage links directly to the profile's recent activity, not the viewer's personalized feed. A manually selected post can be set in home-data.json with `linkedin: {"title": "...", "url": "https://www.linkedin.com/posts/...", "date": "YYYY-MM-DD"}`. It is labeled as selected, not live.

The disc hero is an AI-generated scientific concept illustration (not experimental evidence), created as a photorealistic editorial lumbar disc cutaway highlighting annulus anatomy, hydrated nucleus pulposus and regenerative biology, on a deep navy background.
