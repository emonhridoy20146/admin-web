import { api, unwrap } from './client';
import { collectPages } from './list';
import type { components, operations } from './schema';

export type UserListQuery = Omit<NonNullable<operations['listUsers']['parameters']['query']>, 'limit' | 'cursor'>;

/** Every user that matches (all pages, 100 at a time): for staff lists, pickers and name lookups that must be complete. */
export function fetchAllUsers(query: UserListQuery): Promise<components['schemas']['User'][]> {
  return collectPages((cursor) => unwrap(api.GET('/users', { params: { query: { ...query, limit: 100, cursor } } })));
}
