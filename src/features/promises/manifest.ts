import { Handshake } from 'lucide-react';
import type { FeatureManifest } from '@/shared/feature/types';
import { EV } from '@/shared/feature/events';
import { CustomerPromiseHistoryTab } from './components/customer-promise-history-tab';
import { useBrokenPromiseBadge } from './api/promises';
import bn from './i18n/bn.json';
import en from './i18n/en.json';

export const promisesManifest: FeatureManifest = {
  name: 'promises',
  flag: 'module.promises',
  // FR-W-077: the badge counts customers in the broken-promise list (broken + partly kept)
  routes: [{ path: '/promises', title: 'promises:title', permission: 'promise.view', navGroup: 'field', icon: Handshake, order: 40, useBadge: useBrokenPromiseBadge }],
  permissions: ['promise.view', 'promise.create'],
  events: { emits: [EV.promiseChanged], listens: [] },
  commands: [{ id: 'promises.open', title: 'promises:title', icon: Handshake, href: '/promises/', permission: 'promise.view' }],
  // FR-W-077 (FR-PRM-006/007): the customer's promise history — this month's summary, the full paged list, the chains
  widgets: { customerDetailTabs: [{ id: 'promises', title: 'promises:history.tab', order: 20, permission: 'promise.view', component: CustomerPromiseHistoryTab }] },
  messages: { bn, en },
};
