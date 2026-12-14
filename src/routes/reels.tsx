import { createFileRoute } from '@tanstack/react-router';
import { ReelsView } from '@/features/reels/views/ReelsView';

export const Route = createFileRoute('/reels')({
  component: ReelsRoutePage,
});

function ReelsRoutePage() {
  return <ReelsView />;
}
