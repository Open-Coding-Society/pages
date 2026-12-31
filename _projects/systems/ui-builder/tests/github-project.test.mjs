import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHubProject } from '../js/github-project.js';

const README = `# Flood Watch
[![Build](https://img.shields.io/build.svg)](https://ci.example.com)
<!-- a note to ourselves -->
<p align="center"><img src="docs/map.png" alt="The map" width="400"></p>

Reads the [creek](https://example.org/creek) level. See [setup](docs/setup.md).

![Sensor](./docs/sensor.jpg "In the bucket")
![Clip](https://github.com/binary-beasts/flood-watch/blob/main/docs/clip.gif)
![Up](../secret.png) ![Inline](data:image/png;base64,AAAA)
`;

function github({ repo = {}, readme = README, status = 200, readmeStatus = 200 } = {}) {
  const asked = [];
  const fetchImpl = async (url, options) => {
    asked.push({ url, options });
    const isReadme = url.endsWith('/readme');
    const code = isReadme ? readmeStatus : status;
    return {
      ok: code < 300,
      status: code,
      json: async () => (isReadme ? { encoding: 'base64', content: Buffer.from(readme).toString('base64') }
        : { name: 'flood-watch', description: 'Text alerts', homepage: 'https://floodwatch.example.org', language: 'Python', topics: ['flask', 'raspberry-pi'], default_branch: 'main', has_issues: true, ...repo }),
    };
  };
  return { fetchImpl, asked };
}

test('knows a repository address however it is pasted', () => {
  const at = { owner: 'binary-beasts', name: 'flood-watch' };
  for (const address of ['https://github.com/binary-beasts/flood-watch', 'github.com/binary-beasts/flood-watch.git', ' https://www.github.com/binary-beasts/flood-watch/tree/main/src ', 'https://github.com/binary-beasts/flood-watch#readme']) {
    assert.deepEqual(GitHubProject.parse(address), at, address);
  }
  for (const address of ['https://github.com/binary-beasts', 'https://gitlab.com/a/b', 'flood-watch', '', null, 'https://evil.com/?github.com/a/b']) {
    assert.equal(GitHubProject.parse(address), null, String(address));
  }
});

test('reads what the project is, without a token or cookies', async () => {
  const { fetchImpl, asked } = github();
  const project = await GitHubProject.read('github.com/binary-beasts/flood-watch', { fetchImpl });
  assert.equal(project.url, 'https://github.com/binary-beasts/flood-watch');
  assert.equal(project.boardUrl, 'https://github.com/binary-beasts/flood-watch/issues');
  assert.equal(project.about, 'Text alerts');
  assert.equal(project.site, 'https://floodwatch.example.org');
  assert.deepEqual(project.languages, ['Python', 'flask', 'raspberry-pi']);
  assert.deepEqual(asked.map(({ url }) => url), ['https://api.github.com/repos/binary-beasts/flood-watch', 'https://api.github.com/repos/binary-beasts/flood-watch/readme']);
  for (const { options } of asked) {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.headers.Authorization, undefined);
  }
});

test('keeps the words of a README: no badges, comments or tags, and links only to the web', async () => {
  const project = await GitHubProject.read('github.com/binary-beasts/flood-watch', github());
  assert.match(project.readme, /^# Flood Watch/);
  assert.match(project.readme, /Reads the creek \(https:\/\/example\.org\/creek\) level\. See setup\./);
  assert.doesNotMatch(project.readme, /shields|ourselves|<p|<img|!\[/);
});

test('turns the README\'s pictures into addresses a page can show', async () => {
  const project = await GitHubProject.read('github.com/binary-beasts/flood-watch', github());
  const raw = 'https://raw.githubusercontent.com/binary-beasts/flood-watch/main/docs';
  assert.deepEqual(project.pictures, [{ url: `${raw}/sensor.jpg`, alt: 'Sensor' }, { url: `${raw}/clip.gif`, alt: 'Clip' }, { url: `${raw}/map.png`, alt: 'The map' }]);
});

test('a repository without a README, a site or issues is still a project', async () => {
  const project = await GitHubProject.read('github.com/binary-beasts/flood-watch', github({ readmeStatus: 404, repo: { homepage: 'http://insecure.example', has_issues: false, description: null } }));
  assert.equal(project.readme, '');
  assert.equal(project.site, '');
  assert.equal(project.boardUrl, '');
  assert.equal(project.about, '');
});

test('says why it could not be read', async () => {
  const reason = async (address, options) => { try { await GitHubProject.read(address, options); return ''; } catch (error) { return error.reason; } };
  assert.equal(await reason('not a repo', github()), 'address');
  assert.equal(await reason('github.com/a/private', github({ status: 404, readmeStatus: 404 })), 'not_found');
  assert.equal(await reason('github.com/a/b', github({ status: 403 })), 'busy');
  assert.equal(await reason('github.com/a/b', { fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }), 'network');
});

test('a README keeps no comment or tag, even one hidden in another or never closed', () => {
  assert.equal(GitHubProject.readable('Reads <!-- a > b <i> --> levels.'), 'Reads  levels.');
  assert.equal(GitHubProject.readable('Reads levels. <!-- not finished <b>yet'), 'Reads levels.');
  for (const nested of ['<!<!-- a -->-- secret -->', '<scr<script>ipt>x()</script>']) assert.doesNotMatch(GitHubProject.readable(nested), /<|<!--/);
});

test('somebody\'s own projects: the newest few by name and address, and a name that can\'t be one is refused before asking', async () => {
  const asked = [];
  const fetchImpl = async (url) => { asked.push(url); return { ok: true, status: 200, json: async () => [{ name: 'quiz-arena', html_url: 'https://github.com/ada/quiz-arena' }, { name: 'bad', html_url: 'javascript:alert(1)' }, null] }; };
  assert.deepEqual(await GitHubProject.list('ada', { most: 3, fetchImpl }), [{ name: 'quiz-arena', url: 'https://github.com/ada/quiz-arena' }]);
  assert.deepEqual(asked, ['https://api.github.com/users/ada/repos?sort=pushed&per_page=3']);
  for (const owner of ['ada/../../orgs', 'a b', '', null]) await assert.rejects(GitHubProject.list(owner, { fetchImpl }), { reason: 'address' }, String(owner));
  assert.equal(asked.length, 1);
});
