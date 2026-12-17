import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

interface RlsPolicyEntry {
  tablename: string;
  policyname: string;
  roles: string;
  cmd: string;
  qual: string | null;
  with_check: string | null;
}

const POLICIES: RlsPolicyEntry[] = JSON.parse(
  readFileSync(
    resolve(process.cwd(), 'src/supabase-context/supabase-rls.json'),
    'utf-8',
  ),
);

const AUTH_ONLY_HELPER_FUNCTIONS = [
  'is_chat_participant',
  'is_room_blocked',
  'is_user_admin',
  'is_area_equipper',
  'is_crag_equipper',
  'is_indoor_center_admin',
  'is_indoor_center_routesetter',
  'is_profile_public',
  'are_projects_visible',
  'has_ascent_blocking',
  'has_message_blocking',
  'get_indoor_center_permission',
];

describe('Supabase RLS Fixes & Anon Safety', () => {
  it('allows authenticated users to insert unlinked (user_id IS NULL) or self-linked equippers', () => {
    const insertPolicies = POLICIES.filter(
      (p) => p.tablename === 'equippers' && p.cmd === 'INSERT',
    );

    expect(insertPolicies).toHaveLength(1);
    const insertPolicy = insertPolicies[0];
    expect(insertPolicy.roles).toBe('{authenticated}');
    expect(insertPolicy.with_check).toContain('user_id IS NULL');
    expect(insertPolicy.with_check).toMatch(
      /user_id\s*=\s*\(\s*SELECT\s+auth\.uid\(\)/,
    );
    expect(insertPolicy.with_check).toContain('is_user_admin');
  });

  it('prevents non-admins from updating or deleting unlinked equippers', () => {
    const updatePolicies = POLICIES.filter(
      (p) => p.tablename === 'equippers' && p.cmd === 'UPDATE',
    );
    const deletePolicies = POLICIES.filter(
      (p) => p.tablename === 'equippers' && p.cmd === 'DELETE',
    );

    expect(updatePolicies).toHaveLength(1);
    expect(updatePolicies[0].roles).toBe('{authenticated}');
    expect(updatePolicies[0].qual).toContain('user_id IS NOT NULL');

    expect(deletePolicies).toHaveLength(1);
    expect(deletePolicies[0].roles).toBe('{authenticated}');
    expect(deletePolicies[0].qual).toContain('user_id IS NOT NULL');
  });

  it('never exposes TO public policies that call anon-restricted helper functions (prevents 42501 permission denied)', () => {
    const publicPolicies = POLICIES.filter((p) => p.roles.includes('public'));

    const violations = publicPolicies.filter((p) => {
      const expr = `${p.qual ?? ''}\n${p.with_check ?? ''}`;
      return AUTH_ONLY_HELPER_FUNCTIONS.some((fn) =>
        new RegExp(`\\b${fn}\\s*\\(`, 'i').test(expr),
      );
    });

    expect(violations).toEqual([]);
  });

  it('scopes chat_participants, chat_rooms, and chat_messages policies strictly to authenticated role', () => {
    const chatPolicies = POLICIES.filter((p) =>
      ['chat_participants', 'chat_rooms', 'chat_messages'].includes(
        p.tablename,
      ),
    );

    expect(chatPolicies.length).toBeGreaterThan(0);
    for (const policy of chatPolicies) {
      expect(policy.roles).toBe('{authenticated}');
    }
  });

  it('allows authenticated users to read route_projects governed by are_projects_visible', () => {
    const selectPolicies = POLICIES.filter(
      (p) => p.tablename === 'route_projects' && p.cmd === 'SELECT',
    );

    expect(selectPolicies).toHaveLength(1);
    expect(selectPolicies[0].roles).toBe('{authenticated}');
    expect(selectPolicies[0].qual).toContain('are_projects_visible(user_id)');
  });
});
