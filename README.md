# GitHub PR Review Quality Exporter

Collects pull request review activity, classifies review quality, and exposes
Prometheus metrics for Grafana dashboards focused on:

- Silent approvals
- Substantive comment coverage
- Inline comment density
- Time-to-first comment latency

## Features

- Multiple repositories: `REPOS="org/repo1,org/repo2"`
- Rolling window: `WINDOW_DAYS` (default 30)
- Large PR threshold: `LARGE_PR_LOC` (default 300)
- Periodic refresh: `REFRESH_INTERVAL_SECONDS` (default 900)
- Silent approval detection:
  - Review state APPROVED
  - Body empty/trivial
  - No inline comments by reviewer
  - Reviewer has not posted a substantive prior comment on the PR
- Substantive comment scoring (0–3) with heuristic keywords, length, rationale patterns.

## Metrics (All are Gauges recomputed each refresh)

| Metric | Description |
|--------|-------------|
| vcs_review_prs_total{repo} | PRs in window |
| vcs_review_prs_with_any_comment_total{repo} | PRs with at least one comment/review inline |
| vcs_review_prs_with_substantive_comment_total{repo} | PRs with ≥1 substantive comment/review |
| vcs_review_approvals_total{repo} | Total approvals |
| vcs_review_silent_approvals_total{repo} | Approvals classified silent |
| vcs_review_large_pr_approvals_total{repo,size_bucket} | Approvals on large/small PRs |
| vcs_review_large_pr_silent_approvals_total{repo,size_bucket} | Silent approvals on large PRs |
| vcs_review_inline_comments_total{repo} | Inline diff comments |
| vcs_review_substantive_inline_comments_total{repo} | Inline diff comments substantive |
| vcs_review_loc_changed_sum{repo} | Sum changed LOC in window |
| vcs_review_first_comment_latency_seconds_mean{repo} | Mean latency to first comment |
| vcs_review_first_comment_latency_seconds_p50{repo} | Median latency |
| vcs_review_first_comment_latency_seconds_p95{repo} | 95th percentile latency |
| vcs_review_inline_comment_density_per_1k_loc{repo} | Inline comments per 1K LOC |
| vcs_review_reviewer_silent_approval_ratio{repo,reviewer} | Reviewer silent approvals ratio |
| vcs_review_reviewer_approvals_total{repo,reviewer} | Approvals by reviewer |
| vcs_review_reviewer_silent_approvals_total{repo,reviewer} | Silent approvals by reviewer |
| vcs_review_reviewer_substantive_comments_total{repo,reviewer} | Substantive comments/reviews |
| vcs_review_collection_timestamp_seconds | Epoch time of last refresh |

You may create Prometheus recording rules for ratios:

```
vcs_review_silent_approval_ratio = sum(vcs_review_silent_approvals_total) / clamp_min(sum(vcs_review_approvals_total), 1)
vcs_review_prs_with_any_comment_ratio = sum(vcs_review_prs_with_any_comment_total) / clamp_min(sum(vcs_review_prs_total), 1)
vcs_review_large_pr_silent_approval_ratio = sum(vcs_review_large_pr_silent_approvals_total{size_bucket=">300"}) / clamp_min(sum(vcs_review_large_pr_approvals_total{size_bucket=">300"}), 1)
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| GITHUB_TOKEN | (required) | GitHub PAT with `repo` scope (or org-level as needed) |
| REPOS | (required) | Comma-separated list: `org/repo,org/another` |
| WINDOW_DAYS | 30 | Rolling time window to look back |
| LARGE_PR_LOC | 300 | LOC threshold for "large" PRs |
| REFRESH_INTERVAL_SECONDS | 900 | Auto refresh cadence |
| PORT | 8080 | HTTP server port |
| LOG_LEVEL | info | one of: debug, info, warn, error |

## Running

```bash
bun install
export GITHUB_TOKEN=ghp_your_token_here
export REPOS="myorg/core-service,myorg/payment-service"
bun run start
```

Prometheus scrape config:

```yaml
- job_name: pr_review_quality
  scrape_interval: 2m
  static_configs:
    - targets: ['exporter-host:8080']
```

## Deployment & Dashboards

For Docker Compose setup, Grafana panel suggestions, recording rules, and
security notes, see [docs/OPERATIONS.md](docs/OPERATIONS.md).

## License

Internal use. Adapt as needed.
