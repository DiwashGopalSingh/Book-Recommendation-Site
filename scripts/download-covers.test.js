const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, readFile, readdir, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { downloadCovers } = require('./download-covers');

test('a failed cover keeps its old file and allows later downloads to finish', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'padhante-covers-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const original = path.join(directory, 'first.jpg');
  await writeFile(original, 'old cover');
  const books = [
    { id: 'first', title: 'First', cover_i: '1' },
    { id: 'second', title: 'Second', cover_i: '2' },
  ];
  const fetchCover = async url => url.endsWith('/1-M.jpg')
    ? new Response(null, { status: 404 })
    : new Response('new cover');
  await assert.rejects(downloadCovers(books, directory, fetchCover), AggregateError);
  assert.equal(await readFile(original, 'utf8'), 'old cover');
  assert.equal(await readFile(path.join(directory, 'second.jpg'), 'utf8'), 'new cover');
  assert.deepEqual((await readdir(directory)).sort(), ['first.jpg', 'second.jpg']);
});
