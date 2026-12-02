import { Star } from 'lucide-react';

export function CommunityRating({ average, count }: { average: number | null; count: number }) {
  if (average === null || count === 0) return <span>No ratings yet</span>;
  return (
    <>
      <Star aria-hidden="true" className="h-3 w-3 fill-amber-500 text-amber-500" />
      <span className="font-bold text-stone-900">{average.toFixed(1)}/5</span>
      <span>({count} {count === 1 ? 'rating' : 'ratings'})</span>
    </>
  );
}
