// Publishes the release branch that ship.mjs committed locally.
import { execFileSync } from 'node:child_process';

const MUTATION = 'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }';

/**
 * Pushes `branch` (checked out at `root`, based on origin/main). On your machine that is a plain push, and
 * git signs the commits as configured. A GitHub runner has no signing key, and main's "Protect main"
 * ruleset requires signed commits, which includes the ones on the PR's branch. So there the branch's
 * changes go through GitHub's createCommitOnBranch API as one commit, which GitHub signs.
 */
export function pushBranch({ root, repo, branch, viaApi = process.env.GITHUB_ACTIONS === 'true', callApi = ghGraphql }) {
  const read = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 256 * 1024 * 1024 });
  const git = (...args) => read(...args).toString('utf8').trim();
  if (!viaApi) {
    git('push', '--quiet', '-u', 'origin', branch);
    return;
  }

  const base = git('merge-base', 'origin/main', 'HEAD');
  const tree = git('rev-parse', 'HEAD^{tree}');
  const paths = (filter) =>
    read('diff', '--name-only', '--no-renames', '-z', `--diff-filter=${filter}`, base, 'HEAD').toString('utf8').split('\0').filter(Boolean);
  // The oldest commit names the API commit; any later ones are listed in its body.
  const messages = git('log', '--reverse', '--format=%B%x00', `${base}..HEAD`).split('\0').map((m) => m.trim()).filter(Boolean);
  const [headline, ...rest] = messages[0].split('\n');
  const input = {
    branch: { repositoryNameWithOwner: repo, branchName: branch },
    expectedHeadOid: base,
    message: { headline, body: [rest.join('\n').trim(), ...messages.slice(1)].filter(Boolean).join('\n\n') },
    fileChanges: {
      additions: paths('d').map((path) => ({ path, contents: read('show', `HEAD:${path}`).toString('base64') })),
      deletions: paths('D').map((path) => ({ path })),
    },
  };

  // The API only adds to a branch that exists, so create it at the base first.
  git('push', '--quiet', 'origin', `${base}:refs/heads/${branch}`);
  const { oid } = callApi({ query: MUTATION, variables: { input } }).data.createCommitOnBranch.commit;
  git('fetch', '--quiet', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`);
  if (git('rev-parse', `${oid}^{tree}`) !== tree) throw new Error(`GitHub's commit ${oid} differs from the local ${branch}; delete the branch on GitHub and run this again.`);
  git('switch', '--quiet', '-C', branch, `origin/${branch}`);
}

/** Whether origin's `branch` has commits of its own. It has none if a run stopped before the API call above. */
export function branchHasCommits(root, branch) {
  return execFileSync('git', ['rev-list', '--count', `origin/main..origin/${branch}`], { cwd: root, encoding: 'utf8' }).trim() !== '0';
}

function ghGraphql(body) {
  return JSON.parse(execFileSync('gh', ['api', 'graphql', '--input', '-'], { input: JSON.stringify(body), encoding: 'utf8' }));
}
