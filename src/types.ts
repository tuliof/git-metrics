export interface PullRequest {
  number: number
  createdAt: string
  additions: number
  deletions: number
  reviews: Review[]
  issueComments: IssueComment[]
  inlineComments: InlineComment[]
}

export interface Review {
  author: string
  state: string
  body: string
  submittedAt: string
}

export interface IssueComment {
  author: string
  body: string
  createdAt: string
}

export interface InlineComment {
  author: string
  body: string
  createdAt: string
}

export interface RepoData {
  repo: string
  prs: PullRequest[]
}
