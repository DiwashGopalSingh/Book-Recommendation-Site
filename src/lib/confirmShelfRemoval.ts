export function confirmShelfRemoval(title: string) {
  return window.confirm(
    `Remove “${title}” from your shelf? This also deletes your rating and private shelf note for this book.`
  );
}
