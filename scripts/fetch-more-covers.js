const { downloadCovers } = require('./download-covers');

const books = [
  { id: 'sense_and_sensibility', cover_i: '9278292', title: 'Sense and Sensibility' },
  { id: 'beyond_good_and_evil', cover_i: '8245356', title: 'Beyond Good and Evil' },
  { id: 'the_prince', cover_i: '12726168', title: 'The Prince' },
  { id: 'don_quixote', cover_i: '14428305', title: 'Don Quixote' },
  { id: 'voyage_of_the_beagle', cover_i: '12973721', title: 'The Voyage of the Beagle' },
  { id: 'dracula', cover_i: '12216503', title: 'Dracula' },
  { id: 'crime_and_punishment', cover_i: '9411873', title: 'Crime and Punishment' },
  { id: 'the_odyssey', cover_i: '9045853', title: 'The Odyssey' }
];

downloadCovers(books).catch(error => { console.error(error); process.exitCode = 1; });
