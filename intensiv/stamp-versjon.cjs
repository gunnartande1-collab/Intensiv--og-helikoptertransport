
'use strict';

/* ======================================================
   OPSIX – INTENSIV
   Automatisk og uavhengig versjonering
====================================================== */

const { execFileSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const htmlPath = join(__dirname, 'index.html');

const repository =
  'https://github.com/gunnartande1-collab/Intensiv--og-helikoptertransport.git';

/* Kun filer som tilhører intensivskjemaet. */

const trackedFiles = [
  'intensiv/index.html',
  'intensiv/style.css',
  'intensiv/script.js'
];

const git = args =>
  execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    timeout: 60000
  }).trim();

const commit =
  process.env.CF_PAGES_COMMIT_SHA ||
  git(['rev-parse', 'HEAD']);

if (!/^[0-9a-f]{40}$/i.test(commit)) {
  throw new Error('OPSIX: Ugyldig commit-ID.');
}

/* Hent GitHub-historikk og versjonstagger. */

if (git(['rev-parse', '--is-shallow-repository']) === 'true') {
  git(['fetch', '--unshallow', '--tags', repository]);
} else {
  git(['fetch', '--tags', repository]);
}

/* Finn intensivskjemaets egne versjonstagger. */

const tags = git([
  'tag',
  '--merged',
  commit,
  '--list',
  'intensiv-v*',
  '--sort=-version:refname'
])
  .split('\n')
  .filter(tag => /^intensiv-v\d+\.\d+\.\d+$/.test(tag));

let version = '';
let label = 'Ukjent';

if (tags.length > 0) {

  const tag = tags[0];

  const changedFiles = git([
    'diff',
    '--name-only',
    tag,
    commit,
    '--',
    ...trackedFiles
  ]);

  const releaseVersion = tag.replace(/^intensiv-v/, '');

  if (changedFiles) {
    label = releaseVersion + ' (endret)';
  } else {
    version = releaseVersion;
    label = version;
  }
}

/* Oppdater kun intensivskjemaets HTML. */

const html = readFileSync(htmlPath, 'utf8');

const versionElement =
  /<span id="currentVersion"(?: data-version="[^"]*")?>[^<]*<\/span>/g;

if ([...html.matchAll(versionElement)].length !== 1) {
  throw new Error(
    'OPSIX: Forventet ett currentVersion-element.'
  );
}

const attribute = version
  ? ' data-version="v' + version + '"'
  : '';

const updatedHtml = html.replace(
  versionElement,
  '<span id="currentVersion"' +
    attribute +
    '>' +
    label +
    '</span>'
);

writeFileSync(htmlPath, updatedHtml, 'utf8');

console.log('OPSIX Intensiv: Versjon ' + label);
