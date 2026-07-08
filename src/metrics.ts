import { Gauge, Registry } from 'prom-client'
import type { ClassifiedPR } from './classifier'

export class Metrics {
  registry: Registry

  // Gauges
  prsTotal = new Gauge({
    name: 'vcs_review_prs_total',
    help: 'PRs in window',
    labelNames: ['repo'],
  })
  prsAnyComment = new Gauge({
    name: 'vcs_review_prs_with_any_comment_total',
    help: 'PRs with any comment',
    labelNames: ['repo'],
  })
  prsSubstantiveComment = new Gauge({
    name: 'vcs_review_prs_with_substantive_comment_total',
    help: 'PRs with substantive comment',
    labelNames: ['repo'],
  })
  approvalsTotal = new Gauge({
    name: 'vcs_review_approvals_total',
    help: 'Approval reviews',
    labelNames: ['repo'],
  })
  approvalsSilent = new Gauge({
    name: 'vcs_review_silent_approvals_total',
    help: 'Silent approvals',
    labelNames: ['repo'],
  })
  largePrApprovals = new Gauge({
    name: 'vcs_review_large_pr_approvals_total',
    help: 'Approvals on large PRs',
    labelNames: ['repo', 'size_bucket'],
  })
  largePrSilentApprovals = new Gauge({
    name: 'vcs_review_large_pr_silent_approvals_total',
    help: 'Silent approvals on large PRs',
    labelNames: ['repo', 'size_bucket'],
  })
  inlineComments = new Gauge({
    name: 'vcs_review_inline_comments_total',
    help: 'Inline diff comments',
    labelNames: ['repo'],
  })
  substantiveInlineComments = new Gauge({
    name: 'vcs_review_substantive_inline_comments_total',
    help: 'Substantive inline diff comments',
    labelNames: ['repo'],
  })
  locChangedSum = new Gauge({
    name: 'vcs_review_loc_changed_sum',
    help: 'Sum LOC changed',
    labelNames: ['repo'],
  })
  latencyMean = new Gauge({
    name: 'vcs_review_first_comment_latency_seconds_mean',
    help: 'Mean first comment latency',
    labelNames: ['repo'],
  })
  latencyP50 = new Gauge({
    name: 'vcs_review_first_comment_latency_seconds_p50',
    help: 'Median first comment latency',
    labelNames: ['repo'],
  })
  latencyP95 = new Gauge({
    name: 'vcs_review_first_comment_latency_seconds_p95',
    help: '95th percentile first comment latency',
    labelNames: ['repo'],
  })
  inlineDensityPerK = new Gauge({
    name: 'vcs_review_inline_comment_density_per_1k_loc',
    help: 'Inline comment density per 1K LOC',
    labelNames: ['repo'],
  })
  reviewerApprovals = new Gauge({
    name: 'vcs_review_reviewer_approvals_total',
    help: 'Approvals by reviewer',
    labelNames: ['repo', 'reviewer'],
  })
  reviewerSilentApprovals = new Gauge({
    name: 'vcs_review_reviewer_silent_approvals_total',
    help: 'Silent approvals by reviewer',
    labelNames: ['repo', 'reviewer'],
  })
  reviewerSubstantiveComments = new Gauge({
    name: 'vcs_review_reviewer_substantive_comments_total',
    help: 'Substantive comments by reviewer',
    labelNames: ['repo', 'reviewer'],
  })
  reviewerSilentApprovalRatio = new Gauge({
    name: 'vcs_review_reviewer_silent_approval_ratio',
    help: 'Silent approvals / total approvals per reviewer',
    labelNames: ['repo', 'reviewer'],
  })
  collectionTimestamp = new Gauge({
    name: 'vcs_review_collection_timestamp_seconds',
    help: 'Unix timestamp of last collection',
  })

  constructor() {
    this.registry = new Registry()
    this.registry.registerMetric(this.prsTotal)
    this.registry.registerMetric(this.prsAnyComment)
    this.registry.registerMetric(this.prsSubstantiveComment)
    this.registry.registerMetric(this.approvalsTotal)
    this.registry.registerMetric(this.approvalsSilent)
    this.registry.registerMetric(this.largePrApprovals)
    this.registry.registerMetric(this.largePrSilentApprovals)
    this.registry.registerMetric(this.inlineComments)
    this.registry.registerMetric(this.substantiveInlineComments)
    this.registry.registerMetric(this.locChangedSum)
    this.registry.registerMetric(this.latencyMean)
    this.registry.registerMetric(this.latencyP50)
    this.registry.registerMetric(this.latencyP95)
    this.registry.registerMetric(this.inlineDensityPerK)
    this.registry.registerMetric(this.reviewerApprovals)
    this.registry.registerMetric(this.reviewerSilentApprovals)
    this.registry.registerMetric(this.reviewerSubstantiveComments)
    this.registry.registerMetric(this.reviewerSilentApprovalRatio)
    this.registry.registerMetric(this.collectionTimestamp)
  }

  update(repo: string, classified: ClassifiedPR[]) {
    // Clear repo-specific labels before re-setting (gauges).
    // Prom-client doesn't have direct per-label clear; we overwrite by set() values.
    const total = classified.length
    this.prsTotal.set({ repo }, total)

    const anyComment = classified.filter((c) => c.hasAnyComment).length
    this.prsAnyComment.set({ repo }, anyComment)

    const substantive = classified.filter((c) => c.hasSubstantiveComment).length
    this.prsSubstantiveComment.set({ repo }, substantive)

    // Approvals aggregated
    let approvalsTotalSum = 0
    let approvalsSilentSum = 0
    let largeApprovalsSum = 0
    let largeSilentSum = 0
    let inlineSum = 0
    let substantiveInlineSum = 0
    let locSum = 0
    const latencies: number[] = []

    const reviewerAggregate: Map<
      string,
      {
        approvals: number
        silentApprovals: number
        substantiveComments: number
      }
    > = new Map()

    for (const c of classified) {
      approvalsTotalSum += c.approvals.total
      approvalsSilentSum += c.approvals.silent
      largeApprovalsSum += c.approvals.largeTotal
      largeSilentSum += c.approvals.largeSilent
      inlineSum += c.counts.inlineComments
      substantiveInlineSum += c.counts.substantiveInlineComments
      locSum += c.locChanged
      if (typeof c.firstCommentLatencySeconds === 'number') {
        latencies.push(c.firstCommentLatencySeconds)
      }
      // Merge reviewer stats
      for (const [rev, stats] of c.reviewerStats.entries()) {
        const existing = reviewerAggregate.get(rev) || {
          approvals: 0,
          silentApprovals: 0,
          substantiveComments: 0,
        }
        reviewerAggregate.set(rev, {
          approvals: existing.approvals + stats.approvals,
          silentApprovals: existing.silentApprovals + stats.silentApprovals,
          substantiveComments: existing.substantiveComments + stats.substantiveComments,
        })
      }
    }

    this.approvalsTotal.set({ repo }, approvalsTotalSum)
    this.approvalsSilent.set({ repo }, approvalsSilentSum)
    this.largePrApprovals.set({ repo, size_bucket: '>300' }, largeApprovalsSum)
    this.largePrApprovals.set({ repo, size_bucket: '<=300' }, approvalsTotalSum - largeApprovalsSum)
    this.largePrSilentApprovals.set({ repo, size_bucket: '>300' }, largeSilentSum)
    this.largePrSilentApprovals.set(
      { repo, size_bucket: '<=300' },
      approvalsSilentSum - largeSilentSum,
    )
    this.inlineComments.set({ repo }, inlineSum)
    this.substantiveInlineComments.set({ repo }, substantiveInlineSum)
    this.locChangedSum.set({ repo }, locSum)
    const density = locSum > 0 ? inlineSum / (locSum / 1000) : 0
    this.inlineDensityPerK.set({ repo }, density)

    if (latencies.length > 0) {
      const mean = latencies.reduce((a, b) => a + b, 0) / latencies.length
      this.latencyMean.set({ repo }, mean)
      latencies.sort((a, b) => a - b)
      const p = (p: number) => {
        const idx = Math.floor((p / 100) * (latencies.length - 1))
        return latencies[idx] ?? 0
      }
      this.latencyP50.set({ repo }, p(50))
      this.latencyP95.set({ repo }, p(95))
    } else {
      this.latencyMean.set({ repo }, 0)
      this.latencyP50.set({ repo }, 0)
      this.latencyP95.set({ repo }, 0)
    }

    // Reviewer metrics
    for (const [reviewer, stats] of reviewerAggregate.entries()) {
      this.reviewerApprovals.set({ repo, reviewer }, stats.approvals)
      this.reviewerSilentApprovals.set({ repo, reviewer }, stats.silentApprovals)
      this.reviewerSubstantiveComments.set({ repo, reviewer }, stats.substantiveComments)
      const ratio = stats.approvals > 0 ? stats.silentApprovals / stats.approvals : 0
      this.reviewerSilentApprovalRatio.set({ repo, reviewer }, ratio)
    }

    this.collectionTimestamp.set(Math.floor(Date.now() / 1000))
  }
}
