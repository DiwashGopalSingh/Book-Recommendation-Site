const { mkdir, writeFile, rename, rm } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

async function downloadCovers(books, directory = path.join(__dirname, '..', 'public', 'books'), fetchCover = fetch) {
  const failures = [];
  await mkdir(directory, { recursive: true });
  for (const { id, title, cover_i } of books) {
    const destination = path.join(directory, id + '.jpg');
    const temporary = destination + '.' + randomUUID() + '.tmp';
    try {
      const response = await fetchCover('https://covers.openlibrary.org/b/id/' + cover_i + '-M.jpg', {
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const image = Buffer.from(await response.arrayBuffer());
      if (!image.length) throw new Error('Empty response');
      await writeFile(temporary, image);
      await rename(temporary, destination);
      console.log('Saved ' + id + '.jpg');
    } catch (error) {
      console.error('Failed to download ' + title, error.message);
      failures.push(error);
    } finally {
      await rm(temporary, { force: true });
    }
  }
  if (failures.length) throw new AggregateError(failures, 'Some covers could not be downloaded');
}

module.exports = { downloadCovers };
