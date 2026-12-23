import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const RAW = 'https://raw.githubusercontent.com/neocomdesk/neocom-desk';

export function pushShots({ name, dir, repo, remote = 'origin' }) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name))
    throw new Error(`Bad shots name "${name}": use a-z, 0-9, -`);
  const shots = resolve(dir);
  const files = readdirSync(shots).filter((file) => /\.(png|jpe?g|gif|md)$/i.test(file));
  if (!files.some((file) => !/\.md$/i.test(file))) throw new Error(`No images in ${shots}`);

  const branch = `shots/${name}`;
  const ref = `refs/heads/${branch}`;
  const scratch = mkdtempSync(join(tmpdir(), 'push-shots-'));
  const env = { ...process.env, GIT_INDEX_FILE: join(scratch, 'index') };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  const git = (...args) =>
    execFileSync('git', ['-C', repo, ...args], { env, encoding: 'utf8' }).trim();
  try {
    for (const file of files) {
      const blob = git('hash-object', '-w', '--no-filters', join(shots, file));
      git('update-index', '--add', '--cacheinfo', `100644,${blob},${file}`);
    }
    const tip = git('ls-remote', remote, ref).split(/\s/)[0];
    if (tip) git('fetch', '--quiet', remote, ref);
    const parent = tip ? ['-p', tip] : [];
    const sha = git('commit-tree', git('write-tree'), ...parent, '-m', `Screenshots: ${name}`);
    git('push', '--quiet', remote, `${sha}:${ref}`);
    return { branch, sha, urls: files.map((file) => `${RAW}/${sha}/${encodeURIComponent(file)}`) };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
