# Spec: D1 Schema — deploy_sites and daily_stats Tables

**Task:** 4.4
**Capabilities:** deploy-sites-table, daily-stats-table

---

## Requirements

### deploy_sites table

1. Create a `deploy_sites` table with columns:
   - `agent_token TEXT NOT NULL` — FK to agent_configs.token
   - `hostname TEXT NOT NULL` — e.g. `"www.sarahjohnson.com"`
   - `path TEXT NOT NULL DEFAULT '/'` — e.g. `"/market-reports"`
   - `widget_version TEXT DEFAULT 'unknown'`
   - `first_seen_at TEXT DEFAULT (datetime('now'))`
   - `last_seen_at TEXT DEFAULT (datetime('now'))`
   - `load_count INTEGER DEFAULT 1`
   - `PRIMARY KEY (agent_token, hostname, path)`
2. Create index `idx_deploy_sites_hostname` on `hostname` column.
3. Each beacon UPSERT updates `widget_version`, `last_seen_at`, and increments `load_count`.

### daily_stats table

4. Create a `daily_stats` table with columns:
   - `agent_token TEXT NOT NULL`
   - `date TEXT NOT NULL` — format `"YYYY-MM-DD"`
   - `leads_queued INTEGER DEFAULT 0`
   - `leads_delivered INTEGER DEFAULT 0`
   - `leads_failed INTEGER DEFAULT 0`
   - `leads_duplicated INTEGER DEFAULT 0`
   - `leads_rate_limited INTEGER DEFAULT 0`
   - `avg_latency_ms REAL DEFAULT 0`
   - `widget_loads INTEGER DEFAULT 0`
   - `destination_type TEXT DEFAULT 'unknown'`
   - `updated_at TEXT DEFAULT (datetime('now'))`
   - `PRIMARY KEY (agent_token, date)`
5. Create index `idx_daily_stats_date` on `date` column.

## Acceptance Criteria

- [ ] `schema.sql` includes both CREATE TABLE statements with IF NOT EXISTS
- [ ] Both indexes are created
- [ ] Tables can be created on a D1 database with existing agent_configs table
- [ ] UPSERT pattern works for deploy_sites (ON CONFLICT DO UPDATE)
- [ ] UPSERT pattern works for daily_stats (ON CONFLICT DO UPDATE)
