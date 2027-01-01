import { createFileRoute } from '@tanstack/react-router';
import { CompetitorDirectory } from '@/components/intelligence/directory';
import { FilterStateProvider } from '@/components/intelligence/common';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/competitors')({ component: CompetitorsRoute, head: () => metadata('Competitor Directory') });

function CompetitorsRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <FilterStateProvider value={{ search, setFilters: patch => { void navigate({ search: previous => ({ ...previous, ...patch }) }); } }}><CompetitorDirectory /></FilterStateProvider>;
}