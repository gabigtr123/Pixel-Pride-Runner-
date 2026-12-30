#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_REPO = 'gabigtr123/Pixel-Pride-Runner-';
const PLAY_ONLINE_URL = 'https://gabigtr123.github.io/Pixel-Pride-Runner-/';
const PRERELEASE_RE = /-(alpha|beta|rc)/i;

export function isPrereleaseTag(tag) {
  return PRERELEASE_RE.test(String(tag));
}

export function categorizeCommits(commits) {
  const buckets = {
    features: [],
    fixes: [],
    perf: [],
    improvements: [],
    docs: [],
    deps: [],
    other: [],
  };

  for (const commit of commits) {
    const subject = commit.subject.trim();
    const shortHash = commit.hash.slice(0, 7);

    // Skip release-bump housekeeping commits from player-facing notes.
    if (/^chore\(release\):/i.test(subject) || /^release v?\d/i.test(subject)) {
      continue;
    }

    const entry = `- ${subject} (\`${shortHash}\`)`;

    if (
      /^(build|chore)\(deps/i.test(subject) ||
      commit.author.toLowerCase().includes('dependabot')
    ) {
      buckets.deps.push(entry);
    } else if (/^feat(\([^)]+\))?!?:/i.test(subject)) {
      buckets.features.push(entry);
    } else if (/^fix(\([^)]+\))?!?:/i.test(subject)) {
      buckets.fixes.push(entry);
    } else if (/^perf(\([^)]+\))?!?:/i.test(subject)) {
      buckets.perf.push(entry);
    } else if (/^(refactor|style|ui)(\([^)]+\))?!?:/i.test(subject)) {
      buckets.improvements.push(entry);
    } else if (/^docs(\([^)]+\))?!?:/i.test(subject)) {
      buckets.docs.push(entry);
    } else {
      buckets.other.push(entry);
    }
  }

  return buckets;
}

export function buildReleaseNotes({
  tag,
  prerelease = isPrereleaseTag(tag),
  previousTag = null,
  commits = [],
  apkSizeLabel = '~960 KB',
  repo = DEFAULT_REPO,
}) {
  const apkName = `pixel-stride-${tag}-android.apk`;
  const aabName = `pixel-stride-${tag}-android.aab`;
  const zipName = `pixel-stride-${tag}-web.zip`;

  const lines = [];

  if (prerelease) {
    lines.push(
      `> **Pre-release build** of **Pixel Stride ${tag}** for early testing. The stable \`/releases/latest\` download remains unchanged.`,
    );
  } else {
    lines.push(`Stable release of **Pixel Stride ${tag}** for **Android** and **Web**.`);
  }

  lines.push(
    '',
    '### Downloads',
    `- **Android APK (${apkSizeLabel}):** \`${apkName}\` (install directly on Android 15–18)`,
    `- **Google Play Bundle (AAB):** \`${aabName}\``,
    `- **Web Bundle (ZIP):** \`${zipName}\``,
    `- **Play Online:** ${PLAY_ONLINE_URL}`,
  );

  const buckets = categorizeCommits(commits);
  const sections = [
    ['New Features', buckets.features],
    ['Bug Fixes', buckets.fixes],
    ['Performance', buckets.perf],
    ['Improvements', buckets.improvements],
    ['Documentation', buckets.docs],
    ['Other Changes', buckets.other],
  ].filter(([, items]) => items.length > 0);

  lines.push('', "### What's Changed");
  if (sections.length === 0 && buckets.deps.length === 0) {
    lines.push('- Maintenance and release packaging updates.');
  } else {
    for (const [title, items] of sections) {
      lines.push('', `#### ${title}`, ...items);
    }
    if (buckets.deps.length > 0) {
      lines.push(
        '',
        `<details><summary>Dependency Updates (${buckets.deps.length})</summary>`,
        '',
        ...buckets.deps,
        '',
        '</details>',
      );
    }
  }

  if (previousTag) {
    lines.push('', `**Full Changelog:** https://github.com/${repo}/compare/${previousTag}...${tag}`);
  }

  lines.push('');
  return lines.join('\n');
}

function runGit(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function findPreviousTag(cwd, currentTag, prerelease) {
  let rawTags = '';
  try {
    rawTags = runGit(cwd, ['tag', '--sort=-creatordate', '--list', 'v*']);
  } catch {
    return null;
  }
  const tags = rawTags
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t) => t !== currentTag);

  if (tags.length === 0) return null;
  if (!prerelease) {
    const prevStable = tags.find((t) => !isPrereleaseTag(t));
    if (prevStable) return prevStable;
  }
  return tags[0];
}

export function readCommitsSince(cwd, previousTag, currentTag) {
  let targetRef = 'HEAD';
  try {
    runGit(cwd, ['rev-parse', '--verify', `refs/tags/${currentTag}`]);
    targetRef = currentTag;
  } catch {
    targetRef = 'HEAD';
  }

  const range = previousTag ? `${previousTag}..${targetRef}` : targetRef;
  let output = '';
  try {
    output = runGit(cwd, ['log', '--no-merges', '--pretty=format:%H%x1f%s%x1f%an', range]);
  } catch {
    return [];
  }
  if (!output) return [];

  return output.split('\n').map((line) => {
    const [hash = '', subject = '', author = ''] = line.split('\x1f');
    return { hash, subject, author };
  });
}

function formatApkSize(apkPath) {
  if (!apkPath || !fs.existsSync(apkPath)) {
    return '~960 KB';
  }
  const bytes = fs.statSync(apkPath).size;
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

function main() {
  const args = process.argv.slice(2);
  let tag = null;
  let forcePrerelease = false;
  let apkPath = null;
  let outPath = null;
  let explicitPrevTag = null;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--prerelease') {
      forcePrerelease = true;
    } else if (arg === '--apk') {
      apkPath = args[++i];
    } else if (arg === '--out') {
      outPath = args[++i];
    } else if (arg === '--prev-tag') {
      explicitPrevTag = args[++i];
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/generate-release-notes.mjs <tag> [--prerelease] [--apk <file>] [--out <file>] [--prev-tag <tag>]',
      );
      process.exit(0);
    } else if (!arg.startsWith('--') && !tag) {
      tag = arg;
    }
  }

  if (!tag) {
    console.error('Error: missing <tag> argument (e.g. v4.2.8).');
    process.exit(1);
  }

  const rootDir = path.resolve(import.meta.dirname, '..');
  const prerelease = forcePrerelease || isPrereleaseTag(tag);
  const previousTag = explicitPrevTag ?? findPreviousTag(rootDir, tag, prerelease);
  const commits = readCommitsSince(rootDir, previousTag, tag);
  const repo = process.env.GITHUB_REPOSITORY || DEFAULT_REPO;
  const apkSizeLabel = formatApkSize(apkPath);

  const notes = buildReleaseNotes({
    tag,
    prerelease,
    previousTag,
    commits,
    apkSizeLabel,
    repo,
  });

  if (outPath) {
    fs.writeFileSync(outPath, notes, 'utf8');
  } else {
    process.stdout.write(notes);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
