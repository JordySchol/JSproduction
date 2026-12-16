# Maintaining the career record

The interactive career explorer and traditional/print CVs read the same research
archive and career record directly whenever the page loads. Do not add separate
hard-coded timeline cards.

- Journal publications: update the publication archive (publications.json and
  the corresponding publications.html entry). Include the DOI, title, journal,
  bibliographic year, tags, and, if verified, publicationDate (YYYY-MM-DD or
  YYYY-MM). The existing impact collection can supply indexed publication dates
  for newly added papers. Year-only dates remain marked as unverified months.
- Conference abstracts, chapters, patents and accepted manuscripts: update
  scholarly-outputs.json. Include the year and month, verified conferenceStart
  or conferenceEnd, publicationDate/date, or acceptedDate as appropriate.
- Appointments, degrees, service, awards and grants: update career-data.json.
  Record start/end years and verified startMonth/endMonth or dates; for an
  ongoing appointment use end: null. For a single event, provide year/month or
  a verified date. Qualify estimated or documented dates with datePrecision and
  dateNote rather than inventing exact dates.
- When an accepted manuscript is published, add it to the journal archive and
  remove its inPress record. Both CV views also suppress the stale inPress
  entry if the same DOI or normalized exact title is already published.
- Existing publication discovery remains review-based. Once an item is added
  to the archive, the explorer derives its chronological position, categories,
  research themes and totals without manual edits. Review source metadata when
  adding or correcting a record.

GitHub Actions runs the career timeline regression suite on archive and
career-related updates.
