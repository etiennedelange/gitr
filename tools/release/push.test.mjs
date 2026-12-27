// pnpm test:tools (node --test)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { branchHasCommits, pushBranch } from './push.mjs';

/** A clone with a release branch of two commits, and the bare repository it pushes to. */
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'push-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [origin, root] = [join(dir, 'origin.git'), join(dir, 'clone')];
  const id = ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false'];
  const run = (cwd, ...args) => execFileSync('git', [...id, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  run(dir, 'init', '--quiet', '--bare', '-b', 'main', origin);
  run(dir, 'clone', '--quiet', origin, root);
  const git = (...args) => run(root, ...args);
  git('switch', '--quiet', '-C', 'main');
  writeFileSync(join(root, 'version'), '1\n');
  writeFileSync(join(root, 'old'), 'gone soon\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'Start');
  git('push', '--quiet', '-u', 'origin', 'main');
  git('switch', '--quiet', '-c', 'release/2');
  writeFileSync(join(root, 'version'), 'é 2\r\n');
  git('commit', '--quiet', '-am', 'Release 2');
  git('rm', '--quiet', 'old');
  git('commit', '--quiet', '-m', 'Update crates');
  return { root, git, onOrigin: (...args) => run(origin, ...args) };
}

test('pushBranch pushes the local commits as they are outside GitHub Actions', (t) => {
  const { root, git, onOrigin } = setup(t);
  pushBranch({ root, repo: 'o/r', branch: 'release/2', viaApi: false, callApi: () => assert.fail('no API call') });
  assert.equal(onOrigin('rev-parse', 'release/2'), git('rev-parse', 'HEAD'));
});

test('pushBranch sends one commit with every change through the API on a runner', (t) => {
  const { root, git, onOrigin } = setup(t);
  const base = git('rev-parse', 'main');
  const tree = git('rev-parse', 'HEAD^{tree}');
  git('push', '--quiet', 'origin', 'HEAD:refs/heads/objects'); // so origin has the tree to commit
  let input;
  const callApi = (body) => {
    input = body.variables.input;
    assert.equal(onOrigin('rev-parse', 'release/2'), base, 'the branch starts at the base');
    const oid = onOrigin('commit-tree', tree, '-p', base, '-m', input.message.headline);
    onOrigin('update-ref', 'refs/heads/release/2', oid);
    return { data: { createCommitOnBranch: { commit: { oid } } } };
  };
  pushBranch({ root, repo: 'o/r', branch: 'release/2', viaApi: true, callApi });
  assert.deepEqual(input, {
    branch: { repositoryNameWithOwner: 'o/r', branchName: 'release/2' },
    expectedHeadOid: base,
    message: { headline: 'Release 2', body: 'Update crates' },
    fileChanges: {
      additions: [{ path: 'version', contents: Buffer.from('é 2\r\n').toString('base64') }],
      deletions: [{ path: 'old' }],
    },
  });
  assert.equal(git('rev-parse', 'HEAD'), onOrigin('rev-parse', 'release/2'));
  assert.equal(branchHasCommits(root, 'release/2'), true);
});

test('pushBranch stops when the commit GitHub made has other contents', (t) => {
  const { root, git } = setup(t);
  const callApi = () => ({ data: { createCommitOnBranch: { commit: { oid: git('rev-parse', 'main') } } } });
  assert.throws(() => pushBranch({ root, repo: 'o/r', branch: 'release/2', viaApi: true, callApi }), /differs from the local/);
  // What a run that stopped before the API call leaves behind; ship.mjs prepares it again.
  assert.equal(branchHasCommits(root, 'release/2'), false);
});
