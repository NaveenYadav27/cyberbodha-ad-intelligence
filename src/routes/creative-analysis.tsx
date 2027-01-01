import { createFileRoute } from '@tanstack/react-router';
import { CreativeAnalysis } from '@/components/intelligence/analysis';
import { FilterStateProvider } from '@/components/intelligence/common';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/creative-analysis')({ component: AnalysisRoute, head: () => metadata('Creative Analysis') });

function AnalysisRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <FilterStateProvider value={{ search, setFilters: patch => { void navigate({ search: previous => ({ ...previous, ...patch }) }); } }}><CreativeAnalysis /></FilterStateProvider>;
}