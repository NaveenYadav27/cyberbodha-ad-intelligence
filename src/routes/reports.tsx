import { createFileRoute } from '@tanstack/react-router';
import { Reports } from '@/components/intelligence/workspace';
import { FilterStateProvider } from '@/components/intelligence/common';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/reports')({ component: ReportsRoute, head: () => metadata('Reports') });

function ReportsRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <FilterStateProvider value={{ search, setFilters: patch => { void navigate({ search: previous => ({ ...previous, ...patch }) }); } }}><Reports /></FilterStateProvider>;
}