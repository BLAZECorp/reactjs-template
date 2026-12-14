import React, { Suspense } from 'react';
import { createFileRoute } from '@tanstack/react-router';

const LazyBuilderStudioView = React.lazy(() =>
  import('@/features/builder/views/BuilderStudioView').then((m) => ({
    default: m.BuilderStudioView,
  }))
);

export const Route = createFileRoute('/builder_/studio/$projectId')({
  component: BuilderStudioRoute,
});

function BuilderStudioRoute() {
  const { projectId } = Route.useParams();
  return (
    <Suspense
      fallback={
        <div className="h-[100dvh] w-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
          <p className="text-sm font-bold text-slate-300">Initializing 3D Engine...</p>
        </div>
      }
    >
      <LazyBuilderStudioView projectId={projectId} />
    </Suspense>
  );
}
