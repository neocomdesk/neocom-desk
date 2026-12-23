import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pushShots } from './pushShots.mjs';

let root;
let repo;
let shots;
const { GIT_DIR: _dir, GIT_WORK_TREE: _tree, GIT_INDEX_FILE: _index, ...env } = process.env;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'push-shots-test-'));
  repo = join(root, 'repo');
  shots = join(root, 'shots');
  mkdirSync(shots);
  git(root, 'init', '--quiet', '--bare', 'remote.git');
  git(root, 'init', '--quiet', 'repo');
  git(repo, 'config', 'user.name', 'Test');
  git(repo, 'config', 'user.email', 'test@example.invalid');
  git(repo, 'remote', 'add', 'origin', join(root, 'remote.git'));
  writeFileSync(join(shots, 'list-1440.png'), 'one');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('pushShots', () => {
  it('pushes only the images to shots/<name> and leaves the checkout alone', () => {
    writeFileSync(join(shots, 'notes.txt'), 'no');
    const { branch, sha, urls } = pushShots({ name: 'pi-map', dir: shots, repo });
    expect(branch).toBe('shots/pi-map');
    expect(git(join(root, 'remote.git'), 'rev-parse', branch)).toBe(sha);
    expect(git(join(root, 'remote.git'), 'ls-tree', '--name-only', sha)).toBe('list-1440.png');
    expect(urls).toEqual([expect.stringMatching(new RegExp(`/${sha}/list-1440\\.png$`))]);
    expect(git(repo, 'status', '--porcelain')).toBe('');
  });

  it('keeps earlier links alive when the shots are pushed again', () => {
    const first = pushShots({ name: 'pi-map', dir: shots, repo });
    writeFileSync(join(shots, 'list-1440.png'), 'two');
    const second = pushShots({ name: 'pi-map', dir: shots, repo });
    expect(git(join(root, 'remote.git'), 'rev-parse', `${second.sha}^`)).toBe(first.sha);
  });

  it('escapes file names in the links', () => {
    writeFileSync(join(shots, 'after #2.png'), 'x');
    const { urls } = pushShots({ name: 'pi-map', dir: shots, repo });
    expect(urls[0]).toMatch(/\/after%20%232\.png$/);
  });

  it('refuses an empty folder and a bad name', () => {
    rmSync(join(shots, 'list-1440.png'));
    expect(() => pushShots({ name: 'pi-map', dir: shots, repo })).toThrow('No images');
    expect(() => pushShots({ name: '../x', dir: shots, repo })).toThrow('Bad shots name');
  });
});
