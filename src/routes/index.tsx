import { createFileRoute } from '@tanstack/react-router';
import { Overview } from '@/components/intelligence/overview';
import { FilterStateProvider } from '@/components/intelligence/common';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/')({ component: OverviewRoute, head: () => metadata('Executive Overview') });

function OverviewRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <FilterStateProvider value={{ search, setFilters: patch => { void navigate({ search: previous => ({ ...previous, ...patch }) }); } }}><Overview /></FilterStateProvider>;
}
