/**
 * Mock data for the Ashar Alo inbox page (`/mf/inbox`): open, snoozed and resolved items over three branches, every severity,
 * the known types, one type the app has no sentence for, and one with a raw key as title. Fictional only.
 * These handlers answer only while the inbox page is the open page (the dashboard and other pages also call `/mf/inbox` and
 * keep their own mocks); anywhere else they step aside. `localStorage['fos-mock-mf-inbox']` = `fail` makes the list answer 500,
 * `empty` makes it answer with nothing.
 */
import { http, HttpResponse } from 'msw';
import type { HttpResponseResolver } from 'msw';

const BASE = '/api/v1/mf';

interface Item { id: string; type: string; severity: string; status: string; title?: string; link?: string; branchId?: string; createdAt: string }
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const item = (id: string, type: string, severity: string, status: string, branchId: string, min: number, title?: string, link?: string): Item => ({ id, type, severity, status, branchId, createdAt: ago(min), title, link });

const ITEMS: Item[] = [
  item('mi-1', 'mf.collection.conflict', 'critical', 'open', 'b1', 25, 'রহিমা বেগম (GLC-0007): ঋণ বন্ধ থাকায় আদায় আটকে আছে', '/mf/collections/conflicts'),
  item('mi-2', 'mf.collection.conflict', 'critical', 'open', 'b3', 190, 'ফাতেমা খাতুন (BFL-0012): ঋণ খুঁজে পাওয়া যায়নি', '/mf/collections/conflicts'),
  item('mi-3', 'mf.tracking.gps_off', 'warning', 'open', 'b2', 12, 'কর্মী সুমন দাস (FS-02)', '/mf/tracking'),
  item('mi-4', 'mf.promise.broken', 'warning', 'open', 'b3', 600, 'কুলসুম আক্তার (BFL-0031): ৫০০ টাকার ওয়াদা', '/mf/promises'),
  item('mi-5', 'mf.promise.broken', 'warning', 'open', 'b1', 1500, 'নাসিমা বেগম (GLC-0044): ১,২০০ টাকার ওয়াদা', '/mf/promises'),
  item('mi-6', 'mf.pin.pending', 'info', 'open', 'b1', 45, 'সালমা খাতুন (GLC-0019)', '/mf/pins'),
  item('mi-7', 'mf.leave.pending', 'info', 'open', 'b2', 300, 'কর্মী মিতা রানী (FS-05): ২ দিন', '/mf/leave'),
  item('mi-8', 'mf.device.pending', 'info', 'open', 'b3', 2900, undefined, '/mf/admin/devices'),
  // a type the app has no sentence for, with a readable title; and one whose title is a raw key
  item('mi-9', 'mf.loan.maturity_near', 'warning', 'open', 'b1', 80, 'তিনটি ঋণের মেয়াদ এই সপ্তাহে শেষ হচ্ছে', '/mf/loans'),
  item('mi-10', 'mf.brand.new_thing', 'info', 'open', 'b2', 70, 'mf.brand.new_thing', '/mf/reports'),
  // a link outside Microfinance must never become a button
  item('mi-11', 'mf.misc.other_link', 'info', 'open', 'b1', 65, 'অন্য লিংকের বিষয়', '/customers/1/'),
  item('mi-12', 'mf.promise.broken', 'warning', 'snoozed', 'b1', 3000, 'রাবেয়া বেগম (GLC-0003): ৩০০ টাকার ওয়াদা', '/mf/promises'),
  item('mi-13', 'mf.tracking.gps_off', 'warning', 'snoozed', 'b3', 2800, 'কর্মী জাহিদ হাসান (FS-06)', '/mf/tracking'),
  item('mi-14', 'mf.collection.conflict', 'critical', 'resolved', 'b2', 5000, 'শিউলি আক্তার (DMK-0021)', '/mf/collections/conflicts'),
];

/** True while the inbox page is the open page (the handlers run in the page, so `location` is its address). */
const onInbox = () => { try { return /^\/mf\/inbox\/?$/.test(globalThis.location?.pathname ?? ''); } catch { return false; } };
const mode = () => { try { return globalThis.localStorage?.getItem('fos-mock-mf-inbox') ?? ''; } catch { return ''; } };
const onlyOnInbox = (fn: HttpResponseResolver): HttpResponseResolver => (info) => (onInbox() ? fn(info) : undefined);

export const mfInboxHandlers = [
  http.get(`${BASE}/inbox`, onlyOnInbox(({ request }) => {
    const q = new URL(request.url).searchParams;
    if (mode() === 'fail') return HttpResponse.json({ code: 'INTERNAL', status: 500, title: 'Server error' }, { status: 500 });
    const status = q.get('status') ?? 'open';
    const branch = q.get('branchId');
    const rows = mode() === 'empty' ? [] : ITEMS.filter((i) => i.status === status && (!branch || i.branchId === branch));
    return HttpResponse.json({ items: rows, nextCursor: null });
  })),
  http.post(`${BASE}/inbox/:id/resolve`, onlyOnInbox(({ params }) => {
    const i = ITEMS.find((x) => x.id === params.id);
    if (!i) return HttpResponse.json({ code: 'NOT_FOUND', status: 404, title: 'Not found' }, { status: 404 });
    i.status = 'resolved';
    return HttpResponse.json({ ok: true });
  })),
  http.post(`${BASE}/inbox/:id/snooze`, onlyOnInbox(({ params }) => {
    const i = ITEMS.find((x) => x.id === params.id);
    if (!i) return HttpResponse.json({ code: 'NOT_FOUND', status: 404, title: 'Not found' }, { status: 404 });
    i.status = 'snoozed';
    return HttpResponse.json({ ok: true });
  })),
];
