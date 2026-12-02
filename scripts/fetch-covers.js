const { downloadCovers } = require('./download-covers');

const books = [
  {
    id: 'philosophy',
    title: 'Meditations',
    author: 'Marcus Aurelius',
    genre: 'Philosophy',
    cover_i: '12836246'
  },
  {
    id: 'romcom',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    genre: 'Romcom',
    cover_i: '12645114'
  },
  {
    id: 'comedy',
    title: 'The Importance of Being Earnest',
    author: 'Oscar Wilde',
    genre: 'Comedy',
    cover_i: '8226191'
  },
  {
    id: 'documentary',
    title: 'Narrative of Frederick Douglass',
    author: 'Frederick Douglass',
    genre: 'Documentary',
    cover_i: '8231996'
  },
  {
    id: 'fiction',
    title: 'Frankenstein',
    author: 'Mary Shelley',
    genre: 'Fiction',
    cover_i: '8372652'
  }
];

downloadCovers(books).catch(error => { console.error(error); process.exitCode = 1; });
