import { Suspense } from 'react';
import { AutomationView } from '@/components/automation-view';

/** AutomationView 读取 ?track= 查询参数，需要 Suspense 边界。 */
export default function DashboardPage() { return <Suspense><AutomationView /></Suspense>; }
