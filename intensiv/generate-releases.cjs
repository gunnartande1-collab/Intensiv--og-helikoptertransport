
'use strict';

/* ======================================================
   OPSIX – INTENSIV
   Automatisk generering av versjonshistorikk

   Henter publiserte versjoner under bygging i Cloudflare.
   Nettleseren kommuniserer ikke direkte med GitHub API.
   Ingen pasientopplysninger behandles.
====================================================== */

const fs = require('node:fs');
const path = require('node:path');

const API_URL =
  'https://api.github.com/repos/' +
  'gunnartande1-collab/' +
  'Intensiv--og-helikoptertransport/releases';

const outputPath = path.join(
  __dirname,
  '..',
  'dist',
  'intensiv',
  'releases.json'
);

/* Hent publiserte versjoner fra GitHub */

async function generateReleases() {

  console.log(
    'OPSIX: Henter versjonshistorikk fra GitHub.'
  );

  const releases = [];
  let page = 1;

  while (true) {

    const response = await fetch(
      API_URL + '?per_page=100&page=' + page,
      {
        headers: {
          'Accept': 'application/vnd.github+json',
          'User-Agent': 'OPSIX-Build',
          'X-GitHub-Api-Version': '2022-11-28'
        },
        signal: AbortSignal.timeout(15000)
      }
    );

    if (!response.ok) {
      throw new Error(
        'GitHub API svarte med status ' +
        response.status
      );
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error(
        'Ugyldig svar fra GitHub API.'
      );
    }

    releases.push(...data);

    if (data.length < 100) {
      break;
    }

    page++;
  }

  /* Behold kun publiserte intensivversjoner */

  const publishedReleases = releases

    .filter(release =>
      release &&
      !release.draft &&
      !release.prerelease &&
      release.published_at &&
     
      (
        /^intensiv-v\d+\.\d+\.\d+$/.test(release.tag_name) ||
        ['v.1.0.0', 'v.1.0.1', 'v.1.1.0'].includes(release.tag_name)
      )


    .map(release => ({
      tag_name: release.tag_name,
      name: release.name || release.tag_name,
      published_at: release.published_at,
      body: release.body || '',
      draft: false,
      prerelease: false
    }))

    .sort((a, b) =>
      new Date(b.published_at) -
      new Date(a.published_at)
    );

  /* Kontroller at versjonshistorikken ikke er tom */

  if (publishedReleases.length === 0) {
    throw new Error(
      'OPSIX: Ingen publiserte intensivversjoner funnet.'
    );
  }

  /* Opprett publiseringsmappe */

  fs.mkdirSync(
    path.dirname(outputPath),
    { recursive: true }
  );

  /* Generer lokal JSON-fil */

  fs.writeFileSync(
    outputPath,
    JSON.stringify(publishedReleases, null, 2) + '\n',
    'utf8'
  );

  console.log(
    'OPSIX: ' +
    publishedReleases.length +
    ' intensivversjoner registrert.'
  );

  console.log(
    'OPSIX: Versjonshistorikk generert i ' +
    'dist/intensiv/releases.json'
  );
}

/* Start generering */

generateReleases().catch(error => {

  console.error(
    'OPSIX: Kunne ikke generere versjonshistorikk:',
    error.message
  );

  process.exitCode = 1;
});
