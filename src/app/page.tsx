import { Suspense } from 'react';
import { ChatView } from '@/components/chat-view';
import { LoadingState } from '@/components/ui';

export default function HomePage() { return <Suspense fallback={<LoadingState />}><ChatView /></Suspense>; }
