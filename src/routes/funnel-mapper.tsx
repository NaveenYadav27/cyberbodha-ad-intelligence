import { createFileRoute } from '@tanstack/react-router';
import { FunnelMapper } from '@/components/intelligence/funnel';
import { FilterStateProvider } from '@/components/intelligence/common';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/funnel-mapper')({ component: FunnelRoute, head: () => metadata('Funnel Mapper') });

function FunnelRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <FilterStateProvider value={{ search, setFilters: patch => { void navigate({ search: previous => ({ ...previous, ...patch }) }); } }}><FunnelMapper /></FilterStateProvider>;
}