
'use strict';

/* ======================================================
   OPSIX – BUILD

   Oppretter en separat publiseringsmappe.
   Kun godkjente nettsidefiler publiseres.
   Utviklingsfiler og byggeskript utelates.
====================================================== */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = __dirname;
const output = path.join(root, 'dist');

/* Filer som skal publiseres */

const publicFiles = [
  'index.html',
  'style.css',
  'script.js',
  'OPSIX.jpeg',
  '_headers',
  'robots.txt',

  'assets/opsix-x-192.png',
  'assets/opsix-x-512.png',

  'intensiv/index.html',
  'intensiv/style.css',
  'intensiv/script.js',

  'operatørverktøy/index.html',
  'operatørverktøy/klokker.css',
  'operatørverktøy/klokker.js',
  'operatørverktøy/manifest.webmanifest',
  'operatørverktøy/kommune-data.js',
  'operatørverktøy/postnummer-data.js',
  'operatørverktøy/kommuneoppslag.js',
  'operatørverktøy/veiviser-matriser.js',
  'operatørverktøy/veiviser.js',
  
  'dutytid/index.html',
  'dutytid/style.css',
  'dutytid/app.js',
  'dutytid/regler.js',
  'dutytid/historikk.js',
  'dutytid/varsler.js',
  'dutytid/tid.js',
  'dutytid/manifest.json',
  'dutytid/sw.js',

  'dutytid/icons/opsix-logo.png',
  'dutytid/icons/apple-touch-icon.png',
  'dutytid/icons/icon-192.png',
  'dutytid/icons/icon-512.png',
  'dutytid/icons/icon-maskable.png'
];

/* Kontroller at alle nødvendige filer finnes */

for (const file of publicFiles) {
  if (!fs.existsSync(path.join(root, file))) {
    throw new Error('OPSIX: Mangler nødvendig fil: ' + file);
  }
}

/* Opprett ny publiseringsmappe */

fs.rmSync(output, {
  recursive: true,
  force: true
});

fs.mkdirSync(output, {
  recursive: true
});

/* Generer intensivskjemaets versjonsnummer */

const htmlPath = path.join(root, 'intensiv/index.html');
const originalHtml = fs.readFileSync(htmlPath);

try {

  execFileSync(
    process.execPath,
    [path.join(root, 'intensiv/stamp-versjon.cjs')],
    {
      cwd: root,
      stdio: 'inherit'
    }
  );

  /* Kopier godkjente nettsidefiler */

  for (const file of publicFiles) {

    const source = path.join(root, file);
    const destination = path.join(output, file);

    fs.mkdirSync(path.dirname(destination), {
      recursive: true
    });

    fs.copyFileSync(source, destination);

    console.log('Publiserer: ' + file);
  }

} finally {

  /* Behold original HTML i kildekoden */

  fs.writeFileSync(htmlPath, originalHtml);
}


/* Generer intensivskjemaets versjonshistorikk */

execFileSync(
  process.execPath,
  [path.join(root, 'intensiv/generate-releases.cjs')],
  {
    cwd: root,
    stdio: 'inherit'
  }
);



/* Generer intensivskjemaets versjonshistorikk */

execFileSync(
  process.execPath,
  [path.join(root, 'intensiv/generate-releases.cjs')],
  {
    cwd: root,
    stdio: 'inherit'
  }
);

/* Ferdig */

console.log('');
console.log('OPSIX: Bygging fullført.');
console.log('OPSIX: ' + (publicFiles.length + 1) + ' filer klare.');
console.log('OPSIX: Publiseringsmappe: dist/');
