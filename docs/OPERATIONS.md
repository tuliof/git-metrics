# Operations: Deployment, Dashboards & Tuning

## Quick Start with Docker Compose (Exporter + Prometheus + Grafana)

1. Copy `.env.example` to `.env` and fill in `GITHUB_TOKEN` and `REPOS`.
2. Run:

   ```bash
   docker compose up -d --build
   ```

3. Access:
   - Exporter metrics: <http://localhost:8080/metrics>
   - Prometheus UI: <http://localhost:9090>
   - Grafana: <http://localhost:3000> (default creds admin / admin)
4. Imported dashboard: “PR Review Quality” should appear automatically.

### File Overview

- `.env.example` – environment variable template.
- `docker-compose.yml` – services: exporter, prometheus, grafana.
- `prometheus/prometheus.yml` – scrape config + (optional) recording rules placeholder.
- `grafana/provisioning/datasources/datasource.yml` – auto-add Prometheus datasource.
- `grafana/provisioning/dashboards/dashboard.yml` – points to JSON dashboards.
- `grafana/provisioning/dashboards/pr_review_dashboard.json` – starter dashboard.

### Customization

- Adjust `WINDOW_DAYS` if you need a larger historical view (note: wider window increases API cost).
- For multiple repos: set `REPOS="org/service-a,org/service-b,org/service-c"`.
- To reduce rate-limit pressure on GitHub, increase `REFRESH_INTERVAL_SECONDS`.

### Adding Recording Rules

Put additional rules inside `prometheus/prometheus.yml` under `rule_files:`,
referencing a `rules.yml`. Example silent approval ratio:

```
vcs_review_silent_approval_ratio = sum(vcs_review_silent_approvals_total) / clamp_min(sum(vcs_review_approvals_total), 1)
```

See `src/example-recording-rules.txt` for a ready-to-use starter.

## Grafana Panel Suggestions

1. **Stat: Silent Approval Ratio**
   - Query: `sum(vcs_review_silent_approvals_total) / clamp_min(sum(vcs_review_approvals_total),1)`

2. **Time Series: Silent Approval Ratio Over Time**
   - Use recording rule or instant metric on wide time range.

3. **Bar: Reviewer Silent Approval Ratio**
   - Query: `vcs_review_reviewer_silent_approval_ratio`

4. **Table: Large PR Silent Approvals**
   - Query: `vcs_review_large_pr_silent_approvals_total{size_bucket=">300"}`

5. **Histogram Approx (Latency Percentiles)**
   - Show p50/p95 metrics.

6. **Density Panel**
   - Inline comment density: `vcs_review_inline_comment_density_per_1k_loc`

## Security

- Replace the Grafana admin password before any non-local use. The bundled
  `compose.yml` sets `GF_SECURITY_ADMIN_PASSWORD=admin` for convenience only;
  move it to an env var or secrets file (e.g. `GF_SECURITY_ADMIN_PASSWORD=${GRAFANA_PASSWORD}`).
- Consider using a GitHub fine-grained PAT restricted to the exact repositories
  you list.
- Never commit a real `.env` file — it is already covered by `.gitignore`.
