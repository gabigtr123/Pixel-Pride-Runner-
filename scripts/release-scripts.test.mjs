import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  bumpRepoVersion,
  computeNextVersion,
  computeVersionCode,
  isPrerelease,
} from './bump-version.mjs';
import {
  buildReleaseNotes,
  categorizeCommits,
  isPrereleaseTag,
} from './generate-release-notes.mjs';

test('bump-version computes next semver for keywords and explicit versions', () => {
  assert.equal(computeNextVersion('4.2.7', 'patch'), '4.2.8');
  assert.equal(computeNextVersion('4.2.7', 'minor'), '4.3.0');
  assert.equal(computeNextVersion('4.2.7', 'major'), '5.0.0');
  assert.equal(computeNextVersion('4.2.7', 'beta'), '4.2.8-beta.1');
  assert.equal(computeNextVersion('4.2.8-beta.1', 'beta'), '4.2.8-beta.2');
  assert.equal(computeNextVersion('4.2.8-beta.2', 'rc'), '4.2.8-rc.1');
  assert.equal(computeNextVersion('4.2.8-rc.1', 'patch'), '4.2.8');
  assert.equal(computeNextVersion('4.2.7', 'v4.3.0-alpha.1'), '4.3.0-alpha.1');
  assert.equal(isPrerelease('4.2.8-beta.1'), true);
  assert.equal(isPrerelease('4.2.8'), false);
});

test('bump-version keeps Android versionCode strictly monotonic across betas and stable releases', () => {
  assert.equal(computeVersionCode('4.2.7', '4.2.8', 40207), 40208);
  assert.equal(computeVersionCode('4.2.7', '4.3.0-beta.1', 40207), 40300);
  assert.equal(computeVersionCode('4.3.0-beta.1', '4.3.0-beta.2', 40300), 40301);
  assert.equal(computeVersionCode('4.3.0-beta.2', '4.3.0', 40301), 40302);
  assert.equal(computeVersionCode('4.2.7', '4.2.7', 40207), 40207);
});

test('bumpRepoVersion syncs all target files on stable bump and leaves README stable on prerelease', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-stride-bump-'));
  try {
    const write = (rel, content) => {
      const full = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content, 'utf8');
    };

    write('package.json', '{\n  "name": "pixel-stride",\n  "version": "4.2.7"\n}\n');
    write(
      'android-native/app/build.gradle.kts',
      'defaultConfig {\n  versionCode = 40207\n  versionName = "4.2.7"\n}\n',
    );
    write('public/sw.js', "const CACHE_NAME = 'pixel-stride-pwa-v4.2.7';\n");
    write('src/game/runCard.ts', 'ctx.fillText(`PIXEL STRIDE v4.2.7 · ${dateStr}`, 52, H - 50);\n');
    write(
      'README.md',
      '| **Android** | [Download Latest APK (`v4.2.7`)](https://example.com) |\n',
    );

    // Pre-release should NOT touch README.md and does not require Fastlane changelogs
    const betaRes = bumpRepoVersion(tmp, 'beta');
    assert.equal(betaRes.nextVersion, '4.2.8-beta.1');
    assert.equal(betaRes.nextVersionCode, 40208);
    assert.equal(betaRes.prerelease, true);
    assert.ok(!betaRes.updatedFiles.includes('README.md'));
    assert.deepEqual(betaRes.missingChangelogs, []);
    assert.ok(fs.readFileSync(path.join(tmp, 'README.md'), 'utf8').includes('v4.2.7'));
    assert.ok(fs.readFileSync(path.join(tmp, 'public/sw.js'), 'utf8').includes('v4.2.8-beta.1'));

    // Stable release updates README.md, increments versionCode monotonically, and reports missing Fastlane changelogs
    const stableRes = bumpRepoVersion(tmp, 'patch');
    assert.equal(stableRes.nextVersion, '4.2.8');
    assert.equal(stableRes.nextVersionCode, 40209);
    assert.equal(stableRes.prerelease, false);
    assert.ok(stableRes.updatedFiles.includes('README.md'));
    assert.deepEqual(stableRes.missingChangelogs, [
      'fastlane/metadata/android/en-US/changelogs/40209.txt',
      'fastlane/metadata/android/ro/changelogs/40209.txt',
    ]);
    assert.ok(fs.readFileSync(path.join(tmp, 'README.md'), 'utf8').includes('v4.2.8'));
    assert.ok(fs.readFileSync(path.join(tmp, 'src/game/runCard.ts'), 'utf8').includes('v4.2.8'));

    // Adding both bilingual Fastlane changelogs clears missingChangelogs on subsequent check
    write('fastlane/metadata/android/en-US/changelogs/40210.txt', '- Bug fixes\n');
    write('fastlane/metadata/android/ro/changelogs/40210.txt', '- Corecturi\n');
    const nextStableRes = bumpRepoVersion(tmp, 'patch', { dryRun: true });
    assert.equal(nextStableRes.nextVersionCode, 40210);
    assert.deepEqual(nextStableRes.missingChangelogs, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('generate-release-notes categorizes commits, filters release bumps, and marks prereleases', () => {
  assert.equal(isPrereleaseTag('v4.3.0-beta.1'), true);
  assert.equal(isPrereleaseTag('v4.3.0-rc.2'), true);
  assert.equal(isPrereleaseTag('v4.3.0'), false);

  const commits = [
    { hash: 'aaaaaaa1', subject: 'feat(android): add volcano biome', author: 'dev' },
    { hash: 'bbbbbbb2', subject: 'fix(web): clamp jump impulse', author: 'dev' },
    { hash: 'ccccccc3', subject: 'build(deps): bump vite', author: 'dependabot[bot]' },
    { hash: 'ddddddd4', subject: 'chore(release): v4.3.0-beta.1', author: 'dev' },
    { hash: 'eeeeeee5', subject: 'docs(github): add Dependabot config', author: 'dev' },
  ];

  const buckets = categorizeCommits(commits);
  assert.equal(buckets.features.length, 1);
  assert.equal(buckets.fixes.length, 1);
  assert.equal(buckets.docs.length, 1);
  assert.equal(buckets.deps.length, 1);
  assert.equal(buckets.other.length, 0);

  const betaNotes = buildReleaseNotes({
    tag: 'v4.3.0-beta.1',
    previousTag: 'v4.2.7',
    commits,
    apkSizeLabel: '820 KB',
  });
  assert.ok(betaNotes.includes('Pre-release build'));
  assert.ok(betaNotes.includes('820 KB'));
  assert.ok(betaNotes.includes('#### New Features'));
  assert.ok(betaNotes.includes('#### Bug Fixes'));
  assert.ok(betaNotes.includes('Dependency Updates (1)'));
  assert.ok(!betaNotes.includes('chore(release)'));
  assert.ok(betaNotes.includes('/compare/v4.2.7...v4.3.0-beta.1'));
});
