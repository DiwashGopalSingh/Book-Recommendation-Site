export function validPageCount(count: number | null | undefined): number | null {
  return count != null && Number.isInteger(count) && count > 0 ? count : null;
}

export function formatPageCount(count: number | null | undefined): string | null {
  const pages = validPageCount(count);
  return pages === null ? null : `${pages} ${pages === 1 ? "page" : "pages"}`;
}
