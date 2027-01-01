import { OpportunityAgent } from '@/components/intelligence/opportunity-agent';
import { Discovery } from '@/components/intelligence/discovery';
import { createFileRoute } from '@tanstack/react-router';
import { AdLibrary } from '@/components/intelligence/ads';
import { FilterStateProvider } from '@/components/intelligence/common';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/ads')({ component: AdsRoute, head: () => metadata('Ad Library') });

function AdsRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  if (search.view === "agent") return <OpportunityAgent />;
  if (search.view === "discovery") return <Discovery />;
  return <FilterStateProvider value={{ search, setFilters: patch => { void navigate({ search: previous => ({ ...previous, ...patch }) }); } }}><AdLibrary /></FilterStateProvider>;
}