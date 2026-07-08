import type { PullRequest } from './types'

const trivialPhrases = new Set([
  'lgtm',
  'looks good',
  'approved',
  'ok',
  '👍',
  '👌',
  'nice',
  'thanks',
  'thank you',
])

const technicalKeywords = [
  'null',
  'race',
  'concurrency',
  'perf',
  'performance',
  'memory',
  'latency',
  'security',
  'validate',
  'validation',
  'npe',
  'overflow',
  'index',
  'deadlock',
  'complexity',
  'allocation',
  'throughput',
  'retry',
]

export function isTrivial(body: string): boolean {
  if (!body) return true
  const t = body.trim().toLowerCase()
  if (t.length === 0) return true
  if (t.length < 10 && !/[a-z0-9]/.test(t)) return true
  if (trivialPhrases.has(t)) return true
  if (t.length < 8 && !t.includes(' ')) return true
  return false
}

export function substantiveScore(body: string): number {
  if (!body || isTrivial(body)) return 0
  const text = body.toLowerCase()
  let score = 1
  if (
    technicalKeywords.some((k) => text.includes(k)) ||
    text.includes('```') ||
    text.includes('suggestion')
  ) {
    score = 2
  }
  if (text.includes(' because ') || text.includes(' so that ') || body.length > 180) {
    score = 3
  }
  return score
}

export interface ClassifiedPR {
  pr: PullRequest
  locChanged: number
  isLarge: boolean
  firstCommentLatencySeconds?: number
  hasAnyComment: boolean
  hasSubstantiveComment: boolean
  approvals: {
    total: number
    silent: number
    largeTotal: number
    largeSilent: number
  }
  counts: {
    inlineComments: number
    substantiveInlineComments: number
  }
  reviewerStats: Map<
    string,
    {
      approvals: number
      silentApprovals: number
      substantiveComments: number
    }
  >
}

export function classifyPR(pr: PullRequest, largePrThreshold: number): ClassifiedPR {
  const loc = pr.additions + pr.deletions
  const isLarge = loc > largePrThreshold
  const inlineByReviewer: Record<string, number> = {}
  const substantiveByReviewer: Record<string, boolean> = {}
  const reviewerStats = new Map<
    string,
    { approvals: number; silentApprovals: number; substantiveComments: number }
  >()

  let earliestCommentDate: Date | undefined
  let hasAnyComment = false
  let hasSubstantiveComment = false

  // Inline comments
  for (const c of pr.inlineComments) {
    hasAnyComment = true
    inlineByReviewer[c.author] = (inlineByReviewer[c.author] || 0) + 1
    const score = substantiveScore(c.body)
    if (score >= 2) {
      hasSubstantiveComment = true
      substantiveByReviewer[c.author] = true
      bumpReviewer(reviewerStats, c.author, { substantiveComments: 1 })
    } else {
      bumpReviewer(reviewerStats, c.author, { substantiveComments: 0 })
    }
    const date = new Date(c.createdAt)
    if (!earliestCommentDate || date < earliestCommentDate) earliestCommentDate = date
  }

  // Issue comments
  for (const c of pr.issueComments) {
    hasAnyComment = true
    const score = substantiveScore(c.body)
    if (score >= 2) {
      hasSubstantiveComment = true
      substantiveByReviewer[c.author] = true
      bumpReviewer(reviewerStats, c.author, { substantiveComments: 1 })
    } else {
      bumpReviewer(reviewerStats, c.author, { substantiveComments: 0 })
    }
    const date = new Date(c.createdAt)
    if (!earliestCommentDate || date < earliestCommentDate) earliestCommentDate = date
  }

  let approvalsTotal = 0
  let approvalsSilent = 0
  let approvalsLargeTotal = 0
  let approvalsLargeSilent = 0

  // Reviews
  for (const r of pr.reviews) {
    const reviewer = r.author
    const score = substantiveScore(r.body)
    if (score >= 2) {
      hasSubstantiveComment = true
      substantiveByReviewer[reviewer] = true
      bumpReviewer(reviewerStats, reviewer, { substantiveComments: 1 })
    } else if (!isTrivial(r.body)) {
      bumpReviewer(reviewerStats, reviewer, { substantiveComments: 0 })
    }
    const date = new Date(r.submittedAt)
    if (!earliestCommentDate || date < earliestCommentDate) earliestCommentDate = date

    if (r.state === 'APPROVED') {
      approvalsTotal++
      bumpReviewer(reviewerStats, reviewer, {
        approvals: 1,
        silentApprovals: 0,
        substantiveComments: 0,
      })
      if (isLarge) approvalsLargeTotal++
      const silent = isSilentApproval(
        r.body,
        inlineByReviewer[reviewer] || 0,
        !!substantiveByReviewer[reviewer],
        r.state,
      )
      if (silent) {
        approvalsSilent++
        bumpReviewer(reviewerStats, reviewer, {
          approvals: 0,
          silentApprovals: 1,
          substantiveComments: 0,
        })
        if (isLarge) approvalsLargeSilent++
      }
    }
  }

  const latency = earliestCommentDate
    ? (earliestCommentDate.getTime() - new Date(pr.createdAt).getTime()) / 1000
    : undefined

  const substantiveInline = pr.inlineComments.filter((c) => substantiveScore(c.body) >= 2).length

  return {
    pr,
    locChanged: loc,
    isLarge,
    firstCommentLatencySeconds: latency,
    hasAnyComment,
    hasSubstantiveComment,
    approvals: {
      total: approvalsTotal,
      silent: approvalsSilent,
      largeTotal: approvalsLargeTotal,
      largeSilent: approvalsLargeSilent,
    },
    counts: {
      inlineComments: pr.inlineComments.length,
      substantiveInlineComments: substantiveInline,
    },
    reviewerStats,
  }
}

function isSilentApproval(
  body: string,
  inlineCount: number,
  hasPriorSubstantive: boolean,
  state: string,
): boolean {
  if (state !== 'APPROVED') return false
  return isTrivial(body) && inlineCount === 0 && !hasPriorSubstantive
}

function bumpReviewer(
  map: Map<string, { approvals: number; silentApprovals: number; substantiveComments: number }>,
  reviewer: string,
  inc: Partial<{ approvals: number; silentApprovals: number; substantiveComments: number }>,
) {
  const current = map.get(reviewer) || { approvals: 0, silentApprovals: 0, substantiveComments: 0 }
  map.set(reviewer, {
    approvals: current.approvals + (inc.approvals || 0),
    silentApprovals: current.silentApprovals + (inc.silentApprovals || 0),
    substantiveComments: current.substantiveComments + (inc.substantiveComments || 0),
  })
}
