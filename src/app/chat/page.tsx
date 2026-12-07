import { ChatView } from '@/components/chat-view';
import { Suspense } from 'react';
import { LoadingState } from '@/components/ui';
export default function ChatPage() { return <Suspense fallback={<LoadingState />}><ChatView /></Suspense>; }
