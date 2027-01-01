import { createFileRoute } from '@tanstack/react-router';
import { LeadIntelligence } from '@/components/intelligence/leads';
import { FilterStateProvider } from '@/components/intelligence/common';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/lead-intelligence')({ component: LeadsRoute, head: () => metadata('Lead Intelligence') });

function LeadsRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <FilterStateProvider value={{ search, setFilters: patch => { void navigate({ search: previous => ({ ...previous, ...patch }) }); } }}><LeadIntelligence /></FilterStateProvider>;
}