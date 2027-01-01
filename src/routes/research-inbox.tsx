import { createFileRoute } from '@tanstack/react-router';
import { ResearchInbox } from '@/components/intelligence/workspace';
import { FilterStateProvider } from '@/components/intelligence/common';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/research-inbox')({ component: InboxRoute, head: () => metadata('Research Inbox') });

function InboxRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <FilterStateProvider value={{ search, setFilters: patch => { void navigate({ search: previous => ({ ...previous, ...patch }) }); } }}><ResearchInbox /></FilterStateProvider>;
}