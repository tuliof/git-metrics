import type { Logger } from './logger'
import type { InlineComment, IssueComment, PullRequest, RepoData, Review } from './types'

const PR_PAGE_SIZE = 50
const REVIEW_PAGE_SIZE = 50
const THREAD_PAGE_SIZE = 50
const COMMENT_PAGE_SIZE = 50

interface GraphQLResponse<T> {
  data?: T
  errors?: { message: string }[]
}

export class GitHubClient {
  constructor(
    private token: string,
    private logger: Logger,
  ) {}

  async fetchRepoData(repo: string, sinceISO: string): Promise<RepoData> {
    const [owner, name] = repo.split('/')
    const prs: PullRequest[] = []
    let cursor: string | null = null
    let done = false

    while (!done) {
      const query = `
      query($owner:String!, $name:String!, $cursor:String, $states:[PullRequestState!]) {
        repository(owner:$owner, name:$name) {
          pullRequests(first:${PR_PAGE_SIZE}, after:$cursor, orderBy:{field:CREATED_AT, direction:DESC}, states:$states) {
            pageInfo { endCursor hasNextPage }
            nodes {
              number
              createdAt
              additions
              deletions
            }
          }
        }
      }`

      const resp = await this.post<{
        repository: {
          pullRequests: {
            pageInfo: { endCursor: string; hasNextPage: boolean }
            nodes: {
              number: number
              createdAt: string
              additions: number
              deletions: number
            }[]
          }
        }
      }>(query, { owner, name, cursor, states: ['MERGED', 'OPEN'] })

      const nodes = resp.repository.pullRequests.nodes
      for (const pr of nodes) {
        if (new Date(pr.createdAt) < new Date(sinceISO)) {
          // Stop early if PRs are older than window.
          done = true
          break
        }
        const detailed = await this.enrichPR(owner, name, pr.number)
        prs.push({
          number: pr.number,
          createdAt: pr.createdAt,
          additions: pr.additions,
          deletions: pr.deletions,
          reviews: detailed.reviews,
          issueComments: detailed.issueComments,
          inlineComments: detailed.inlineComments,
        })
      }

      if (!done) {
        const pageInfo = resp.repository.pullRequests.pageInfo
        cursor = pageInfo.endCursor
        if (!pageInfo.hasNextPage) {
          done = true
        }
      }
    }

    return { repo, prs }
  }

  private async enrichPR(
    owner: string,
    name: string,
    number: number,
  ): Promise<{
    reviews: Review[]
    issueComments: IssueComment[]
    inlineComments: InlineComment[]
  }> {
    const reviews: Review[] = []
    const issueComments: IssueComment[] = []
    const inlineComments: InlineComment[] = []

    // Reviews pagination
    let reviewCursor: string | null = null
    let reviewDone = false
    while (!reviewDone) {
      const query = `
      query($owner:String!, $name:String!, $number:Int!, $cursor:String) {
        repository(owner:$owner, name:$name) {
          pullRequest(number:$number) {
            reviews(first:${REVIEW_PAGE_SIZE}, after:$cursor) {
              pageInfo { endCursor hasNextPage }
              nodes {
                author { login }
                state
                body
                submittedAt
              }
            }
          }
        }
      }`
      const data = await this.post<{
        repository: {
          pullRequest: {
            reviews: {
              pageInfo: { endCursor: string; hasNextPage: boolean }
              nodes: {
                author: { login: string } | null
                state: string
                body: string
                submittedAt: string
              }[]
            }
          }
        }
      }>(query, { owner, name, number, cursor: reviewCursor })
      for (const r of data.repository.pullRequest.reviews.nodes) {
        reviews.push({
          author: r.author?.login || 'unknown',
          state: r.state,
          body: r.body || '',
          submittedAt: r.submittedAt,
        })
      }
      const pageInfo = data.repository.pullRequest.reviews.pageInfo
      reviewCursor = pageInfo.endCursor
      if (!pageInfo.hasNextPage) reviewDone = true
    }

    // Issue Comments pagination
    let commentCursor: string | null = null
    let commentDone = false
    while (!commentDone) {
      const query = `
      query($owner:String!, $name:String!, $number:Int!, $cursor:String) {
        repository(owner:$owner, name:$name) {
          pullRequest(number:$number) {
            comments(first:${COMMENT_PAGE_SIZE}, after:$cursor) {
              pageInfo { endCursor hasNextPage }
              nodes {
                author { login }
                body
                createdAt
              }
            }
          }
        }
      }`
      const data = await this.post<{
        repository: {
          pullRequest: {
            comments: {
              pageInfo: { endCursor: string; hasNextPage: boolean }
              nodes: {
                author: { login: string } | null
                body: string
                createdAt: string
              }[]
            }
          }
        }
      }>(query, { owner, name, number, cursor: commentCursor })
      for (const c of data.repository.pullRequest.comments.nodes) {
        issueComments.push({
          author: c.author?.login || 'unknown',
          body: c.body || '',
          createdAt: c.createdAt,
        })
      }
      const pageInfo = data.repository.pullRequest.comments.pageInfo
      commentCursor = pageInfo.endCursor
      if (!pageInfo.hasNextPage) commentDone = true
    }

    // Review Threads pagination (inline comments)
    let threadCursor: string | null = null
    let threadDone = false
    while (!threadDone) {
      const query = `
      query($owner:String!, $name:String!, $number:Int!, $cursor:String) {
        repository(owner:$owner, name:$name) {
          pullRequest(number:$number) {
            reviewThreads(first:${THREAD_PAGE_SIZE}, after:$cursor) {
              pageInfo { endCursor hasNextPage }
              nodes {
                comments(first:50) {
                  nodes {
                    author { login }
                    body
                    createdAt
                  }
                }
              }
            }
          }
        }
      }`
      const data = await this.post<{
        repository: {
          pullRequest: {
            reviewThreads: {
              pageInfo: { endCursor: string; hasNextPage: boolean }
              nodes: {
                comments: {
                  nodes: {
                    author: { login: string } | null
                    body: string
                    createdAt: string
                  }[]
                }
              }[]
            }
          }
        }
      }>(query, { owner, name, number, cursor: threadCursor })
      for (const t of data.repository.pullRequest.reviewThreads.nodes) {
        for (const c of t.comments.nodes) {
          inlineComments.push({
            author: c.author?.login || 'unknown',
            body: c.body || '',
            createdAt: c.createdAt,
          })
        }
      }
      const pageInfo = data.repository.pullRequest.reviewThreads.pageInfo
      threadCursor = pageInfo.endCursor
      if (!pageInfo.hasNextPage) threadDone = true
    }

    return { reviews, issueComments, inlineComments }
  }

  private async post<T>(query: string, variables: Record<string, any>): Promise<T> {
    const resp = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    })
    if (!resp.ok) {
      const text = await resp.text()
      throw new Error(`GitHub GraphQL error: ${resp.status} - ${text}`)
    }
    const json = (await resp.json()) as GraphQLResponse<T>
    if (json.errors?.length) {
      throw new Error(`GraphQL returned errors: ${json.errors.map((e) => e.message).join('; ')}`)
    }
    if (!json.data) {
      throw new Error('GraphQL missing data')
    }
    return json.data
  }
}
