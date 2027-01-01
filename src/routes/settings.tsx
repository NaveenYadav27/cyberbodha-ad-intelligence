import { createFileRoute } from '@tanstack/react-router';
import { Settings } from '@/components/intelligence/workspace';
import { metadata } from '@/lib/research-store';

export const Route = createFileRoute('/settings')({ component: Settings, head: () => metadata('Settings') });