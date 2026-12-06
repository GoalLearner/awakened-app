/**
 * board.test.ts — W907 THE COMMUNITY BOARD. Substring-routed, stateful D1
 * mock in the house style; notifyUser spied via the apns mock. Pins the
 * Apple 1.2 pillars (consent, filter, report auto-hide at the 3rd DISTINCT
 * reporter, symmetric block) and the moderation authz ladder.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../lib/apns', () => ({ notifyUser: vi.fn(async () => {}) }));
import { notifyUser } from '../lib/apns';
import {
  handleAdminBoardOwner,
  handleBoardBlockPost,
  handleBoardConsentPost,
  handleBoardModeratorGrant,
  handleBoardMutePost,
  handleBoardReplyPost,
  handleBoardReportPost,
  handleBoardTopicDelete,
  handleBoardTopicGet,
  handleBoardTopicHide,
  handleBoardTopicPost,
  handleBoardTopicsGet,
  handleBoardVotePost,
  handleBoardPinPost,
  handleBoardTopicLock,
  handleBoardTopicResolve,
  handleBoardTopicEdit,
  handleBoardPurgePost,
  handleCommunityUnseenGet,
  handleBoardReplyDelete,
  handleBoardReplyVotePost,
  handleBoardReplyEdit,
  handleBoardFollowPost,
  UNSEEN_DEFAULT_MS,
  UNSEEN_MAX_MS,
  junkReason,
  normText,
  SPAM,
  textIsClean,
  TOPIC_MIN_TIER,
  REPLY_MIN_TIER,
  AUTO_HIDE_REPORTS,
  BODY_MAX,
  UPDATE_BODY_MAX,
  ALL_RAIL_DAYS,
} from './board';
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';

const mockNotify = vi.mocked(notifyUser);

interface State {
  users: Record<string, { alias: string; apple_sub: string }>;
  ranks: Record<string, string>;   // W911 — public_profile_summary.rank_tier per user
  consents: Set<string>;
  mutes: Record<string, number>;
  mods: Record<string, 'owner' | 'mod'>;
  topics: Record<string, { author_id: string; hidden_at: number | null; deleted_at: number | null; reply_count: number; last_activity_at: number; up_count?: number; pinned_at?: number | null; created_at?: number; title?: string; body?: string; hidden_by?: string | null; locked_at?: number | null; kind?: string | null; resolved_at?: number | null; edited_at?: number | null }>;
  votes: Set<string>;     // W913 — `${topic}|${user}`
  replies: Record<string, { topic_id: string; deleted_at: number | null; author_id?: string; created_at?: number; body?: string; parent_reply_id?: string | null; edited_at?: number | null }>;
  strikes: { user_id: string; created_at: number }[];   // W914
  reports: Set<string>;   // `${kind}|${id}|${reporter}`
  blocks: Set<string>;    // `${blocker}|${blocked}`
  feedLikes: { owner: string; liker: string; at: number }[];   // W921 — likes on feats, by owner
  replyVotes: Set<string>;   // W929 — `${reply}|${user}`
  follows: Set<string>;
  views?: Set<string>;   // W994 `${topic}|${user}`      // W929 — `${topic}|${user}`
  userAge?: Record<string, number>;   // W1075 — users.created_at (ms); absent = an old account
  reportAt?: Record<string, number>;  // W1075 — report key → created_at (ms)
  calls: { sql: string; binds: unknown[] }[];
}

function fresh(): State {
  return {
    users: {
      'u-me': { alias: 'Richie', apple_sub: 'apple-1' },
      'u-ren': { alias: 'RenDIESEL', apple_sub: 'apple-2' },
      'u-x': { alias: 'Guake', apple_sub: 'apple-3' },
      'u-y': { alias: 'Minn', apple_sub: 'apple-4' },
      'u-sim': { alias: 'shadowmonarch_k', apple_sub: 'sim_test_alpha' },
    },
    // W911 — Richie A, Rendell S, Guake C (can open topics), Minn D (can reply, not open), sim E
    ranks: { 'u-me': 'A', 'u-ren': 'S', 'u-x': 'C', 'u-y': 'D', 'u-sim': 'E' },
    consents: new Set(['u-me', 'u-ren', 'u-x', 'u-y', 'u-sim']),
    mutes: {},
    mods: {},
    topics: {},
    replies: {},
    reports: new Set(),
    blocks: new Set(),
    votes: new Set(),
    strikes: [],
    feedLikes: [],
    replyVotes: new Set(),
    follows: new Set(),
    calls: [],
  };
}

function makeEnv(st: State, rlWriteOk = true): Env {
  const db = {
    prepare: (sql: string) => ({
      bind: (...binds: unknown[]) => {
        st.calls.push({ sql, binds });
        const api = {
          first: async () => {
            // W1040 — the reads the hardening added or widened
            if (/SELECT 1 FROM board_blocks WHERE \(blocker_id = \? AND blocked_id = \?\) OR/.test(sql)) {
              return (st.blocks.has(`${binds[0]}|${binds[1]}`) || st.blocks.has(`${binds[1]}|${binds[0]}`)) ? { 1: 1 } : null;
            }
            if (/SELECT 1 FROM board_moderators WHERE user_id = \?/.test(sql)) return st.mods[binds[0] as string] ? { 1: 1 } : null;
            if (/SELECT id, author_id, hidden_at, deleted_at, locked_at FROM board_topics/.test(sql)) {
              const tp = st.topics[binds[0] as string]; return tp ? { id: binds[0], author_id: tp.author_id, hidden_at: tp.hidden_at, deleted_at: tp.deleted_at, locked_at: tp.locked_at ?? null } : null;
            }
            if (/SELECT id, author_id, topic_id, parent_reply_id, deleted_at FROM board_replies/.test(sql)) {
              const r = st.replies[binds[0] as string]; return r ? { id: binds[0], author_id: r.author_id ?? 'u-x', topic_id: r.topic_id, parent_reply_id: r.parent_reply_id ?? null, deleted_at: r.deleted_at } : null;
            }
            // W929 — thread v4 reads
            if (/SELECT id, topic_id, parent_reply_id, deleted_at FROM board_replies/.test(sql)) {
              const r = st.replies[binds[0] as string]; return r ? { id: binds[0], topic_id: r.topic_id, parent_reply_id: r.parent_reply_id ?? null, deleted_at: r.deleted_at } : null;
            }
            if (/SELECT id, topic_id, hidden_at, deleted_at FROM board_replies/.test(sql)) {
              const r = st.replies[binds[0] as string]; return r ? { id: binds[0], topic_id: r.topic_id, hidden_at: null, deleted_at: r.deleted_at } : null;
            }
            if (/SELECT author_id, topic_id, deleted_at FROM board_replies/.test(sql)) {   // W1075 — the edit also reads the topic
              const r = st.replies[binds[0] as string]; return r ? { author_id: r.author_id, topic_id: r.topic_id, deleted_at: r.deleted_at } : null;
            }
            if (/SELECT locked_at, hidden_at, deleted_at FROM board_topics/.test(sql)) {
              const t = st.topics[binds[0] as string]; return t ? { locked_at: t.locked_at ?? null, hidden_at: t.hidden_at, deleted_at: t.deleted_at } : null;
            }
            if (/SELECT topic_id, author_id FROM board_replies/.test(sql)) {
              const r = st.replies[binds[0] as string]; return r && r.deleted_at == null ? { topic_id: r.topic_id, author_id: r.author_id } : null;
            }
            if (/SELECT author_id(, kind)? FROM board_topics WHERE id = \? AND deleted_at IS NULL/.test(sql)) {
              const t = st.topics[binds[0] as string]; return t && t.deleted_at == null ? { author_id: t.author_id, kind: t.kind ?? null } : null;
            }
            if (/SELECT up_count FROM board_replies/.test(sql)) {
              return { up_count: [...st.replyVotes].filter((k) => k.startsWith(`${binds[0]}|`)).length };
            }
            if (/SELECT 1 AS f FROM board_follows/.test(sql)) return st.follows.has(`${binds[0]}|${binds[1]}`) ? { f: 1 } : null;
            if (/SELECT COUNT\(\*\) AS n FROM board_topic_views WHERE topic_id = \? AND user_id != \?/.test(sql)) {   // W994
              return { n: [...(st.views || new Set())].filter((k) => k.startsWith(binds[0] + '|') && k !== binds[0] + '|' + binds[1]).length };
            }
            if (/SELECT id, created_at, title FROM board_topics WHERE kind = 'update'/.test(sql)) {   // W973 (+ W986 title)
              const hit = Object.entries(st.topics).filter(([, t]) => t.kind === 'update' && t.deleted_at == null && t.hidden_at == null)
                .sort((a, b) => (b[1].created_at || 0) - (a[1].created_at || 0))[0];
              return hit ? { id: hit[0], created_at: hit[1].created_at || 0, title: hit[1].title } : null;
            }
            if (/SELECT title FROM board_topics/.test(sql)) { const t = st.topics[binds[0] as string]; return t ? { title: t.title || 'T' } : null; }
            // W921 — the three unseen COUNTs
            if (/FROM board_topics t\s+JOIN users u/.test(sql)) {
              const [since, me] = binds as [number, string];
              const n = Object.values(st.topics).filter((t) => (t.created_at || 0) > since && t.author_id !== me && t.deleted_at == null && t.hidden_at == null
                && !st.users[t.author_id].apple_sub.startsWith('sim_test_') && !st.blocks.has(`${me}|${t.author_id}`) && !st.blocks.has(`${t.author_id}|${me}`)).length;
              return { n };
            }
            if (/FROM board_replies r\s+JOIN board_topics t/.test(sql)) {
              const [since, me] = binds as [number, string];
              const n = Object.values(st.replies).filter((r) => (r.created_at || 0) > since && r.deleted_at == null && r.author_id !== me
                && st.topics[r.topic_id] && st.topics[r.topic_id].author_id === me && st.topics[r.topic_id].deleted_at == null && !st.blocks.has(`${me}|${r.author_id}`)).length;
              return { n };
            }
            if (/FROM feed_likes l\s+JOIN public_achievement_events e/.test(sql)) {
              const [since, me] = binds as [number, string];
              return { n: st.feedLikes.filter((l) => l.at > since && l.owner === me && l.liker !== me).length };
            }
            if (/FROM board_consents/.test(sql)) return st.consents.has(binds[0] as string) ? { version: 1 } : null;
            if (/FROM board_mutes/.test(sql)) {
              const u = st.mutes[binds[0] as string];
              return u && u > (binds[1] as number) ? { until: u } : null;
            }
            if (/SELECT role FROM board_moderators/.test(sql)) {
              const r = st.mods[binds[0] as string]; return r ? { role: r } : null;
            }
            if (/SELECT user_id FROM board_moderators WHERE role = 'owner'/.test(sql)) {
              const o = Object.keys(st.mods).find((k) => st.mods[k] === 'owner'); return o ? { user_id: o } : null;
            }
            if (/SELECT rank_tier FROM public_profile_summary/.test(sql)) {
              const t = st.ranks[binds[0] as string]; return t ? { rank_tier: t } : null;
            }
            if (/SELECT apple_sub FROM users/.test(sql)) {
              const u = st.users[binds[0] as string]; return u ? { apple_sub: u.apple_sub } : null;
            }
            if (/SELECT id, alias FROM users WHERE LOWER/.test(sql)) {
              const norm = binds[0] as string;
              const hit = Object.entries(st.users).find(([, u]) => u.alias.toLowerCase().replace(/\s+/g, '') === norm);
              return hit ? { id: hit[0], alias: hit[1].alias } : null;
            }
            if (/SELECT 1 AS one FROM users/.test(sql)) return st.users[binds[0] as string] ? { one: 1 } : null;
            if (/COUNT\(\*\) AS n\s+FROM board_topics x/.test(sql) && !/GROUP BY/.test(sql)) {   // W990 — the resolved total
              const wantResolved = Number(binds[5]) || 0;
              const n = Object.values(st.topics).filter((t) => t.deleted_at == null && (binds[0] || t.hidden_at == null) && (t.resolved_at != null ? 1 : 0) === wantResolved).length;
              return { n };
            }
            if (/SELECT id, hidden_at, deleted_at(, locked_at)? FROM board_topics/.test(sql)) {
              const t = st.topics[binds[0] as string]; return t ? { id: binds[0], hidden_at: t.hidden_at, deleted_at: t.deleted_at, locked_at: t.locked_at ?? null } : null;
            }
            if (/SELECT resolved_at FROM board_topics/.test(sql)) {   // W990
              const t = st.topics[binds[0] as string]; return t && t.deleted_at == null ? { resolved_at: t.resolved_at ?? null } : null;
            }
            if (/SELECT locked_at FROM board_topics/.test(sql)) {
              const t = st.topics[binds[0] as string]; return t && t.deleted_at == null ? { locked_at: t.locked_at ?? null } : null;
            }
            if (/SELECT COUNT\(\*\) AS n FROM board_strikes/.test(sql)) {
              return { n: st.strikes.filter((k) => k.user_id === binds[0] && k.created_at > (binds[1] as number)).length };
            }
            if (/hidden_by = 'auto' AND hidden_at >/.test(sql)) {
              const n = Object.values(st.topics).filter((t) => t.author_id === binds[0] && t.hidden_by === 'auto' && (t.hidden_at || 0) > (binds[1] as number)).length;
              return { n };
            }
            if (/SELECT id, author_id, hidden_at FROM board_topics/.test(sql)) {
              const t = st.topics[binds[0] as string];
              return t && t.deleted_at == null ? { id: binds[0], author_id: t.author_id, hidden_at: t.hidden_at } : null;
            }
            if (/SELECT id, author_id, hidden_at FROM board_replies/.test(sql)) {
              const r = st.replies[binds[0] as string];
              return r && r.deleted_at == null ? { id: binds[0], author_id: 'u-x', hidden_at: null } : null;
            }
            // W1075 — the per-reporter daily count, the week-old-accounts count, the push window
            if (/SELECT COUNT\(\*\) AS n FROM board_reports WHERE reporter_id = \?/.test(sql)) {
              return { n: [...st.reports].filter((k) => k.endsWith('|' + binds[0])).length };
            }
            if (/FROM board_reports r JOIN users u/.test(sql)) {
              const prefix = `${binds[0]}|${binds[1]}|`;
              return { n: [...st.reports].filter((k) => k.startsWith(prefix) && ((st.userAge || {})[k.slice(prefix.length)] ?? 0) <= (binds[2] as number)).length };
            }
            if (/SELECT 1 FROM board_reports WHERE target_kind = \? AND target_id = \? AND reporter_id <> \?/.test(sql)) {
              const prefix = `${binds[0]}|${binds[1]}|`;
              const hit = [...st.reports].find((k) => k.startsWith(prefix) && k.slice(prefix.length) !== binds[2] && ((st.reportAt || {})[k] ?? 0) > (binds[3] as number));
              return hit ? { 1: 1 } : null;
            }
            if (/SELECT COUNT\(\*\) AS n FROM board_reports/.test(sql)) {
              const prefix = `${binds[0]}|${binds[1]}|`;
              return { n: [...st.reports].filter((k) => k.startsWith(prefix)).length };
            }
            if (/SELECT pinned_at FROM board_topics/.test(sql)) {
              const t = st.topics[binds[0] as string]; return t && t.deleted_at == null ? { pinned_at: t.pinned_at ?? null } : null;
            }
            if (/SELECT up_count FROM board_topics/.test(sql)) {
              const t = st.topics[binds[0] as string]; return t ? { up_count: t.up_count || 0 } : null;
            }
            if (/SELECT hidden_at FROM board_topics/.test(sql)) {
              const t = st.topics[binds[0] as string]; return t && t.deleted_at == null ? { hidden_at: t.hidden_at } : null;
            }
            if (/SELECT topic_id FROM board_replies/.test(sql)) {
              const r = st.replies[binds[0] as string]; return r && r.deleted_at == null ? { topic_id: r.topic_id } : null;
            }
            if (/FROM board_topics x/.test(sql)) {
              // topic detail read — return the row when it exists and passes hide/block rules
              const id = binds[0] as string; const t = st.topics[id]; const modView = binds[1] as number;
              if (!t || t.deleted_at != null) return null;
              if (t.hidden_at != null && !modView) return null;
              const me = binds[2] as string;
              if (st.blocks.has(`${me}|${t.author_id}`) || (st.blocks.has(`${t.author_id}|${me}`) && !st.mods[me])) return null;
              return { id, tag: 'talk', title: 'T', body: 'B', created_at: 1, last_activity_at: t.last_activity_at, reply_count: t.reply_count, hidden_at: t.hidden_at, deleted_at: null, up_count: t.up_count || 0, pinned_at: t.pinned_at ?? null, author_id: t.author_id, alias: st.users[t.author_id].alias, rank_label: 'E', founder_seq: 0, is_mod: st.mods[t.author_id] ? 1 : 0 };
            }
            return null;
          },
          run: async () => {
            // W929 — thread v4 writes
            if (/INSERT OR IGNORE INTO board_reply_votes/.test(sql)) { const k = `${binds[0]}|${binds[1]}`; if (st.replyVotes.has(k)) return ok(0); st.replyVotes.add(k); return ok(1); }
            if (/DELETE FROM board_reply_votes/.test(sql)) { st.replyVotes.delete(`${binds[0]}|${binds[1]}`); return ok(1); }
            if (/UPDATE board_replies SET up_count/.test(sql)) return ok(1);
            if (/INSERT OR IGNORE INTO board_topic_views/.test(sql)) { st.views = st.views || new Set(); const k = `${binds[0]}|${binds[1]}`; if (st.views.has(k)) return ok(0); st.views.add(k); return ok(1); }   // W994
            if (/INSERT OR IGNORE INTO board_follows/.test(sql)) { const k = `${binds[0]}|${binds[1]}`; if (st.follows.has(k)) return ok(0); st.follows.add(k); return ok(1); }
            if (/DELETE FROM board_follows/.test(sql)) { st.follows.delete(`${binds[0]}|${binds[1]}`); return ok(1); }
            if (/UPDATE board_replies SET body = \?, edited_at/.test(sql)) { const r = st.replies[binds[2] as string]; if (r) { r.body = binds[0] as string; r.edited_at = binds[1] as number; } return ok(1); }
            if (/UPDATE board_topics SET title = \?, body = \?, edited_at = \? WHERE id = \?/.test(sql)) { const tp = st.topics[binds[3] as string]; if (tp) { tp.title = binds[0] as string; tp.body = binds[1] as string; tp.edited_at = binds[2] as number; } return ok(1); }   // W1001
            if (/INSERT INTO board_consents/.test(sql)) { st.consents.add(binds[0] as string); return ok(1); }
            if (/INSERT INTO board_topics/.test(sql)) {
              st.topics[binds[0] as string] = { author_id: binds[1] as string, hidden_at: null, deleted_at: null, reply_count: 0, last_activity_at: binds[6] as number, up_count: 0, pinned_at: (binds[8] as number | null) ?? null, created_at: binds[5] as number, title: binds[3] as string, body: binds[4] as string, kind: (binds[7] as string | null) ?? null };
              return ok(1);
            }
            if (/INSERT OR IGNORE INTO board_votes/.test(sql)) {
              const k = `${binds[0]}|${binds[1]}`; if (st.votes.has(k)) return ok(0); st.votes.add(k); return ok(1);
            }
            if (/DELETE FROM board_votes/.test(sql)) { st.votes.delete(`${binds[0]}|${binds[1]}`); return ok(1); }
            if (/UPDATE board_topics SET up_count/.test(sql)) {
              const t = st.topics[binds[1] as string]; if (t) t.up_count = [...st.votes].filter((k) => k.startsWith(`${binds[1]}|`)).length; return ok(1);
            }
            if (/SET pinned_at = NULL, pinned_by = NULL WHERE kind = 'update'/.test(sql)) {   // W973
              for (const t of Object.values(st.topics)) if (t.kind === 'update') t.pinned_at = null; return ok(1);
            }
            if (/UPDATE board_topics SET pinned_at/.test(sql)) {
              const t = st.topics[binds[2] as string]; if (t) t.pinned_at = binds[0] as number | null; return ok(1);
            }
            if (/INSERT INTO board_replies/.test(sql)) { st.replies[binds[0] as string] = { topic_id: binds[1] as string, deleted_at: null, author_id: binds[2] as string, body: binds[3] as string, created_at: binds[4] as number, parent_reply_id: (binds[5] as string | null) ?? null }; return ok(1); }
            if (/INSERT INTO board_strikes/.test(sql)) { st.strikes.push({ user_id: binds[0] as string, created_at: binds[2] as number }); return ok(1); }
            if (/UPDATE board_topics SET resolved_at = \?, resolved_by = \?, pinned_at = NULL/.test(sql)) {   // W990
              const t = st.topics[binds[2] as string]; if (t) { t.resolved_at = binds[0] as number; t.pinned_at = null; } return ok(1);
            }
            if (/UPDATE board_topics SET resolved_at = NULL/.test(sql)) { const t = st.topics[binds[0] as string]; if (t) t.resolved_at = null; return ok(1); }
            if (/UPDATE board_topics SET locked_at/.test(sql)) { const t = st.topics[binds[2] as string]; if (t) t.locked_at = binds[0] as number | null; return ok(1); }
            if (/UPDATE board_topics SET deleted_at = \?, deleted_by = \? WHERE author_id/.test(sql)) {
              let n = 0; for (const t of Object.values(st.topics)) if (t.author_id === binds[2] && (t.created_at || 0) > (binds[3] as number) && t.deleted_at == null) { t.deleted_at = binds[0] as number; n++; }
              return ok(n);
            }
            if (/UPDATE board_replies SET deleted_at = \?, deleted_by = \?, body = '' WHERE author_id/.test(sql)) {
              let n = 0; for (const r of Object.values(st.replies)) if (r.author_id === binds[2] && (r.created_at || 0) > (binds[3] as number) && r.deleted_at == null) { r.deleted_at = binds[0] as number; r.body = ''; n++; }
              return ok(n);
            }
            if (/UPDATE board_topics SET reply_count = \(SELECT COUNT/.test(sql)) {
              for (const [id, t] of Object.entries(st.topics)) t.reply_count = Object.values(st.replies).filter((r) => r.topic_id === id && r.deleted_at == null).length;
              return ok(1);
            }
            if (/UPDATE board_topics SET reply_count = reply_count \+ 1/.test(sql)) { const t = st.topics[binds[1] as string]; if (t) { t.reply_count++; t.last_activity_at = binds[0] as number; } return ok(1); }
            if (/INSERT OR IGNORE INTO board_reports/.test(sql)) {
              const k = `${binds[0]}|${binds[1]}|${binds[2]}`; if (st.reports.has(k)) return ok(0); st.reports.add(k);
              (st.reportAt ||= {})[k] = binds[4] as number;   // W1075 — when, for the push window
              return ok(1);
            }
            if (/SET hidden_at = \?, hidden_by = 'auto'/.test(sql)) {
              const t = st.topics[binds[1] as string]; if (t && t.hidden_at == null) { t.hidden_at = binds[0] as number; t.hidden_by = 'auto'; return ok(1); } return ok(0);
            }
            if (/UPDATE board_reports SET resolved_at/.test(sql)) {   // W1040 — reports settled
              const prefix = `${binds[2]}|${binds[3]}|`; let n = 0;
              for (const k of [...st.reports]) if (k.startsWith(prefix)) { st.reports.delete(k); n++; }
              return ok(n);
            }
            if (/INSERT OR IGNORE INTO board_blocks/.test(sql)) { st.blocks.add(`${binds[0]}|${binds[1]}`); return ok(1); }
            if (/DELETE FROM board_blocks/.test(sql)) { st.blocks.delete(`${binds[0]}|${binds[1]}`); return ok(1); }
            if (/UPDATE board_topics SET deleted_at/.test(sql)) {
              const t = st.topics[binds[2] as string]; if (t && t.deleted_at == null) { t.deleted_at = binds[0] as number; return ok(1); } return ok(0);
            }
            if (/UPDATE board_topics SET hidden_at = \?, hidden_by = \? WHERE id = \?/.test(sql)) {
              const t = st.topics[binds[2] as string]; if (t) t.hidden_at = binds[0] as number | null; return ok(1);
            }
            if (/INSERT INTO board_mutes/.test(sql)) { st.mutes[binds[0] as string] = binds[1] as number; return ok(1); }
            if (/DELETE FROM board_mutes/.test(sql)) { delete st.mutes[binds[0] as string]; return ok(1); }
            if (/INSERT OR IGNORE INTO board_moderators/.test(sql)) { if (!st.mods[binds[0] as string]) st.mods[binds[0] as string] = 'mod'; return ok(1); }
            if (/DELETE FROM board_moderators/.test(sql)) { if (st.mods[binds[0] as string] === 'mod') delete st.mods[binds[0] as string]; return ok(1); }
            if (/INSERT INTO board_moderators/.test(sql)) { st.mods[binds[0] as string] = 'owner'; return ok(1); }
            return ok(1);
          },
          all: async () => {
            if (/SELECT user_id FROM board_follows/.test(sql)) {
              const results = [...st.follows].filter((k) => k.startsWith(`${binds[0]}|`)).map((k) => k.split('|')[1]).filter((u) => u !== binds[1]).map((user_id) => ({ user_id }));
              return { results, success: true, meta: {} };
            }
            if (/SELECT reply_id FROM board_reply_votes/.test(sql)) {
              const uid = binds[0] as string;
              const results = [...st.replyVotes].filter((k) => k.endsWith(`|${uid}`)).map((k) => ({ reply_id: k.split('|')[0] }));
              return { results, success: true, meta: {} };
            }
            if (/^\s*SELECT user_id FROM board_moderators/.test(sql)) return { results: Object.keys(st.mods).map((user_id) => ({ user_id })), success: true, meta: {} };
            if (/SELECT created_at FROM board_topics WHERE author_id/.test(sql)) {
              const results = Object.values(st.topics).filter((t) => t.author_id === binds[0] && (t.created_at || 0) > (binds[1] as number))
                .map((t) => ({ created_at: t.created_at || 0 })).sort((a, b) => b.created_at - a.created_at);
              return { results, success: true, meta: {} };
            }
            if (/SELECT created_at, topic_id FROM board_replies WHERE author_id/.test(sql)) {
              const results = Object.values(st.replies).filter((r) => r.author_id === binds[0] && (r.created_at || 0) > (binds[1] as number))
                .map((r) => ({ created_at: r.created_at || 0, topic_id: r.topic_id })).sort((a, b) => b.created_at - a.created_at);
              return { results, success: true, meta: {} };
            }
            if (/SELECT title, body FROM board_topics WHERE author_id/.test(sql)) {
              const results = Object.values(st.topics).filter((t) => t.author_id === binds[0] && (t.created_at || 0) > (binds[1] as number))
                .sort((a, b) => (b.created_at || 0) - (a.created_at || 0)).slice(0, binds[2] as number).map((t) => ({ title: t.title || '', body: t.body || '' }));
              return { results, success: true, meta: {} };
            }
            if (/SELECT body FROM board_replies WHERE author_id/.test(sql)) {
              const results = Object.values(st.replies).filter((r) => r.author_id === binds[0] && (r.created_at || 0) > (binds[1] as number))
                .sort((a, b) => (b.created_at || 0) - (a.created_at || 0)).slice(0, binds[2] as number).map((r) => ({ body: r.body || '' }));
              return { results, success: true, meta: {} };
            }
            if (/FROM board_topic_views v JOIN board_topics t/.test(sql)) {   // W994 — per-topic counts, author excluded
              const counts: Record<string, number> = {};
              [...(st.views || new Set())].forEach((k) => { const [tid, uid] = k.split('|'); const t = st.topics[tid!]; if (t && t.author_id !== uid && (binds as string[]).includes(tid!)) counts[tid!] = (counts[tid!] || 0) + 1; });
              return { results: Object.entries(counts).map(([topic_id, n]) => ({ topic_id, n })), success: true, meta: {} };
            }
            if (/SELECT topic_id FROM board_votes/.test(sql)) {
              const uid = binds[0] as string;
              const results = [...st.votes].filter((k) => k.endsWith(`|${uid}`)).map((k) => ({ topic_id: k.split('|')[0] }));
              return { results, success: true, meta: {} };
            }
            if (/FROM board_topics x/.test(sql)) {
              const modView = binds[0] as number; const tag = binds[1] as string; const me = binds[3] as string;
              const wantPinned = /x\.pinned_at IS NOT NULL/.test(sql);
              const wantUnpinned = /x\.pinned_at IS NULL/.test(sql);
              const unanswered = /x\.reply_count = 0/.test(sql);
              const isCount = /COUNT\(\*\) AS n\b/.test(sql);   // W1043 — the tag counts now carry a second column
              const wantResolved = Number(binds[5]) || 0;   // W990
              const oneUpdate = Number(binds[6]) || 0;      // W1043 — the last bind of `where`
              const wire = (t: { kind?: string | null }) => (t.kind === 'update' ? 'update' : 'talk');
              // The newest visible update, picked as ONE_UPDATE_SQL picks it.
              const newest = Object.entries(st.topics)
                .filter(([, t]) => t.kind === 'update' && t.deleted_at == null && t.hidden_at == null)
                .sort((a, b) => ((b[1].created_at || 0) - (a[1].created_at || 0)) || (a[0] < b[0] ? 1 : -1))[0];
              // W1462 — the ALL rail keeps a topic for a week after its last activity, or while pinned.
              const freshFrom = Number((/x\.last_activity_at >= (\d+)/.exec(sql) || [])[1] || 0);
              const shownInAll = ([id, t]: [string, { kind?: string | null; pinned_at?: number | null; last_activity_at: number }]) =>
                (t.kind !== 'update' || (!!newest && newest[0] === id)) && (t.pinned_at != null || t.last_activity_at >= freshFrom);
              let entries = Object.entries(st.topics)
                .filter(([, t]) => t.deleted_at == null && (modView || t.hidden_at == null))
                .filter(([, t]) => (t.resolved_at != null ? 1 : 0) === wantResolved)
                .filter(([, t]) => !st.blocks.has(`${me}|${t.author_id}`) && !(st.blocks.has(`${t.author_id}|${me}`) && !st.mods[me]))
                .filter(([, t]) => !st.users[t.author_id].apple_sub.startsWith('sim_test_'))
                .filter(([, t]) => !tag || tag === wire(t));
              if (oneUpdate) entries = entries.filter(shownInAll);
              if (isCount) {
                if (!/GROUP BY/.test(sql)) return { results: [{ n: entries.length }], success: true, meta: {} };
                const by: Record<string, { tag: string; n: number; shown: number }> = {};
                entries.forEach((e) => { const k = wire(e[1]); const g = by[k] || (by[k] = { tag: k, n: 0, shown: 0 }); g.n++; if (shownInAll(e)) g.shown++; });
                return { results: Object.values(by), success: true, meta: {} };
              }
              if (wantPinned) entries = entries.filter(([, t]) => t.pinned_at != null);
              if (wantUnpinned) entries = entries.filter(([, t]) => t.pinned_at == null);
              if (unanswered) entries = entries.filter(([, t]) => !t.reply_count);
              if (/ORDER BY x\.up_count DESC/.test(sql)) entries.sort((a, b) => (b[1].up_count || 0) - (a[1].up_count || 0));
              const results = entries
                .map(([id, t]) => ({ id, tag: 'talk', kind: t.kind ?? null, title: 'T', body: 'B', created_at: 1, last_activity_at: t.last_activity_at, reply_count: t.reply_count, hidden_at: t.hidden_at, deleted_at: null, up_count: t.up_count || 0, pinned_at: t.pinned_at ?? null, locked_at: t.locked_at ?? null, resolved_at: t.resolved_at ?? null, author_id: t.author_id, alias: st.users[t.author_id].alias, rank_label: 'E', founder_seq: 0, is_mod: st.mods[t.author_id] ? 1 : 0 }));
              return { results, success: true, meta: {} };
            }
            return { results: [], success: true, meta: {} };
          },
        };
        return api;
      },
    }),
  } as unknown as D1Database;
  return {
    DB: db,
    RL_BOARD_WRITE: { limit: async () => ({ success: rlWriteOk }) },
    RL_BOARD_READ: { limit: async () => ({ success: true }) },
  } as unknown as Env;
}
function ok(changes: number) { return { success: true, meta: { changes } }; }

const me: SessionPayload = { userId: 'u-me', alias: 'Richie' } as SessionPayload;
const ren: SessionPayload = { userId: 'u-ren', alias: 'RenDIESEL' } as SessionPayload;
const x: SessionPayload = { userId: 'u-x', alias: 'Guake' } as SessionPayload;
const y: SessionPayload = { userId: 'u-y', alias: 'Minn' } as SessionPayload;
const sim: SessionPayload = { userId: 'u-sim', alias: 'shadowmonarch_k' } as SessionPayload;
const ctx = { waitUntil: (p: Promise<unknown>) => { void p; } } as unknown as ExecutionContext;

function post(path: string, body: unknown): Request {
  return new Request('https://x' + path, { method: 'POST', body: JSON.stringify(body) });
}
function get(path: string): Request { return new Request('https://x' + path); }
async function json(r: Response): Promise<Record<string, unknown>> { return (await r.json()) as Record<string, unknown>; }

async function postTopic(st: State, who: SessionPayload, over: Record<string, unknown> = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  const r = await handleBoardTopicPost(post('/v1/board/topics', { tag: 'talk', title: 'Hello hunters', body: 'First topic on the board.', ...over }), makeEnv(st), who);
  return { status: r.status, body: await json(r) };
}

beforeEach(() => { mockNotify.mockClear(); });

describe('textIsClean (per-token profanity)', () => {
  it('rejects a spaced-out obscenity and a leet slur', () => {
    expect(textIsClean('you F_U_C_K')).toBe(false);
    expect(textIsClean('hi N1gger')).toBe(false);
  });
  it('passes long ordinary prose the whole-string alias filter would false-positive on', () => {
    // (Per-token keeps exactly the alias filter's semantics — including its known
    //  substring limits, e.g. 'Scunthorpe' still trips; that is the documented v1 trade-off.)
    const prose = 'We should file a class action about the passenger assault on the brass Lancashire bus. '.repeat(8);
    expect(prose.length).toBeGreaterThan(400);
    expect(textIsClean(prose)).toBe(true);
  });
});

describe('POST /v1/board/topics — write gate', () => {
  it('posts a topic for a consented hunter', async () => {
    const st = fresh();
    const r = await postTopic(st, me);
    expect(r.status).toBe(200);
    expect(typeof r.body.id).toBe('string');
    expect(Object.keys(st.topics)).toHaveLength(1);
  });
  it('429 when the write bucket is dry', async () => {
    const st = fresh();
    const r = await handleBoardTopicPost(post('/v1/board/topics', { tag: 'talk', title: 't', body: 'b' }), makeEnv(st, false), me);
    expect(r.status).toBe(429);
  });
  it('CONSENT_REQUIRED before the rules are accepted, then consent unlocks', async () => {
    const st = fresh(); st.consents.delete('u-me');
    let r = await postTopic(st, me);
    expect(r.status).toBe(403); expect(r.body.error).toBe('CONSENT_REQUIRED');
    await handleBoardConsentPost(post('/v1/board/consent', { version: 1 }), makeEnv(st), me);
    r = await postTopic(st, me);
    expect(r.status).toBe(200);
  });
  it('MUTED carries muted_until; an expired mute does not block', async () => {
    const st = fresh(); st.mutes['u-me'] = Date.now() + 3600000;
    let r = await postTopic(st, me);
    expect(r.status).toBe(403); expect(r.body.error).toBe('MUTED'); expect(typeof r.body.muted_until).toBe('number');
    st.mutes['u-me'] = Date.now() - 1000;
    r = await postTopic(st, me);
    expect(r.status).toBe(200);
  });
  it('a sim can never write', async () => {
    const st = fresh();
    const r = await postTopic(st, sim);
    expect(r.status).toBe(403); expect(r.body.error).toBe('SIM_READ_ONLY');
  });
  it('validates tag, title, body, and objectionable language', async () => {
    const st = fresh();
    expect((await postTopic(st, me, { tag: 'rant' })).body.error).toBe('INVALID_TAG');
    expect((await postTopic(st, me, { title: '   ' })).body.error).toBe('MISSING_TITLE');
    expect((await postTopic(st, me, { body: '' })).body.error).toBe('MISSING_BODY');
    expect((await postTopic(st, me, { body: 'this is sh!t' })).body.error).toBe('OBJECTIONABLE');
    const long = await postTopic(st, me, { body: 'x'.repeat(BODY_MAX + 500) });
    expect(long.status).toBe(200); // clamped, not rejected
  });
});

describe('replies', () => {
  it('reply bumps the count and activity; hidden topics refuse non-moderators', async () => {
    const st = fresh();
    const t = await postTopic(st, me); const id = t.body.id as string;
    const r = await handleBoardReplyPost(post(`/v1/board/topics/${id}/replies`, { body: 'Welcome.' }), makeEnv(st), x, id);
    expect(r.status).toBe(200);
    expect(st.topics[id].reply_count).toBe(1);
    st.topics[id].hidden_at = Date.now();
    const r2 = await handleBoardReplyPost(post(`/v1/board/topics/${id}/replies`, { body: 'Still here?' }), makeEnv(st), y, id);
    expect(r2.status).toBe(404);
  });
});

describe('reports', () => {
  it('auto-hides at the 3rd DISTINCT reporter, not the 3rd report from one hunter; every fresh report pushes moderators', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner'; st.mods['u-ren'] = 'mod';
    const t = await postTopic(st, x); const id = t.body.id as string;
    const report = (who: SessionPayload) => handleBoardReportPost(post('/v1/board/report', { kind: 'topic', id, reason: 'spam' }), makeEnv(st), who, ctx);
    let b = await json(await report(y));
    expect(b.reports).toBe(1); expect(b.auto_hidden).toBe(false);
    b = await json(await report(y)); // same reporter again
    expect(b.already).toBe(true); expect(b.reports).toBe(1);
    b = await json(await report(ren));
    expect(b.reports).toBe(2); expect(b.auto_hidden).toBe(false);
    b = await json(await report(me));
    expect(b.reports).toBe(AUTO_HIDE_REPORTS); expect(b.auto_hidden).toBe(true);
    expect(st.topics[id].hidden_at).not.toBeNull();
    // 3 fresh reports → pushes went to moderators other than the reporter
    expect(mockNotify).toHaveBeenCalled();
    const targets = mockNotify.mock.calls.map((c) => c[1]);
    expect(targets).toContain('u-me');
    expect(targets).toContain('u-ren');
    expect(mockNotify.mock.calls.every((c) => c[2].type === 'board_report')).toBe(true);
  });
  it('rejects self-reports and bad reasons', async () => {
    const st = fresh();
    const t = await postTopic(st, me); const id = t.body.id as string;
    const self = await handleBoardReportPost(post('/v1/board/report', { kind: 'topic', id, reason: 'spam' }), makeEnv(st), me, ctx);
    expect((await json(self)).error).toBe('SELF_REPORT');
    const bad = await handleBoardReportPost(post('/v1/board/report', { kind: 'topic', id, reason: 'ugly' }), makeEnv(st), x, ctx);
    expect((await json(bad)).error).toBe('INVALID_REASON');
  });
});

describe('W1040 · the 2026-10-11 security review', () => {
  it('a block aimed at a moderator hides nothing from that moderator (a hunter cannot post out of their sight)', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    const tp = await postTopic(st, x);   // Guake posts
    await handleBoardBlockPost(post('/v1/board/block', { user_id: 'u-me' }), makeEnv(st), x, false);   // and blocks the owner
    const modList = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), me));
    expect((modList.topics as { author: { alias: string } }[]).map((r) => r.author.alias)).toEqual(['Guake']);
    const open = await handleBoardTopicGet(get('/v1/board/topics/' + tp.body.id), makeEnv(st), me, tp.body.id as string);
    expect(open.status).toBe(200);
    // the same block against an ordinary hunter still hides in both directions
    await handleBoardBlockPost(post('/v1/board/block', { user_id: 'u-y' }), makeEnv(st), x, false);
    const plain = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), y));
    expect((plain.topics as unknown[]).length).toBe(0);
    // and the SQL itself carries the exemption
    const sql = st.calls.map((c) => c.sql).find((s) => /FROM board_topics x/.test(s) && /board_blocks/.test(s)) || '';
    expect(sql).toMatch(/blocked_id = \?\s+AND blocked_id NOT IN \(SELECT user_id FROM board_moderators\)/);
  });

  it('a hunter blocked by a topic\'s author cannot reply under it; a moderator still can', async () => {
    const st = fresh();
    const tp = await postTopic(st, x); const id = tp.body.id as string;
    const reply = (who: SessionPayload) => handleBoardReplyPost(post('/v1/board/topics/' + id + '/replies', { body: 'a perfectly ordinary reply here' }), makeEnv(st), who, id, ctx);
    st.blocks.add('u-x|u-y');   // Guake blocked Minn
    expect((await reply(y)).status).toBe(404);
    expect((await reply(ren)).status).toBe(200);   // someone not blocked
    st.blocks.clear(); st.blocks.add('u-y|u-x');   // the other direction: Minn blocked Guake
    expect((await reply(y)).status).toBe(404);
    st.mods['u-y'] = 'mod';
    expect((await reply(y)).status).toBe(200);
  });

  it('an edit is a write: a muted hunter cannot edit, and an edit cannot smuggle in a link or a phone number', async () => {
    const st = fresh(); const env = makeEnv(st);
    st.topics['aaaaaaaa-0001'] = { author_id: 'u-x', hidden_at: null, deleted_at: null, reply_count: 1, last_activity_at: 1, created_at: 1, title: 'App Ideas', body: 'B' };
    st.replies['bbbbbbbb-0001'] = { topic_id: 'aaaaaaaa-0001', deleted_at: null, author_id: 'u-x', created_at: 2, body: 'hello everyone here' };
    const er = (body: string) => handleBoardReplyEdit(new Request('https://x', { method: 'POST', body: JSON.stringify({ body }) }), env, x, 'bbbbbbbb-0001');
    const et = (title: string, body: string) => handleBoardTopicEdit(new Request('https://x', { method: 'POST', body: JSON.stringify({ title, body }) }), env, x, 'aaaaaaaa-0001');
    expect((await er('still a perfectly ordinary reply')).status).toBe(200);
    const link = await er('join my group at https://t.me/somewhere today');
    expect(link.status).toBe(400);
    expect(st.replies['bbbbbbbb-0001'].body).toBe('still a perfectly ordinary reply');
    const phone = await et('App Ideas', 'call me on +1 415 555 0134 for the details');
    expect(phone.status).toBe(400);
    expect(st.topics['aaaaaaaa-0001'].body).toBe('B');
    st.mutes['u-x'] = Date.now() + 3600_000;
    expect(((await (await er('a muted hunter keeps talking')).json()) as { error: string }).error).toBe('MUTED');
    expect(((await (await et('App Ideas', 'a muted hunter rewrites the topic')).json()) as { error: string }).error).toBe('MUTED');
    // a moderator's edit is not filtered (an update post may carry a link)
    st.mods['u-me'] = 'owner';
    const mod = await handleBoardTopicEdit(new Request('https://x', { method: 'POST', body: JSON.stringify({ title: 'App Ideas', body: 'the notes are at https://example.com/notes for everyone' }) }), env, me, 'aaaaaaaa-0001');
    expect(mod.status).toBe(200);
  });

  it('a moderator\'s post is never hidden by a count; an ordinary post still is', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    const mine = await postTopic(st, me); const theirs = await postTopic(st, x, { title: 'Another topic here', body: 'A second topic on the board.' });
    const report = (id: string, who: SessionPayload) => handleBoardReportPost(post('/v1/board/report', { kind: 'topic', id, reason: 'spam' }), makeEnv(st), who, ctx);
    for (const who of [x, y, ren]) await report(mine.body.id as string, who);
    expect(st.topics[mine.body.id as string].hidden_at).toBeNull();
    let last: Record<string, unknown> = {};
    for (const who of [me, y, ren]) last = await json(await report(theirs.body.id as string, who));
    expect(last.auto_hidden).toBe(true);
    expect(st.topics[theirs.body.id as string].hidden_at).not.toBeNull();
  });

  it('a moderator bringing a topic back settles its reports, so the next report does not hide it again', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    const tp = await postTopic(st, x); const id = tp.body.id as string;
    const report = (who: SessionPayload) => handleBoardReportPost(post('/v1/board/report', { kind: 'topic', id, reason: 'spam' }), makeEnv(st), who, ctx);
    for (const who of [me, y, ren]) await report(who);
    expect(st.topics[id].hidden_at).not.toBeNull();
    const unhide = await handleBoardTopicHide(new Request('https://x', { method: 'POST' }), makeEnv(st), me, id);
    expect(await unhide.json()).toMatchObject({ ok: true, hidden: false });
    expect([...st.reports].filter((k) => k.startsWith('topic|' + id + '|')).length).toBe(0);
    const again = await json(await report(y));   // one of the original reporters tries again
    expect(again.auto_hidden).toBe(false);
    expect(st.topics[id].hidden_at).toBeNull();
  });

  it('a hidden topic cannot be followed by a hunter (no push snippets of hidden threads)', async () => {
    const st = fresh();
    const tp = await postTopic(st, x); const id = tp.body.id as string;
    st.topics[id].hidden_at = 123;
    const f = await handleBoardFollowPost(new Request('https://x', { method: 'POST' }), makeEnv(st), y, id);
    expect(f.status).toBe(404);
    st.mods['u-y'] = 'mod';
    const m = await handleBoardFollowPost(new Request('https://x', { method: 'POST' }), makeEnv(st), y, id);
    expect(m.status).toBe(200);
  });
});

describe('blocks are symmetric', () => {
  it('a blocked author vanishes from the blocker AND the blocker vanishes from the blocked', async () => {
    const st = fresh();
    await postTopic(st, x);   // Guake posts
    await postTopic(st, me);  // Richie posts
    await handleBoardBlockPost(post('/v1/board/block', { user_id: 'u-x' }), makeEnv(st), me, false);
    const mine = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), me));
    expect((mine.topics as { author: { alias: string } }[]).map((t) => t.author.alias)).toEqual(['Richie']);
    const theirs = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect((theirs.topics as { author: { alias: string } }[]).map((t) => t.author.alias)).toEqual(['Guake']);
    await handleBoardBlockPost(post('/v1/board/unblock', { user_id: 'u-x' }), makeEnv(st), me, true);
    const after = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), me));
    expect((after.topics as unknown[]).length).toBe(2);
  });
  it('cannot block yourself', async () => {
    const st = fresh();
    const r = await handleBoardBlockPost(post('/v1/board/block', { user_id: 'u-me' }), makeEnv(st), me, false);
    expect((await json(r)).error).toBe('SELF_BLOCK');
  });
});

describe('reads', () => {
  it('the list SQL carries the sim filter literal and excludes sim authors; hidden topics show only to moderators', async () => {
    const st = fresh();
    await postTopic(st, x);
    st.topics['sim-topic'] = { author_id: 'u-sim', hidden_at: null, deleted_at: null, reply_count: 0, last_activity_at: Date.now() - 5 };
    st.topics['hidden-topic'] = { author_id: 'u-y', hidden_at: 1, deleted_at: null, reply_count: 0, last_activity_at: Date.now() - 6 };
    const plain = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), me));
    const listSql = st.calls.find((c) => /FROM board_topics x/.test(c.sql))!.sql;
    expect(listSql).toMatch(/u\.apple_sub\s+NOT LIKE\s+'sim_test_%'/);
    expect((plain.topics as { author: { alias: string } }[]).map((t) => t.author.alias)).toEqual(['Guake']);
    st.mods['u-me'] = 'mod';
    const modv = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), me));
    const names = (modv.topics as { author: { alias: string }; hidden: boolean }[]);
    expect(names.some((t) => t.hidden)).toBe(true);
    expect((modv.me as { role: string }).role).toBe('mod');
  });
  it('a hidden topic 404s for a hunter and opens for a moderator', async () => {
    const st = fresh();
    const t = await postTopic(st, x); const id = t.body.id as string;
    st.topics[id].hidden_at = 1;
    expect((await handleBoardTopicGet(get(`/v1/board/topics/${id}`), makeEnv(st), me, id)).status).toBe(404);
    st.mods['u-me'] = 'mod';
    expect((await handleBoardTopicGet(get(`/v1/board/topics/${id}`), makeEnv(st), me, id)).status).toBe(200);
  });
});

describe('moderation authz', () => {
  it('a plain hunter cannot delete, hide or mute; a moderator can; moderators cannot be muted', async () => {
    const st = fresh(); st.mods['u-ren'] = 'mod';
    const t = await postTopic(st, x); const id = t.body.id as string;
    expect((await handleBoardTopicDelete(get('/'), makeEnv(st), y, id)).status).toBe(403);
    expect((await handleBoardTopicHide(get('/'), makeEnv(st), y, id)).status).toBe(403);
    expect((await handleBoardMutePost(post('/', { user_id: 'u-x', days: 7 }), makeEnv(st), y, false)).status).toBe(403);
    const hide = await json(await handleBoardTopicHide(get('/'), makeEnv(st), ren, id));
    expect(hide.hidden).toBe(true);
    const mute = await json(await handleBoardMutePost(post('/', { user_id: 'u-x', days: 7, reason: 'spam' }), makeEnv(st), ren, false));
    expect(mute.muted).toBe(true); expect(st.mutes['u-x']).toBeGreaterThan(Date.now());
    const muteMod = await handleBoardMutePost(post('/', { user_id: 'u-ren', days: 1 }), makeEnv(st), ren, false);
    expect((await json(muteMod)).error).toBe('SELF_MUTE');
    st.mods['u-me'] = 'owner';
    const muteMod2 = await handleBoardMutePost(post('/', { user_id: 'u-ren', days: 1 }), makeEnv(st), me, false);
    expect((await json(muteMod2)).error).toBe('CANNOT_MUTE_MODERATOR');
    expect((await json(await handleBoardMutePost(post('/', { user_id: 'u-x', days: 31 }), makeEnv(st), ren, false))).error).toBe('INVALID_DAYS');
    const del = await json(await handleBoardTopicDelete(get('/'), makeEnv(st), ren, id));
    expect(del.deleted).toBe(true); expect(st.topics[id].deleted_at).not.toBeNull();
  });
  it('only the owner grants or removes moderators, by alias, space-insensitively', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner'; st.mods['u-ren'] = 'mod';
    const byMod = await handleBoardModeratorGrant(post('/', { alias: 'Guake' }), makeEnv(st), ren, false);
    expect((await json(byMod)).error).toBe('NOT_OWNER');
    const grant = await json(await handleBoardModeratorGrant(post('/', { alias: 'gu ake' }), makeEnv(st), me, false));
    expect(grant.moderator).toBe(true); expect(st.mods['u-x']).toBe('mod');
    const rm = await json(await handleBoardModeratorGrant(post('/', { alias: 'Guake' }), makeEnv(st), me, true));
    expect(rm.moderator).toBe(false); expect(st.mods['u-x']).toBeUndefined();
    const rmOwner = await handleBoardModeratorGrant(post('/', { alias: 'Richie' }), makeEnv(st), me, true);
    expect((await json(rmOwner)).error).toBe('SELF_GRANT');
  });
  it('admin bootstrap seats exactly one owner', async () => {
    const st = fresh();
    const seat = await json(await handleAdminBoardOwner(get('/v1/admin/board/owner?alias=Richie'), makeEnv(st)));
    expect(seat.owner).toBe('Richie'); expect(st.mods['u-me']).toBe('owner');
    const again = await handleAdminBoardOwner(get('/v1/admin/board/owner?alias=RenDIESEL'), makeEnv(st));
    expect((await json(again)).error).toBe('OWNER_EXISTS');
    const same = await handleAdminBoardOwner(get('/v1/admin/board/owner?alias=richie'), makeEnv(st));
    expect(same.status).toBe(200);
  });
});

describe('rank gates (W911)', () => {
  it('constants: topics need C, replies need D', () => {
    expect(TOPIC_MIN_TIER).toBe('C'); expect(REPLY_MIN_TIER).toBe('D');
  });
  it('an E-rank hunter can neither open a topic nor reply; the error names the bar', async () => {
    const st = fresh(); st.ranks['u-y'] = 'E';
    const t = await postTopic(st, me); const id = t.body.id as string;
    const open = await postTopic(st, y);
    expect(open.status).toBe(403); expect(open.body.error).toBe('RANK_TOO_LOW'); expect(open.body.need).toBe('C'); expect(open.body.rank_tier).toBe('E');
    const r = await handleBoardReplyPost(post(`/v1/board/topics/${id}/replies`, { body: 'hi' }), makeEnv(st), y, id);
    expect(r.status).toBe(403); expect((await json(r)).need).toBe('D');
  });
  it('a D-rank hunter can reply but not open; a C-rank hunter can do both', async () => {
    const st = fresh();
    const t = await postTopic(st, me); const id = t.body.id as string;
    expect((await postTopic(st, y)).body.error).toBe('RANK_TOO_LOW');   // Minn is D
    expect((await handleBoardReplyPost(post(`/v1/board/topics/${id}/replies`, { body: 'Count me in for this one.' }), makeEnv(st), y, id)).status).toBe(200);   // W914 — 'ok' is now TOO_SHORT
    expect((await postTopic(st, x)).status).toBe(200);                  // Guake is C
  });
  it('a hunter with no profile mirror reads as E; a moderator is exempt', async () => {
    const st = fresh(); delete st.ranks['u-y'];
    expect((await postTopic(st, y)).body.error).toBe('RANK_TOO_LOW');
    st.mods['u-y'] = 'mod';
    expect((await postTopic(st, y)).status).toBe(200);
  });
  it('the list tells the client its rank and the two bars', async () => {
    const st = fresh();
    const res = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), y));
    expect(res.me).toMatchObject({ rank_tier: 'D', topic_min_tier: 'C', reply_min_tier: 'D' });
  });
});

// ── W913 — upvotes, pins, sorts, counts ───────────────────────────────────
describe('W913 — the v3 board: votes, pins, sorts and counts', () => {
  it('a vote toggles on and off, recounts up_count, and the list marks voted', async () => {
    const st = fresh();
    const t = await postTopic(st, me);
    const id = (t.body as { id: string }).id;
    const on = await json(await handleBoardVotePost(get('/x'), makeEnv(st), x, id));
    expect(on).toMatchObject({ ok: true, voted: true, up_count: 1 });
    const again = await json(await handleBoardVotePost(get('/x'), makeEnv(st), ren, id));
    expect(again.up_count).toBe(2);
    const list = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    const row = (list.topics as Array<Record<string, unknown>>).find((r) => r.id === id)!;
    expect(row.up_count).toBe(2); expect(row.voted).toBe(true); expect(row.pinned).toBe(false);
    const off = await json(await handleBoardVotePost(get('/x'), makeEnv(st), x, id));
    expect(off).toMatchObject({ voted: false, up_count: 1 });
  });

  it('sims cannot vote; a dry write bucket 429s; a missing topic 404s', async () => {
    const st = fresh();
    const t = await postTopic(st, me);
    const id = (t.body as { id: string }).id;
    expect((await handleBoardVotePost(get('/x'), makeEnv(st), sim, id)).status).toBe(403);
    expect((await handleBoardVotePost(get('/x'), makeEnv(st, false), x, id)).status).toBe(429);
    expect((await handleBoardVotePost(get('/x'), makeEnv(st), x, 'deadbeef-0000')).status).toBe(404);
  });

  it('only moderators pin; pinned topics lead the first page and carry pinned:true', async () => {
    const st = fresh();
    const a = (await postTopic(st, me)).body as { id: string };
    st.topics[a.id]!.last_activity_at = Date.now() - 20;
    const b = (await postTopic(st, ren)).body as { id: string };
    st.topics[b.id]!.last_activity_at = Date.now() - 10;
    expect((await handleBoardPinPost(get('/x'), makeEnv(st), x, a.id)).status).toBe(403);
    st.mods['u-me'] = 'owner';
    const pin = await json(await handleBoardPinPost(get('/x'), makeEnv(st), me, a.id));
    expect(pin).toMatchObject({ ok: true, pinned: true });
    const list = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    const ids = (list.topics as Array<{ id: string; pinned: boolean }>).map((r) => r.id);
    expect(ids[0]).toBe(a.id);
    expect((list.topics as Array<{ pinned: boolean }>)[0]!.pinned).toBe(true);
    expect(ids.length).toBe(2);
    const unpin = await json(await handleBoardPinPost(get('/x'), makeEnv(st), me, a.id));
    expect(unpin.pinned).toBe(false);
  });

  // W994 — who looked
  it('opening a topic counts the hunter once; the count (author excluded) shows only to moderators', async () => {
    const st = fresh();
    const a = (await postTopic(st, me)).body as { id: string };
    const open = async (who: SessionPayload) => json(await handleBoardTopicGet(get(`/v1/board/topics/${a.id}`), makeEnv(st), who, a.id));
    const asX = await open(x);
    expect((asX.topic as { views?: number }).views).toBeUndefined();   // a hunter never sees it
    await open(x); await open(ren); await open(me);                    // x twice, the author once
    st.mods['u-me'] = 'owner';
    const asMod = await open(me);
    expect((asMod.topic as { views: number }).views).toBe(2);           // x + ren; me (author) excluded
    const list = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), me));
    expect((list.topics as Array<{ id: string; views?: number }>).find((t) => t.id === a.id)!.views).toBe(2);
    const listX = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect((listX.topics as Array<{ views?: number }>)[0]!.views).toBeUndefined();
  });

  // W990 — RESOLVED
  it('only moderators resolve; a resolved topic leaves the default list, unpins, and lists under state=resolved', async () => {
    const st = fresh();
    const a = (await postTopic(st, me)).body as { id: string };
    const b = (await postTopic(st, ren)).body as { id: string };
    expect((await handleBoardTopicResolve(get('/x'), makeEnv(st), x, a.id)).status).toBe(403);
    st.mods['u-me'] = 'owner';
    await handleBoardPinPost(get('/x'), makeEnv(st), me, a.id);
    const r = await json(await handleBoardTopicResolve(get('/x'), makeEnv(st), me, a.id));
    expect(r).toMatchObject({ ok: true, resolved: true });
    expect(st.topics[a.id]!.pinned_at).toBeNull();
    const open = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect((open.topics as Array<{ id: string }>).map((t) => t.id)).toEqual([b.id]);
    expect(open.counts).toMatchObject({ all: 1, resolved: 1 });
    const done = await json(await handleBoardTopicsGet(get('/v1/board/topics?state=resolved'), makeEnv(st), x));
    expect((done.topics as Array<{ id: string; resolved: boolean }>).map((t) => [t.id, t.resolved])).toEqual([[a.id, true]]);
    expect((await handleBoardTopicsGet(get('/v1/board/topics?state=nope'), makeEnv(st), x)).status).toBe(400);
    const back = await json(await handleBoardTopicResolve(get('/x'), makeEnv(st), me, a.id));
    expect(back.resolved).toBe(false);
    const again = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect((again.topics as Array<{ id: string }>).length).toBe(2);
  });

  it('sort=hot orders by up_count, sort=unanswered keeps only reply_count 0, bad sort 400s', async () => {
    const st = fresh();
    const a = (await postTopic(st, me)).body as { id: string };
    const b = (await postTopic(st, ren)).body as { id: string };
    await handleBoardVotePost(get('/x'), makeEnv(st), x, b.id);
    st.topics[a.id]!.reply_count = 3;
    const hot = await json(await handleBoardTopicsGet(get('/v1/board/topics?sort=hot'), makeEnv(st), x));
    expect((hot.topics as Array<{ id: string }>)[0]!.id).toBe(b.id);
    expect(hot.sort).toBe('hot');
    const un = await json(await handleBoardTopicsGet(get('/v1/board/topics?sort=unanswered'), makeEnv(st), x));
    expect((un.topics as Array<{ id: string }>).map((r) => r.id)).toEqual([b.id]);
    expect((await handleBoardTopicsGet(get('/v1/board/topics?sort=spicy'), makeEnv(st), x)).status).toBe(400);
    expect((await handleBoardTopicsGet(get('/v1/board/topics?sort=hot&cursor=nope'), makeEnv(st), x)).status).toBe(400);
  });

  it('the first page carries tag counts; a cursor page does not', async () => {
    const st = fresh();
    await postTopic(st, me); await postTopic(st, ren);
    const first = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect(first.counts).toEqual({ all: 2, improvement: 0, bug: 0, talk: 2, update: 0, resolved: 0 });   // W990 resolved
    const later = await json(await handleBoardTopicsGet(get('/v1/board/topics?cursor=5%7Cdeadbeef-0000'), makeEnv(st), x));
    expect(later.counts).toBeUndefined();
  });
});

// ── W914 — THE SPAM GUARD ──────────────────────────────────────────────────
function backdate(st: State, ms: number) {
  // every stored topic / reply / strike moves `ms` into the past — the clock the guard reads is Date.now()
  for (const t of Object.values(st.topics)) { if (t.created_at) t.created_at -= ms; }
  for (const r of Object.values(st.replies)) { if (r.created_at) r.created_at -= ms; }
  for (const k of st.strikes) k.created_at -= ms;
}
async function reply(st: State, who: SessionPayload, topicId: string, text: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const r = await handleBoardReplyPost(post('/x', { body: text }), makeEnv(st), who, topicId, ctx);
  return { status: r.status, body: await json(r) };
}

describe('W914 — spam guard: junk', () => {
  it('helpers: links, emails, phone numbers and nothing-posts are junk; prose is not', () => {
    expect(junkReason('check https://example.com now', 'body')!.code).toBe('LINKS_NOT_ALLOWED');
    expect(junkReason('visit awakened.app for more', 'body')!.code).toBe('LINKS_NOT_ALLOWED');
    expect(junkReason('mail me at richie@example.com please', 'body')!.detail).toMatch(/Emails/);
    expect(junkReason('call 415-555-0199 tonight', 'body')!.detail).toMatch(/Phone/);
    expect(junkReason('aaaaaaaaaa', 'body')).toBeNull();   // letters, long enough
    expect(junkReason('12345678', 'body')!.code).toBe('TOO_SHORT');   // no letters
    expect(junkReason('hi', 'body')!.code).toBe('TOO_SHORT');
    expect(junkReason('floor 45 - 50 - 55 - 60 was rough, e.g. the Warden', 'body')).toBeNull();
    expect(junkReason('Steps doubled after last update', 'title')).toBeNull();
    expect(normText('  Buy NOW!!!  ')).toBe(normText('buy now'));
  });

  it('rejects a link, an email, and a one-word post; a moderator may post a link', async () => {
    const st = fresh();
    expect((await postTopic(st, me, { body: 'see https://spam.example.com' })).body.error).toBe('LINKS_NOT_ALLOWED');
    expect((await postTopic(st, me, { body: 'ping me at a@b.co' })).body.error).toBe('LINKS_NOT_ALLOWED');
    expect((await postTopic(st, me, { body: 'ok' })).body.error).toBe('TOO_SHORT');
    st.mods['u-me'] = 'owner';
    expect((await postTopic(st, me, { body: 'see https://spam.example.com' })).status).toBe(200);
  });
});

describe('W914 — spam guard: caps and cooldowns', () => {
  it('a second topic inside the cooldown is refused with retry_after_ms; after it, three a day is the cap', async () => {
    const st = fresh();
    expect((await postTopic(st, me)).status).toBe(200);
    const second = await postTopic(st, me, { body: 'Another thought entirely, different words.' });
    expect(second.status).toBe(429); expect(second.body.error).toBe('COOLDOWN');
    expect(Number(second.body.retry_after_ms)).toBeGreaterThan(0);
    backdate(st, SPAM.TOPIC_COOLDOWN_MS + 1000);
    expect((await postTopic(st, me, { body: 'Another thought entirely, different words.' })).status).toBe(200);
    backdate(st, SPAM.TOPIC_COOLDOWN_MS + 1000);
    expect((await postTopic(st, me, { body: 'A third thought, still fresh and different.' })).status).toBe(200);
    backdate(st, SPAM.TOPIC_COOLDOWN_MS + 1000);
    const fourth = await postTopic(st, me, { body: 'A fourth thought that should not pass today.' });
    expect(fourth.status).toBe(429); expect(fourth.body.error).toBe('TOO_MANY_TOPICS_TODAY');
    backdate(st, 86400000);
    expect((await postTopic(st, me, { body: 'A fourth thought, but it is tomorrow now.' })).status).toBe(200);
  });

  it('replies: 20 s cooldown, then 5 an hour on one topic, then 30 a day; moderators are exempt', async () => {
    const st = fresh();
    const t = (await postTopic(st, ren)).body as { id: string };
    expect((await reply(st, x, t.id, 'First reply with enough words.')).status).toBe(200);
    const quick = await reply(st, x, t.id, 'Another reply, hot on the heels of the first.');
    expect(quick.status).toBe(429); expect(quick.body.error).toBe('COOLDOWN');
    for (let i = 2; i <= 5; i++) { backdate(st, SPAM.REPLY_COOLDOWN_MS + 1000); expect((await reply(st, x, t.id, `Reply number ${i} on the same topic.`)).status).toBe(200); }
    backdate(st, SPAM.REPLY_COOLDOWN_MS + 1000);
    const flood = await reply(st, x, t.id, 'Reply number six on the same topic.');
    expect(flood.status).toBe(429); expect(flood.body.error).toBe('TOPIC_FLOOD');
    st.mods['u-x'] = 'mod';
    expect((await reply(st, x, t.id, 'A moderator is never throttled here.')).status).toBe(200);
  });
});

describe('W914 — spam guard: repeats and strikes', () => {
  it('the same text again (case, spacing, punctuation aside) is a DUPLICATE', async () => {
    const st = fresh();
    expect((await postTopic(st, me, { body: 'Buy now, hunters!!!' })).status).toBe(200);
    backdate(st, SPAM.TOPIC_COOLDOWN_MS + 1000);
    const dup = await postTopic(st, me, { title: 'Totally new title', body: '  buy   now hunters ' });
    expect(dup.status).toBe(400); expect(dup.body.error).toBe('DUPLICATE');
    const t = (await postTopic(st, ren)).body as { id: string };
    expect((await reply(st, x, t.id, 'Great point, well said.')).status).toBe(200);
    backdate(st, SPAM.REPLY_COOLDOWN_MS + 1000);
    expect((await reply(st, x, t.id, 'GREAT point — well said!')).body.error).toBe('DUPLICATE');
  });

  it('five rejected writes in a day mute the hunter for a day and push the moderators', async () => {
    const st = fresh();
    st.mods['u-ren'] = 'mod';
    for (let i = 1; i <= 4; i++) {
      const r = await postTopic(st, me, { body: 'https://spam.example.com/' + i });
      expect(r.body.error).toBe('LINKS_NOT_ALLOWED');
    }
    expect(st.strikes.length).toBe(4);
    const fifth = await postTopic(st, me, { body: 'https://spam.example.com/5' });
    expect(fifth.status).toBe(403); expect(fifth.body.error).toBe('MUTED'); expect(fifth.body.auto).toBe(true);
    expect(Number(fifth.body.muted_until)).toBeGreaterThan(Date.now());
    expect(st.mutes['u-me']).toBeGreaterThan(Date.now());
    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect((mockNotify.mock.calls[0]![2] as { type: string }).type).toBe('board_spam');
    // muted now — the write gate refuses before the guard even runs
    expect((await postTopic(st, me, { body: 'A perfectly innocent post now.' })).body.error).toBe('MUTED');
  });

  it('two auto-hidden posts in a week mute the author for a week; the report push says so', async () => {
    const st = fresh();
    st.mods['u-ren'] = 'mod';
    const a = (await postTopic(st, x)).body as { id: string };
    backdate(st, SPAM.TOPIC_COOLDOWN_MS + 1000);
    const b = (await postTopic(st, x, { body: 'Another post that will also be reported.' })).body as { id: string };
    const report = (who: SessionPayload, id: string) => handleBoardReportPost(post('/v1/board/report', { kind: 'topic', id, reason: 'spam' }), makeEnv(st), who, ctx);
    for (const who of [me, ren, y]) await report(who, a.id);
    expect(st.topics[a.id]!.hidden_by).toBe('auto');
    expect(st.mutes['u-x']).toBeUndefined();
    mockNotify.mockClear();
    for (const who of [me, ren]) await report(who, b.id);
    const last = await json(await report(y, b.id));
    expect(last.auto_hidden).toBe(true); expect(last.auto_muted).toBe(true);
    expect(st.mutes['u-x']).toBeGreaterThan(Date.now() + 6 * 86400000);
    const lastPush = mockNotify.mock.calls[mockNotify.mock.calls.length - 1]!;
    expect(String((lastPush[2] as { body: string }).body)).toMatch(/muted for a week/);
  });
});

describe('W914 — moderator tools: lock and purge', () => {
  it('only moderators lock; a locked topic refuses hunter replies but not moderators; the list carries locked', async () => {
    const st = fresh();
    const t = (await postTopic(st, ren)).body as { id: string };
    expect((await handleBoardTopicLock(get('/x'), makeEnv(st), x, t.id)).status).toBe(403);
    st.mods['u-me'] = 'owner';
    expect(await json(await handleBoardTopicLock(get('/x'), makeEnv(st), me, t.id))).toMatchObject({ ok: true, locked: true });
    const refused = await reply(st, x, t.id, 'Trying to reply to a locked topic.');
    expect(refused.status).toBe(403); expect(refused.body.error).toBe('TOPIC_LOCKED');
    expect((await reply(st, me, t.id, 'A moderator can still add a closing note.')).status).toBe(200);
    const list = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect((list.topics as Array<{ id: string; locked: boolean }>).find((r) => r.id === t.id)!.locked).toBe(true);
    expect((await json(await handleBoardTopicLock(get('/x'), makeEnv(st), me, t.id))).locked).toBe(false);
    expect((await reply(st, x, t.id, 'Open again, replying works.')).status).toBe(200);
  });

  it('purge soft-deletes a hunter\'s last 24 h (topics + replies), recounts, and is moderator-only', async () => {
    const st = fresh();
    const host = (await postTopic(st, ren)).body as { id: string };
    const spam = (await postTopic(st, x, { body: 'A topic that is about to be purged.' })).body as { id: string };
    expect((await reply(st, x, host.id, 'A reply that is about to be purged.')).status).toBe(200);
    expect(st.topics[host.id]!.reply_count).toBe(1);
    expect((await handleBoardPurgePost(post('/v1/board/purge', { user_id: 'u-x' }), makeEnv(st), x)).status).toBe(403);
    st.mods['u-me'] = 'owner';
    expect((await json(await handleBoardPurgePost(post('/v1/board/purge', { user_id: 'u-me' }), makeEnv(st), me))).error).toBe('SELF_PURGE');
    expect((await json(await handleBoardPurgePost(post('/v1/board/purge', { user_id: 'u-x', hours: 999 }), makeEnv(st), me))).error).toBe('INVALID_HOURS');
    const out = await json(await handleBoardPurgePost(post('/v1/board/purge', { user_id: 'u-x' }), makeEnv(st), me));
    expect(out).toMatchObject({ ok: true, topics: 1, replies: 1 });
    expect(st.topics[spam.id]!.deleted_at).not.toBeNull();
    expect(st.topics[host.id]!.reply_count).toBe(0);
    st.mods['u-ren'] = 'mod';
    expect((await json(await handleBoardPurgePost(post('/v1/board/purge', { user_id: 'u-ren' }), makeEnv(st), me))).error).toBe('CANNOT_PURGE_MODERATOR');
  });

  it('the list tells the client the spam knobs', async () => {
    const st = fresh();
    const res = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect((res.me as { limits: Record<string, number> }).limits).toEqual({
      topics_per_day: 3, topic_cooldown_ms: 600000, replies_per_day: 30, reply_cooldown_ms: 20000, replies_per_topic_per_hour: 5, body_min: 8,
    });
  });
});

describe('W914 — prose profanity is word-aware', () => {
  it('ordinary words that merely contain a root pass; slurs, compounds, leet and spaced-out forms fail', () => {
    for (const ok of ['second try', 'connect the boss', 'a Japan trip', 'raccoon', 'grape juice', 'ashtray', 'pistol', 'analysis', 'the economy', 'icon', 'therapeutic', 'class pass', 'Lancashire', 'Count me in for this one.']) {
      expect(textIsClean(ok), ok).toBe(true);
    }
    for (const bad of ['fucking hell', 'bullshit', 'you cunt', 'Sh1t', 'F4ggot', 'f u c k', 'raped', 'raping', 'dumb retard', 'go to hell asshole']) {
      expect(textIsClean(bad), bad).toBe(false);
    }
  });
});

// ── W921 — GET /v1/community/unseen (the Community tab badge) ─────────────
describe('W921 · community unseen counts', () => {
  const unseen = (env: Env, who: SessionPayload, since?: number) =>
    handleCommunityUnseenGet(new Request('https://x/v1/community/unseen' + (since !== undefined ? '?since=' + since : '')), env, who);
  const T0 = Date.now() - 60_000;   // real clock — the handler clamps `since` to the last 30 days

  it('counts other hunters\' new topics, replies to MY topics and likes on MY feats — never my own writes', async () => {
    const st = fresh(); const env = makeEnv(st);
    st.topics['t-mine'] = { author_id: 'u-me', hidden_at: null, deleted_at: null, reply_count: 2, last_activity_at: T0 + 50, created_at: T0 + 10 };
    st.topics['t-ren'] = { author_id: 'u-ren', hidden_at: null, deleted_at: null, reply_count: 0, last_activity_at: T0 + 20, created_at: T0 + 20 };
    st.topics['t-old'] = { author_id: 'u-ren', hidden_at: null, deleted_at: null, reply_count: 0, last_activity_at: T0 - 5, created_at: T0 - 5 };
    st.topics['t-hidden'] = { author_id: 'u-x', hidden_at: T0 + 30, deleted_at: null, reply_count: 0, last_activity_at: T0 + 30, created_at: T0 + 30 };
    st.topics['t-sim'] = { author_id: 'u-sim', hidden_at: null, deleted_at: null, reply_count: 0, last_activity_at: T0 + 40, created_at: T0 + 40 };
    st.replies['r-ren'] = { topic_id: 't-mine', deleted_at: null, author_id: 'u-ren', created_at: T0 + 50 };
    st.replies['r-me'] = { topic_id: 't-mine', deleted_at: null, author_id: 'u-me', created_at: T0 + 60 };
    st.replies['r-elsewhere'] = { topic_id: 't-ren', deleted_at: null, author_id: 'u-x', created_at: T0 + 70 };
    st.feedLikes.push({ owner: 'u-me', liker: 'u-ren', at: T0 + 80 }, { owner: 'u-me', liker: 'u-x', at: T0 + 90 }, { owner: 'u-me', liker: 'u-me', at: T0 + 95 }, { owner: 'u-ren', liker: 'u-me', at: T0 + 99 });
    const res = await unseen(env, me, T0);
    expect(res.status).toBe(200);
    const body = await res.json() as { board: { topics: number; replies: number }; likes: number; total: number; since: number };
    expect(body.board).toEqual({ topics: 1, replies: 1 });   // t-ren only; r-ren only
    expect(body.likes).toBe(2);
    expect(body.total).toBe(4);
    expect(body.since).toBe(T0);
  });

  it('a blocked hunter\'s topics and replies do not count', async () => {
    const st = fresh(); const env = makeEnv(st);
    st.blocks.add('u-me|u-ren');
    st.topics['t-mine'] = { author_id: 'u-me', hidden_at: null, deleted_at: null, reply_count: 1, last_activity_at: T0 + 50, created_at: T0 + 10 };
    st.topics['t-ren'] = { author_id: 'u-ren', hidden_at: null, deleted_at: null, reply_count: 0, last_activity_at: T0 + 20, created_at: T0 + 20 };
    st.replies['r-ren'] = { topic_id: 't-mine', deleted_at: null, author_id: 'u-ren', created_at: T0 + 50 };
    const body = await (await unseen(env, me, T0)).json() as { board: { topics: number; replies: number }; total: number };
    expect(body.board).toEqual({ topics: 0, replies: 0 });
    expect(body.total).toBe(0);
  });

  it('since defaults to 3 days back, is clamped to 30 days and never runs ahead of now; the read is rate limited', async () => {
    const st = fresh(); const env = makeEnv(st);
    const now = Date.now();
    const dflt = await (await unseen(env, me)).json() as { since: number };
    expect(now - dflt.since).toBeGreaterThanOrEqual(UNSEEN_DEFAULT_MS - 50);
    expect(now - dflt.since).toBeLessThan(UNSEEN_DEFAULT_MS + 5000);
    const old = await (await unseen(env, me, 1)).json() as { since: number };
    expect(now - old.since).toBeLessThan(UNSEEN_MAX_MS + 5000);
    const future = await (await unseen(env, me, now + 999_999)).json() as { since: number };
    expect(future.since).toBeLessThanOrEqual(Date.now());
    const limited = makeEnv(st, true);
    (limited as unknown as { RL_BOARD_READ: { limit: () => Promise<{ success: boolean }> } }).RL_BOARD_READ = { limit: async () => ({ success: false }) };
    expect((await unseen(limited, me, T0)).status).toBe(429);
  });
});

// ── W929 — FORUM THREAD v4: reply votes, nesting, own edit/delete, follows ──
describe('W929 · thread v4', () => {
  const T0 = Date.now() - 60_000;
  function withTopic(st: State) {
    st.topics['aaaaaaaa-0001'] = { author_id: 'u-ren', hidden_at: null, deleted_at: null, reply_count: 1, last_activity_at: T0, created_at: T0, title: 'App Ideas', body: 'B' };
    st.replies['bbbbbbbb-0001'] = { topic_id: 'aaaaaaaa-0001', deleted_at: null, author_id: 'u-x', created_at: T0 + 1, body: 'top-level' };
    st.replies['bbbbbbbb-0002'] = { topic_id: 'aaaaaaaa-0001', deleted_at: null, author_id: 'u-y', created_at: T0 + 2, body: 'a sub reply', parent_reply_id: 'bbbbbbbb-0001' };
  }
  const post = (env: Env, who: SessionPayload, body: Record<string, unknown>) =>
    handleBoardReplyPost(new Request('https://x/v1/board/topics/aaaaaaaa-0001/replies', { method: 'POST', body: JSON.stringify(body) }), env, who, 'aaaaaaaa-0001');

  it('a reply may answer a top-level reply of the same topic; never a sub-reply, never another topic', async () => {
    const st = fresh(); const env = makeEnv(st); withTopic(st);
    const okRes = await post(env, me, { body: 'answering the top-level reply here', parent_reply_id: 'bbbbbbbb-0001' });
    expect(okRes.status).toBe(200);
    expect((await okRes.json() as { parent_reply_id: string }).parent_reply_id).toBe('bbbbbbbb-0001');
    const bad = await post(env, me, { body: 'answering a sub reply is one level too deep', parent_reply_id: 'bbbbbbbb-0002' });
    expect((await bad.json() as { error: string }).error).toBe('BAD_PARENT');
    st.replies['bbbbbbbb-0003'] = { topic_id: 'aaaaaaaa-0002', deleted_at: null, author_id: 'u-x', created_at: T0, body: 'elsewhere' };
    const wrong = await post(env, me, { body: 'answering a reply from another topic', parent_reply_id: 'bbbbbbbb-0003' });
    expect((await wrong.json() as { error: string }).error).toBe('BAD_PARENT');
  });

  it('a reply follows the topic for the replier and pushes every other follower (never the replier)', async () => {
    const st = fresh(); const env = makeEnv(st); withTopic(st);
    st.follows.add('aaaaaaaa-0001|u-ren'); st.follows.add('aaaaaaaa-0001|u-x');
    mockNotify.mockClear();
    const res = await post(env, me, { body: 'a fresh reply that should reach the followers' });
    expect(res.status).toBe(200);
    expect(st.follows.has('aaaaaaaa-0001|u-me')).toBe(true);
    const pushed = mockNotify.mock.calls.filter((c) => (c[2] as { type: string }).type === 'board_reply').map((c) => c[1]);
    expect(pushed.sort()).toEqual(['u-ren', 'u-x']);
    expect((mockNotify.mock.calls.find((c) => c[1] === 'u-ren')![2] as unknown as { title: string; data: { topicId: string } }).data.topicId).toBe('aaaaaaaa-0001');
  });

  it('a reply upvote toggles and recounts', async () => {
    const st = fresh(); const env = makeEnv(st); withTopic(st);
    const on = await handleBoardReplyVotePost(new Request('https://x', { method: 'POST' }), env, me, 'bbbbbbbb-0001');
    expect(await on.json()).toMatchObject({ ok: true, voted: true, up_count: 1 });
    const off = await handleBoardReplyVotePost(new Request('https://x', { method: 'POST' }), env, me, 'bbbbbbbb-0001');
    expect(await off.json()).toMatchObject({ ok: true, voted: false, up_count: 0 });
  });

  it('only the author edits or deletes their reply; a moderator may still delete', async () => {
    const st = fresh(); const env = makeEnv(st); withTopic(st);
    const editReq = (body: string) => new Request('https://x', { method: 'POST', body: JSON.stringify({ body }) });
    const stranger = await handleBoardReplyEdit(editReq('trying to edit someone else'), env, me, 'bbbbbbbb-0001');
    expect((await stranger.json() as { error: string }).error).toBe('NOT_ALLOWED');
    const own = await handleBoardReplyEdit(editReq('the author fixes a typo here'), env, x, 'bbbbbbbb-0001');
    expect(own.status).toBe(200);
    expect(st.replies['bbbbbbbb-0001'].body).toBe('the author fixes a typo here');
    expect(st.replies['bbbbbbbb-0001'].edited_at).toBeTruthy();
    const delStranger = await handleBoardReplyDelete(new Request('https://x', { method: 'POST' }), env, me, 'bbbbbbbb-0002');
    expect((await delStranger.json() as { error: string }).error).toBe('NOT_ALLOWED');
    const delOwn = await handleBoardReplyDelete(new Request('https://x', { method: 'POST' }), env, y, 'bbbbbbbb-0002');
    expect(delOwn.status).toBe(200);
    st.mods['u-ren'] = 'mod';
    const delMod = await handleBoardReplyDelete(new Request('https://x', { method: 'POST' }), env, ren, 'bbbbbbbb-0001');
    expect(delMod.status).toBe(200);
  });

  it('W1001 · the author edits their topic (title + body); a stranger may not; a moderator may; it wears EDITED', async () => {
    const st = fresh(); const env = makeEnv(st); withTopic(st);
    const editReq = (title: string, body: string) => new Request('https://x', { method: 'POST', body: JSON.stringify({ title, body }) });
    const stranger = await handleBoardTopicEdit(editReq('Not mine', 'trying to edit someone else'), env, me, 'aaaaaaaa-0001');
    expect((await stranger.json() as { error: string }).error).toBe('NOT_ALLOWED');
    expect(st.topics['aaaaaaaa-0001'].title).toBe('App Ideas');
    const own = await handleBoardTopicEdit(editReq('App Ideas, revised', 'the author fixes the wording'), env, ren, 'aaaaaaaa-0001');
    expect(own.status).toBe(200);
    expect(st.topics['aaaaaaaa-0001'].title).toBe('App Ideas, revised');
    expect(st.topics['aaaaaaaa-0001'].body).toBe('the author fixes the wording');
    expect(st.topics['aaaaaaaa-0001'].edited_at).toBeTruthy();
    const empty = await handleBoardTopicEdit(editReq('', 'no title'), env, ren, 'aaaaaaaa-0001');
    expect((await empty.json() as { error: string }).error).toBe('MISSING_TITLE');
    st.mods['u-me'] = 'mod';
    const mod = await handleBoardTopicEdit(editReq('A moderator tidies it', 'moderators may edit any topic'), env, me, 'aaaaaaaa-0001');
    expect(mod.status).toBe(200);
    expect(st.topics['aaaaaaaa-0001'].title).toBe('A moderator tidies it');
    const missing = await handleBoardTopicEdit(editReq('x', 'a topic that does not exist'), env, ren, 'aaaaaaaa-9999');
    expect(missing.status).toBe(404);
  });

  it('the bell toggles a follow', async () => {
    const st = fresh(); const env = makeEnv(st); withTopic(st);
    const on = await handleBoardFollowPost(new Request('https://x', { method: 'POST' }), env, me, 'aaaaaaaa-0001');
    expect(await on.json()).toMatchObject({ ok: true, following: true });
    const off = await handleBoardFollowPost(new Request('https://x', { method: 'POST' }), env, me, 'aaaaaaaa-0001');
    expect(await off.json()).toMatchObject({ ok: true, following: false });
  });
});

describe('W973 · Updates — the developers\' weekly voice', () => {
  it('only the owner or a moderator opens an update; anyone else is refused', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner'; st.mods['u-ren'] = 'mod';
    const guake = await postTopic(st, x, { tag: 'update', title: 'Week of Sep 21', body: 'Not official.' });
    expect(guake.status).toBe(403);
    expect(guake.body.code ?? guake.body.error).toBeTruthy();
    expect(Object.keys(st.topics)).toHaveLength(0);
    expect((await postTopic(st, me, { tag: 'update', title: 'Week of Sep 21', body: 'Your vows are yours now.' })).status).toBe(200);
    expect((await postTopic(st, ren, { tag: 'update', title: 'Week of Sep 28', body: 'More news.' })).status).toBe(200);
  });

  it('it is stored as talk + kind update, and a new update pins itself and unpins the last', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    const a = await postTopic(st, me, { tag: 'update', title: 'Week of Sep 21', body: 'First.' });
    const first = st.topics[a.body.id as string];
    expect(first.kind).toBe('update');
    expect(first.pinned_at).not.toBeNull();
    const insert = st.calls.find((c) => /INSERT INTO board_topics/.test(c.sql))!;
    expect(insert.binds[2]).toBe('talk');   // the 0055 CHECK never sees 'update'
    const b = await postTopic(st, me, { tag: 'update', title: 'Week of Sep 28', body: 'Second.' });
    expect(st.topics[a.body.id as string].pinned_at).toBeNull();
    expect(st.topics[b.body.id as string].pinned_at).not.toBeNull();
    // An ordinary topic never pins and has no kind.
    const t = await postTopic(st, x);
    expect(st.topics[t.body.id as string].pinned_at).toBeNull();
    expect(st.topics[t.body.id as string].kind).toBeNull();
  });

  it('the list filter accepts update and the wire tag maps from kind', async () => {
    const st = fresh();
    const r = await handleBoardTopicsGet(get('/v1/board/topics?tag=update'), makeEnv(st), me);
    expect(r.status).toBe(200);
    const q = st.calls.find((c) => /FROM board_topics x/.test(c.sql))!;
    expect(q.sql).toContain("CASE WHEN x.kind = 'update' THEN 'update' ELSE x.tag END");
    expect((await json(r)).counts).toMatchObject({ update: 0 });
  });

  // W1043 — ALL carries one update; the rest stay on the UPDATES rail.
  it('ALL lists only the newest update; UPDATES lists every one; the counts say the same', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    const a = await postTopic(st, me, { tag: 'update', title: 'Week of Sep 24', body: 'First.' });
    const b = await postTopic(st, me, { tag: 'update', title: 'Week of Oct 5', body: 'Second.' });
    const c = await postTopic(st, me, { tag: 'update', title: 'Week of Oct 12', body: 'Third.' });
    const t = await postTopic(st, ren);
    const [ia, ib, ic, it_] = [a, b, c, t].map((r) => r.body.id as string);
    st.topics[ia].created_at = 1000; st.topics[ib].created_at = 2000; st.topics[ic].created_at = 3000;
    const ids = (o: Record<string, unknown>) => (o.topics as Array<{ id: string; tag: string }>).map((r) => r.id).sort();

    for (const sort of ['latest', 'hot', 'unanswered']) {
      const all = await json(await handleBoardTopicsGet(get('/v1/board/topics?sort=' + sort), makeEnv(st), x));
      expect(ids(all), sort).toEqual([ic, it_].sort());
      expect(all.counts, sort).toMatchObject({ all: 2, update: 3, talk: 1 });
    }
    const upd = await json(await handleBoardTopicsGet(get('/v1/board/topics?tag=update'), makeEnv(st), x));
    expect(ids(upd)).toEqual([ia, ib, ic].sort());
    expect(upd.counts).toMatchObject({ all: 2, update: 3 });
    expect((upd.topics as Array<{ tag: string }>).every((r) => r.tag === 'update')).toBe(true);
  });

  // W1086 — an update holds a whole changelog; a talk topic keeps the 1,000 cap, and an edit follows the topic's kind.
  it('W1086 — an update keeps up to 10,000 characters; a talk topic is clamped at 1,000; edits follow the kind', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    const long = ('Weekly step bosses. '.repeat(300)).trim();   // 5,999 characters (clampText trims)
    const upd = await postTopic(st, me, { tag: 'update', title: 'Week of Oct 23', body: long });
    expect(upd.status).toBe(200);
    expect((st.topics[upd.body.id as string]!.body as string).length).toBe(long.length);
    const talk = await postTopic(st, me, { tag: 'talk', title: 'A long talk', body: long });
    expect(talk.status).toBe(200);
    expect((st.topics[talk.body.id as string]!.body as string).length).toBe(BODY_MAX);
    const over = await postTopic(st, me, { tag: 'update', title: 'Week of Oct 30', body: 'x'.repeat(UPDATE_BODY_MAX + 5) });
    expect((st.topics[over.body.id as string]!.body as string).length).toBe(UPDATE_BODY_MAX);
    const editUpd = await handleBoardTopicEdit(post('/v1/board/topics/x/edit', { title: 'Week of Oct 23', body: long + ' More.' }), makeEnv(st), me, upd.body.id as string);
    expect(editUpd.status).toBe(200);
    const updWrite = st.calls.filter((c) => /UPDATE board_topics SET title = \?, body = \?/.test(c.sql)).pop()!;
    expect((updWrite.binds[1] as string).length).toBe(long.length + 6);
    const editTalk = await handleBoardTopicEdit(post('/v1/board/topics/x/edit', { title: 'A long talk', body: long }), makeEnv(st), me, talk.body.id as string);
    expect(editTalk.status).toBe(200);
    const talkWrite = st.calls.filter((c) => /UPDATE board_topics SET title = \?, body = \?/.test(c.sql)).pop()!;
    expect((talkWrite.binds[1] as string).length).toBe(BODY_MAX);
  });

  it('an older update that someone pins by hand still stays off ALL', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    const a = await postTopic(st, me, { tag: 'update', title: 'Week of Sep 24', body: 'First.' });
    const b = await postTopic(st, me, { tag: 'update', title: 'Week of Oct 12', body: 'Second.' });
    const [ia, ib] = [a, b].map((r) => r.body.id as string);
    st.topics[ia].created_at = 1000; st.topics[ib].created_at = 2000;
    st.topics[ia].pinned_at = 5000;
    const all = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect((all.topics as Array<{ id: string }>).map((r) => r.id)).toEqual([ib]);
  });

  it('when the newest update is hidden or deleted, the one before it takes its place on ALL (for moderators too)', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    const a = await postTopic(st, me, { tag: 'update', title: 'Week of Sep 24', body: 'First.' });
    const b = await postTopic(st, me, { tag: 'update', title: 'Week of Oct 12', body: 'Second.' });
    const [ia, ib] = [a, b].map((r) => r.body.id as string);
    st.topics[ia].created_at = 1000; st.topics[ib].created_at = 2000;
    st.topics[ib].hidden_at = Date.now();
    const hunter = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect((hunter.topics as Array<{ id: string }>).map((r) => r.id)).toEqual([ia]);
    expect(hunter.counts).toMatchObject({ all: 1, update: 1 });
    // A moderator still sees the hidden one on UPDATES, and the same single update on ALL.
    const mod = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), me));
    expect((mod.topics as Array<{ id: string }>).map((r) => r.id)).toEqual([ia]);
    expect(mod.counts).toMatchObject({ all: 1, update: 2 });
    st.topics[ib].hidden_at = null; st.topics[ib].deleted_at = Date.now();
    const gone = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), x));
    expect((gone.topics as Array<{ id: string }>).map((r) => r.id)).toEqual([ia]);
  });

  it('the rule is sent as the last bind of the list filter: on for ALL, off for a tag rail and RESOLVED', async () => {
    const flag = async (qs: string) => {
      const st = fresh();
      await handleBoardTopicsGet(get('/v1/board/topics' + qs), makeEnv(st), x);
      const q = st.calls.find((c) => /FROM board_topics x/.test(c.sql) && /x\.pinned_at IS NOT NULL/.test(c.sql))!;
      expect(q.sql).toContain("COALESCE(x.kind, '') != 'update' OR x.id = (SELECT n.id FROM board_topics n");
      return q.binds[6];
    };
    expect(await flag('')).toBe(1);
    expect(await flag('?sort=hot')).toBe(1);
    expect(await flag('?tag=update')).toBe(0);
    expect(await flag('?tag=talk')).toBe(0);
    expect(await flag('?state=resolved')).toBe(0);
  });

  it('unseen names the newest visible update so the app can keep a dot until it is opened', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    const none = await json(await handleCommunityUnseenGet(get('/v1/community/unseen'), makeEnv(st), x));
    expect(none.update).toBeNull();
    const a = await postTopic(st, me, { tag: 'update', title: 'Week of Sep 21', body: 'First.' });
    const u = await json(await handleCommunityUnseenGet(get('/v1/community/unseen'), makeEnv(st), x));
    expect((u.update as { id: string }).id).toBe(a.body.id);
    expect((u.update as { title: string }).title).toBe('Week of Sep 21');   // W986 — the briefing names it
    st.topics[a.body.id as string].hidden_at = Date.now();
    const hidden = await json(await handleCommunityUnseenGet(get('/v1/community/unseen'), makeEnv(st), x));
    expect(hidden.update).toBeNull();
  });
});

// ── W1075 — reports: a daily ceiling, week-old accounts only for the automatic hide, one push an hour ──
describe('W1075 · reports', () => {
  it('the 11th report in a day is refused', async () => {
    const st = fresh();
    for (let i = 0; i < 10; i++) st.reports.add(`topic|t${i}|u-x`);
    const t = await postTopic(st, me); const id = t.body.id as string;
    const res = await handleBoardReportPost(post('/v1/board/report', { kind: 'topic', id, reason: 'spam' }), makeEnv(st), x, ctx);
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: string }).error).toBe('TOO_MANY_REPORTS');
  });

  it('three reports from accounts made this week do not hide a post; the moderators still hear of it', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner';
    st.userAge = { 'u-x': Date.now(), 'u-y': Date.now(), 'u-ren': Date.now() };
    const t = await postTopic(st, me); const id = t.body.id as string;
    const report = (who: SessionPayload) => handleBoardReportPost(post('/v1/board/report', { kind: 'topic', id, reason: 'spam' }), makeEnv(st), who, ctx);
    await report(x); await report(y);
    const b = await json(await report(ren));
    expect(b.reports).toBe(3);
    expect(b.auto_hidden).toBe(false);
    expect(st.topics[id].hidden_at).toBeNull();
    expect(mockNotify).toHaveBeenCalled();   // the first report rang the owner
  });

  it('a second report on the same post inside the hour rings nobody; the one that hides it does', async () => {
    const st = fresh(); st.mods['u-me'] = 'owner'; st.mods['u-ren'] = 'mod';   // the hide's push goes to the mod who is not the reporter
    const t = await postTopic(st, x); const id = t.body.id as string;
    const report = (who: SessionPayload) => handleBoardReportPost(post('/v1/board/report', { kind: 'topic', id, reason: 'spam' }), makeEnv(st), who, ctx);
    await report(y);
    const afterFirst = mockNotify.mock.calls.length;
    expect(afterFirst).toBeGreaterThan(0);
    await report(ren);
    expect(mockNotify.mock.calls.length).toBe(afterFirst);   // coalesced
    const b = await json(await report(me));
    expect(b.auto_hidden).toBe(true);
    expect(mockNotify.mock.calls.length).toBeGreaterThan(afterFirst);   // the hide is news
  });
});

describe('W1462 · the ALL rail keeps a week', () => {
  const DAY = 86_400_000;
  it('a topic quiet for over a week leaves ALL but stays on its tag rail; pinned ones stay; the counts agree', async () => {
    const st = fresh();
    const old = (await postTopic(st, x, { tag: 'talk' })).body as { id: string };
    st.topics[old.id]!.last_activity_at = Date.now() - (ALL_RAIL_DAYS * DAY + 60_000);
    const pinnedOld = (await postTopic(st, ren, { tag: 'talk' })).body as { id: string };
    st.topics[pinnedOld.id]!.last_activity_at = Date.now() - 30 * DAY;
    st.topics[pinnedOld.id]!.pinned_at = Date.now() - 30 * DAY;
    const recent = (await postTopic(st, me, { tag: 'talk' })).body as { id: string };
    st.topics[recent.id]!.last_activity_at = Date.now() - (ALL_RAIL_DAYS * DAY - 60_000);

    const all = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), y));
    const allIds = (all.topics as Array<{ id: string }>).map((r) => r.id);
    expect(allIds).toContain(recent.id);
    expect(allIds).toContain(pinnedOld.id);
    expect(allIds).not.toContain(old.id);
    expect(all.counts).toMatchObject({ all: 2, talk: 3 });

    const talk = await json(await handleBoardTopicsGet(get('/v1/board/topics?tag=talk'), makeEnv(st), y));
    expect((talk.topics as Array<{ id: string }>).map((r) => r.id)).toEqual(expect.arrayContaining([old.id, recent.id, pinnedOld.id]));
  });

  it('a reply brings a quiet topic back to ALL', async () => {
    const st = fresh();
    const old = (await postTopic(st, x, { tag: 'talk' })).body as { id: string };
    st.topics[old.id]!.last_activity_at = Date.now() - 20 * DAY;
    const before = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), y));
    expect((before.topics as Array<{ id: string }>).map((r) => r.id)).not.toContain(old.id);
    st.topics[old.id]!.last_activity_at = Date.now();   // what a reply writes (UPDATE ... last_activity_at = now)
    const after = await json(await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), y));
    expect((after.topics as Array<{ id: string }>).map((r) => r.id)).toContain(old.id);
  });

  it('the cutoff rides in the SQL as a whole number, not a bind', async () => {
    const st = fresh();
    await postTopic(st, x);
    await handleBoardTopicsGet(get('/v1/board/topics'), makeEnv(st), y);
    const listSql = st.calls.find((c) => /FROM board_topics x/.test(c.sql))!.sql;
    const m = /x\.last_activity_at >= (\d+)\)/.exec(listSql);
    expect(m).not.toBeNull();
    expect(Math.abs(Number(m![1]) - (Date.now() - ALL_RAIL_DAYS * DAY))).toBeLessThan(5_000);
  });
});
