import { createRootRouteWithContext, Outlet, useLocation } from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import { Navbar, Footer, MobileBottomNav } from '@/components/layout';
import { ErrorBoundary } from '@/components/feedback';
import { ActiveOrderFloatingWidget } from '@/features/orders';
import { MessagesDrawer } from '@/features/messages';
import { useAppSelector } from '@/store/hooks';

export interface MyRouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  component: RootLayout,
});

function RootLayout() {
  const { pathname } = useLocation();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const isLoggedInHome = isAuthenticated && pathname === '/';
  const isReelsPage = pathname === '/reels';
  const isBuilderStudio = pathname.startsWith('/builder/studio');

  if (isBuilderStudio) {
    return (
      <div className="min-h-screen bg-slate-950 text-white">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-900">
      <div className={isAuthenticated ? 'hidden md:block' : undefined}>
        <Navbar />
      </div>
      <main className={isLoggedInHome || isReelsPage ? 'flex-1 overflow-hidden' : 'flex-1 pb-20 md:pb-0'}>
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>
      {!isLoggedInHome && !isReelsPage && <Footer />}
      <MobileBottomNav />
      <ActiveOrderFloatingWidget />
      <MessagesDrawer />
    </div>
  );
}
