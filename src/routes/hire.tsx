import { createFileRoute } from '@tanstack/react-router';
import { HireView } from '@/features/hire';

export const Route = createFileRoute('/hire')({
  validateSearch: (search: Record<string, unknown>): { projectId?: string } => ({
    projectId: typeof search.projectId === 'string' ? search.projectId : undefined,
  }),
  component: HireRouteComponent,
});

function HireRouteComponent() {
  const { projectId } = Route.useSearch();
  return <HireView projectId={projectId} />;
}
