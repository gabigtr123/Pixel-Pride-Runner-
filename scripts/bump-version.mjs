#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([a-zA-Z]+)(?:\.(\d+))?)?$/;

export function parseSemver(input) {
  const match = String(input).trim().match(SEMVER_RE);
  if (!match) {
    throw new Error(
      `Invalid version "${input}". Expected semver like 4.2.8 or 4.3.0-beta.1 (or keywords: patch, minor, major, alpha, beta, rc).`,
    );
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const preChannel = match[4] ? match[4].toLowerCase() : null;
  const preNum = match[5] !== undefined ? Number(match[5]) : preChannel ? 1 : null;
  return { major, minor, patch, preChannel, preNum };
}

export function formatSemver({ major, minor, patch, preChannel, preNum }) {
  const base = `${major}.${minor}.${patch}`;
  return preChannel ? `${base}-${preChannel}.${preNum}` : base;
}

export function isPrerelease(version) {
  return String(version).includes('-');
}

export function computeNextVersion(currentVersion, target) {
  const cur = parseSemver(currentVersion);
  const keyword = String(target).trim().toLowerCase();

  switch (keyword) {
    case 'major':
      return formatSemver({ major: cur.major + 1, minor: 0, patch: 0, preChannel: null, preNum: null });
    case 'minor':
      return formatSemver({ major: cur.major, minor: cur.minor + 1, patch: 0, preChannel: null, preNum: null });
    case 'patch':
      // If currently on a pre-release (e.g. 4.2.8-beta.1), `patch` graduates it to 4.2.8.
      if (cur.preChannel) {
        return formatSemver({ major: cur.major, minor: cur.minor, patch: cur.patch, preChannel: null, preNum: null });
      }
      return formatSemver({ major: cur.major, minor: cur.minor, patch: cur.patch + 1, preChannel: null, preNum: null });
    case 'alpha':
    case 'beta':
    case 'rc':
      if (cur.preChannel === keyword) {
        return formatSemver({
          major: cur.major,
          minor: cur.minor,
          patch: cur.patch,
          preChannel: keyword,
          preNum: (cur.preNum ?? 0) + 1,
        });
      }
      if (cur.preChannel) {
        return formatSemver({
          major: cur.major,
          minor: cur.minor,
          patch: cur.patch,
          preChannel: keyword,
          preNum: 1,
        });
      }
      return formatSemver({
        major: cur.major,
        minor: cur.minor,
        patch: cur.patch + 1,
        preChannel: keyword,
        preNum: 1,
      });
    default:
      return formatSemver(parseSemver(target));
  }
}

export function computeVersionCode(currentVersion, nextVersion, currentVersionCode) {
  const next = parseSemver(nextVersion);
  if (nextVersion === currentVersion) {
    return currentVersionCode;
  }
  const baseCode = next.major * 10000 + next.minor * 100 + next.patch;
  return Math.max(baseCode, currentVersionCode + 1);
}

function replaceOrThrow(content, regex, replacement, label) {
  if (!regex.test(content)) {
    throw new Error(`Could not find expected version pattern in ${label}`);
  }
  return content.replace(regex, replacement);
}

export function bumpRepoVersion(rootDir, target, { dryRun = false } = {}) {
  const pkgPath = path.join(rootDir, 'package.json');
  const gradlePath = path.join(rootDir, 'android-native/app/build.gradle.kts');
  const swPath = path.join(rootDir, 'public/sw.js');
  const runCardTsPath = path.join(rootDir, 'src/game/runCard.ts');
  const readmePath = path.join(rootDir, 'README.md');

  const pkgContent = fs.readFileSync(pkgPath, 'utf8');
  const pkg = JSON.parse(pkgContent);
  const currentVersion = pkg.version;
  const nextVersion = computeNextVersion(currentVersion, target);

  const gradleContent = fs.readFileSync(gradlePath, 'utf8');
  const codeMatch = gradleContent.match(/versionCode\s*=\s*(\d+)/);
  if (!codeMatch) {
    throw new Error('Could not find versionCode in android-native/app/build.gradle.kts');
  }
  const currentVersionCode = Number(codeMatch[1]);
  const nextVersionCode = computeVersionCode(currentVersion, nextVersion, currentVersionCode);

  const edits = [
    {
      file: pkgPath,
      rel: 'package.json',
      next: replaceOrThrow(
        pkgContent,
        /("version"\s*:\s*")[^"]+(")/,
        `$1${nextVersion}$2`,
        'package.json',
      ),
    },
    {
      file: gradlePath,
      rel: 'android-native/app/build.gradle.kts',
      next: replaceOrThrow(
        replaceOrThrow(
          gradleContent,
          /(versionCode\s*=\s*)\d+/,
          `$1${nextVersionCode}`,
          'build.gradle.kts (versionCode)',
        ),
        /(versionName\s*=\s*")[^"]+(")/,
        `$1${nextVersion}$2`,
        'build.gradle.kts (versionName)',
      ),
    },
    {
      file: swPath,
      rel: 'public/sw.js',
      next: replaceOrThrow(
        fs.readFileSync(swPath, 'utf8'),
        /(const CACHE_NAME = (?:'pixel-stride-pwa-v|`\$\{CACHE_PREFIX\}v))[^'`]+(['`];)/,
        `$1${nextVersion}$2`,
        'public/sw.js',
      ),
    },
    {
      file: runCardTsPath,
      rel: 'src/game/runCard.ts',
      next: replaceOrThrow(
        fs.readFileSync(runCardTsPath, 'utf8'),
        /(PIXEL STRIDE v)[^·\s]+(\s*·)/,
        `$1${nextVersion}$2`,
        'src/game/runCard.ts',
      ),
    },
  ];

  // Only update README's stable download label for stable releases (keep pre-releases off /releases/latest).
  if (!isPrerelease(nextVersion)) {
    edits.push({
      file: readmePath,
      rel: 'README.md',
      next: replaceOrThrow(
        fs.readFileSync(readmePath, 'utf8'),
        /(\[Download Latest APK \(`v)[^`]+(`\)\])/,
        `$1${nextVersion}$2`,
        'README.md',
      ),
    });
  }

  if (!dryRun) {
    for (const edit of edits) {
      fs.writeFileSync(edit.file, edit.next, 'utf8');
    }
  }

  const expectedChangelogs = ['en-US', 'ro'].map(
    (locale) => `fastlane/metadata/android/${locale}/changelogs/${nextVersionCode}.txt`,
  );
  const missingChangelogs = isPrerelease(nextVersion)
    ? []
    : expectedChangelogs.filter((rel) => !fs.existsSync(path.join(rootDir, rel)));

  return {
    currentVersion,
    nextVersion,
    currentVersionCode,
    nextVersionCode,
    prerelease: isPrerelease(nextVersion),
    updatedFiles: edits.map((e) => e.rel),
    missingChangelogs,
  };
}

function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const positional = args.filter((a) => !a.startsWith('--'));
  const target = positional[0];

  if (!target || args.includes('--help') || args.includes('-h')) {
    console.log(
      [
        'Usage: npm run bump -- <patch|minor|major|alpha|beta|rc|X.Y.Z[-pre.N]> [--dry-run]',
        '',
        'Examples:',
        '  npm run bump -- patch          # 4.2.7 -> 4.2.8',
        '  npm run bump -- minor          # 4.2.7 -> 4.3.0',
        '  npm run bump -- beta           # 4.2.7 -> 4.2.8-beta.1 (or 4.2.8-beta.1 -> 4.2.8-beta.2)',
        '  npm run bump -- 4.3.0-rc.1     # explicit pre-release version',
        '  npm run bump -- patch --dry-run',
      ].join('\n'),
    );
    process.exit(target ? 0 : 1);
  }

  const rootDir = path.resolve(import.meta.dirname, '..');
  const result = bumpRepoVersion(rootDir, target, { dryRun });
  const tag = `v${result.nextVersion}`;

  console.log(
    `${dryRun ? '[DRY RUN] ' : ''}Version: ${result.currentVersion} -> ${result.nextVersion} (Android versionCode: ${result.currentVersionCode} -> ${result.nextVersionCode})`,
  );
  console.log(`Channel: ${result.prerelease ? 'Pre-release (does not change /releases/latest)' : 'Stable'}`);
  console.log('Files:');
  for (const file of result.updatedFiles) {
    console.log(`  - ${file}`);
  }

  if (result.missingChangelogs.length > 0) {
    console.warn('');
    console.warn('Warning: Missing Fastlane/F-Droid changelog file(s) for versionCode ' + result.nextVersionCode + ':');
    for (const file of result.missingChangelogs) {
      console.warn(`  - ${file}`);
    }
  }

  if (!dryRun) {
    console.log('');
    console.log('Next steps:');
    if (!result.prerelease) {
      console.log('  1. Add release highlights to CHANGELOG.md and Fastlane changelogs (en-US/ro)');
      console.log('  2. Verify: npm run lint && npm test && npm run build');
      console.log(`  3. Commit & tag:`);
    } else {
      console.log('  1. Verify: npm run lint && npm test && npm run build');
      console.log(`  2. Commit & tag (will publish as GitHub Pre-release):`);
    }
    console.log(`     git add -A && git commit -m "chore(release): ${tag}"`);
    console.log(`     git tag ${tag} && git push origin main --tags`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
