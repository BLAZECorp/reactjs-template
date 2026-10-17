# React 19 Enterprise Template (VGC Standard)

A modern, production-grade React 19 template engineered according to **VERONQUE GROUP OF COMPANIES (VGC-ENG-002)** standards.

## 🚀 Key Features & Technology Stack

- **Framework**: React 19 + Vite 8 (ES2023, React Compiler enabled)
- **Routing**: [TanStack Router](https://tanstack.com/router) (100% type-safe file-based routing, automatic code splitting, intent-based hover prefetching)
- **Server State**: [TanStack Query](https://tanstack.com/query) v5 (Data fetching, caching, deduplication, background synchronization, React Query Devtools)
- **Client UI State**: [Redux Toolkit](https://redux-toolkit.js.org/) + `react-redux` (Strictly scoped to global client UI state, e.g. theme, sidebar, modal orchestration)
- **Runtime Validation**: [Zod](https://zod.dev/) (Type-safe URL search parameters and API response contracts)
- **Animations**: [Framer Motion](https://www.framer.com/motion/) (Hardware-accelerated layouts, micro-interactions, and route transitions)
- **Icons**: [Lucide React](https://lucide.dev/) (Enterprise icon suite)
- **Notifications**: [Sonner](https://sonner.emilkowal.ski/) & [React Hot Toast](https://react-hot-toast.com/) (Stacked, rich interactive toasts)

---

## 📁 Architectural Highlights

This repository implements a **Feature-Based Modular Monolith**:

```text
src/
├── app/                        # Root application shell & router mounting
├── components/                 # Global, business-agnostic UI primitives
│   ├── ui/                     # Pure UI components (Button, Card, Badge)
│   ├── layout/                 # Layout structure (Navbar, Footer)
│   └── providers/              # RootProvider, QueryProvider, ReduxProvider, ToastProvider
├── features/                   # The Modular Monolith (Domain logic)
│   ├── home/                   # Overview & landing domain
│   └── dashboard/              # Performance analytics domain
│       ├── api/                # Query keys, API fetchers, queryOptions, use...Query
│       ├── components/         # Feature UI components
│       ├── hooks/              # Feature UI logic & state (NOT raw queries)
│       ├── schemas/            # Zod validation schemas
│       ├── types/              # Inferred TypeScript types
│       ├── views/              # Feature page views
│       └── index.ts            # Public API barrel export
├── lib/                        # Technical infrastructure (queryClient, utils)
├── routes/                     # TanStack Router File-Based Route Tree (Thin Orchestrators)
│   ├── __root.tsx              # Root route shell with context injection
│   ├── index.tsx               # Home route (renders HomeView)
│   └── dashboard.tsx           # Dashboard route (validates search params, prefetches, renders DashboardView)
├── routeTree.gen.ts            # Auto-generated route tree
└── store/                      # Redux Toolkit global client state
```

### Why Queries Live in `api/` (Not `hooks/`)
In enterprise standards, TanStack Query is **server-state synchronization**, not UI hook state.
- `api/` provides `queryOptions()`, query key factories, and API fetchers. This enables TanStack Router route loaders to prefetch data into the query cache **before the component mounts**.
- `hooks/` is reserved strictly for component-level UI state and lifecycle orchestration.

---

## 🛠️ Getting Started

```bash
# Install dependencies
bun install

# Start development server (auto-generates routeTree.gen.ts)
bun run dev

# Run type check and production build
bun run build

# Preview production build locally
bun run preview

# Run linting
bun run lint
```

---

## 📖 Governance & Standards

- Complete architectural governance standard: [STANDARDS.md](./STANDARDS.md)
- In-depth frontend engineering guide: [docs/frontend-standard.md](./docs/frontend-standard.md)
- Template project brief: [docs/project.md](./docs/project.md)
