import { createFileRoute } from '@tanstack/react-router';
import { BuilderLandingView } from '@/features/builder/views/BuilderLandingView';

export const Route = createFileRoute('/builder')({
  component: BuilderLandingView,
});
