import { createFileRoute } from '@tanstack/react-router';
import { Comparison } from '@/components/intelligence/workspace';
import { FilterStateProvider } from '@/components/intelligence/common';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/comparison')({ component: ComparisonRoute, head: () => metadata('Comparison') });

function ComparisonRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <FilterStateProvider value={{ search, setFilters: patch => { void navigate({ search: previous => ({ ...previous, ...patch }) }); } }}><Comparison /></FilterStateProvider>;
}