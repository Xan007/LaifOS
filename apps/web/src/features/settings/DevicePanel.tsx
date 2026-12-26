import { lazy, Suspense } from 'react';
const Widgets = lazy(() => import('./HomeWidgetSection').then(m => ({default:m.HomeWidgetSection})));
const Notifications = lazy(() => import('./Notifications').then(m => ({default:m.Notifications})));
export function DevicePanel({tab}:{tab:'widgets'|'reminders'}) {
  return <Suspense fallback={<p>Abriendo ajustes…</p>}>{tab === 'widgets' ? <Widgets/> : <Notifications/>}</Suspense>;
}
