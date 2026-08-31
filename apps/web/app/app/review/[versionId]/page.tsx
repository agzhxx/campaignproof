'use client';

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useParams } from 'next/navigation';
import './review.css';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

type FileAsset = {
  originalFilename?: string;
  declaredMimeType?: string;
  detectedMimeType?: string;
  mimeType?: string;
  sizeBytes?: number | string;
  durationMs?: number;
  width?: number;
  height?: number;
  processingStatus?: string;
  previewUrl?: string;
  downloadUrl?: string;
  url?: string;
};

type ReviewComment = {
  id: string;
  body: string;
  timestampMs?: number | null;
  createdAt?: string;
  author?: { displayName?: string; email?: string };
  createdBy?: { displayName?: string; email?: string };
};

type AutomatedFinding = {
  id: string;
  title: string;
  explanation: string;
  evidenceText?: string | null;
  severity: string;
  code: string;
  reviewStatus: 'OPEN' | 'ACCEPTED' | 'DISMISSED';
  reviewReason?: string | null;
  reviewedBy?: { displayName?: string } | null;
  requirement?: { type?: string; value?: string } | null;
};

type Approval = {
  id: string;
  stage?: string;
  decision: string;
  reason?: string | null;
  createdAt?: string;
  decidedBy?: { displayName?: string };
};

type Version = {
  id: string;
  versionNumber?: number;
  captionText?: string | null;
  status?: string;
  createdAt?: string;
  submittedAt?: string;
  fileAsset?: FileAsset | null;
  comments?: ReviewComment[];
  approvals?: Approval[];
  automatedFindings?: AutomatedFinding[];
  deliverable?: {
    title?: string;
    format?: string;
    status?: string;
    assignment?: {
      creator?: { displayName?: string };
      campaign?: { name?: string; brand?: { name?: string } };
    };
  };
};

type ApiError = { error?: { message?: string }; message?: string };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}/api${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  const body = (await response.json().catch(() => ({}))) as T & ApiError;
  if (!response.ok) {
    throw new Error(
      body.error?.message ??
        body.message ??
        'The request could not be completed.',
    );
  }
  return body;
}

function formatTimestamp(milliseconds?: number | null) {
  if (milliseconds === undefined || milliseconds === null) return '';
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

function formatBytes(value?: number | string) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Size unavailable';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3);
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

function readable(value?: string) {
  if (!value) return 'Unknown';
  return value.toLowerCase().replaceAll('_', ' ');
}

export default function VersionReviewPage() {
  const params = useParams<{ versionId: string }>();
  const versionId = Array.isArray(params.versionId)
    ? params.versionId[0]
    : params.versionId;
  const mediaRef = useRef<HTMLVideoElement>(null);
  const [version, setVersion] = useState<Version | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [timestampMs, setTimestampMs] = useState<number | undefined>();
  const [commentBusy, setCommentBusy] = useState(false);
  const [decision, setDecision] = useState<'APPROVED' | 'REVISION_REQUESTED'>(
    'APPROVED',
  );
  const [reason, setReason] = useState('');
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [findingBusy, setFindingBusy] = useState<string>();
  const [success, setSuccess] = useState('');

  const loadVersion = useCallback(async () => {
    if (!versionId) return;
    setError('');
    try {
      const body = await api<{ version: Version }>(`/versions/${versionId}`);
      setVersion(body.version);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to load review.',
      );
    } finally {
      setLoading(false);
    }
  }, [versionId]);

  useEffect(() => {
    void loadVersion();
  }, [loadVersion]);

  const mediaUrl =
    version?.fileAsset?.previewUrl ??
    version?.fileAsset?.downloadUrl ??
    version?.fileAsset?.url;
  const mimeType =
    version?.fileAsset?.detectedMimeType ??
    version?.fileAsset?.mimeType ??
    version?.fileAsset?.declaredMimeType ??
    '';
  const isImage = mimeType.startsWith('image/');
  const comments = version?.comments ?? [];
  const findings = version?.automatedFindings ?? [];
  const latestApproval = useMemo(
    () => version?.approvals?.at(-1),
    [version?.approvals],
  );

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!commentBody.trim()) return;
    setCommentBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(`/versions/${versionId}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body: commentBody.trim(),
          ...(timestampMs === undefined ? {} : { timestampMs }),
        }),
      });
      setCommentBody('');
      setTimestampMs(undefined);
      setSuccess('Comment added to this version.');
      await loadVersion();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to add comment.',
      );
    } finally {
      setCommentBusy(false);
    }
  }

  async function submitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (decision === 'REVISION_REQUESTED' && !reason.trim()) {
      setError('Add a reason so the creator knows what to revise.');
      return;
    }
    setDecisionBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(`/versions/${versionId}/agency-approval`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }),
      });
      setReason('');
      setSuccess(
        decision === 'APPROVED'
          ? 'Version approved by the agency.'
          : 'Revision requested from the creator.',
      );
      await loadVersion();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to save the decision.',
      );
    } finally {
      setDecisionBusy(false);
    }
  }

  async function reviewFinding(
    finding: AutomatedFinding,
    status: 'ACCEPTED' | 'DISMISSED',
  ) {
    const reason =
      status === 'DISMISSED'
        ? window.prompt('Why should this finding be dismissed?')?.trim()
        : undefined;
    if (status === 'DISMISSED' && !reason) return;
    setFindingBusy(finding.id);
    setError('');
    setSuccess('');
    try {
      await api(`/findings/${finding.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status, ...(reason ? { reason } : {}) }),
      });
      setSuccess(
        status === 'ACCEPTED'
          ? 'Finding accepted as useful reviewer evidence.'
          : 'Finding dismissed with a recorded reason.',
      );
      await loadVersion();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to review finding.',
      );
    } finally {
      setFindingBusy(undefined);
    }
  }

  function captureTimestamp() {
    const seconds = mediaRef.current?.currentTime;
    if (seconds !== undefined && Number.isFinite(seconds)) {
      setTimestampMs(Math.round(seconds * 1000));
    }
  }

  function seekTo(milliseconds?: number | null) {
    if (
      milliseconds === undefined ||
      milliseconds === null ||
      !mediaRef.current
    )
      return;
    mediaRef.current.currentTime = milliseconds / 1000;
    void mediaRef.current.play();
  }

  if (loading) {
    return (
      <main className="review-shell">
        <section className="review-state" aria-live="polite">
          <span className="review-spinner" />
          <p className="eyebrow">Opening review room</p>
          <h1>Preparing the latest version</h1>
          <p>Loading media, feedback, and approval history…</p>
        </section>
      </main>
    );
  }

  if (!version) {
    return (
      <main className="review-shell">
        <section className="review-state review-state-error">
          <p className="eyebrow">Review unavailable</p>
          <h1>We couldn’t open this version</h1>
          <p>
            {error || 'The version may have been removed or is not accessible.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadVersion();
            }}
          >
            Try again
          </button>
        </section>
      </main>
    );
  }

  const assignment = version.deliverable?.assignment;

  return (
    <main className="review-shell">
      <header className="review-header">
        <div>
          <p className="eyebrow">
            Agency review · Version {version.versionNumber ?? '—'}
          </p>
          <h1>{version.deliverable?.title ?? 'Deliverable review'}</h1>
          <p className="review-context">
            {[
              assignment?.campaign?.brand?.name,
              assignment?.campaign?.name,
              assignment?.creator?.displayName,
            ]
              .filter(Boolean)
              .join(' · ') || 'Review submitted creator work'}
          </p>
        </div>
        <div className="review-status-block">
          <span>Current state</span>
          <strong>
            {readable(version.deliverable?.status ?? version.status)}
          </strong>
        </div>
      </header>

      {(error || success) && (
        <div
          className={error ? 'review-alert error' : 'review-alert success'}
          role="status"
        >
          {error || success}
        </div>
      )}

      <div className="review-layout">
        <section className="review-main">
          <div className="media-stage">
            {mediaUrl && isImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl} alt="Creator submission preview" />
            ) : mediaUrl ? (
              <video ref={mediaRef} controls preload="metadata" src={mediaUrl}>
                Your browser does not support video playback.
              </video>
            ) : (
              <div className="media-empty">
                <span>Preview pending</span>
                <strong>No review preview is available yet</strong>
                <p>
                  Media processing may still be running. Refresh when it
                  finishes.
                </p>
              </div>
            )}
          </div>

          <div className="asset-strip">
            <div>
              <span>File</span>
              <strong>
                {version.fileAsset?.originalFilename ?? 'Submitted asset'}
              </strong>
            </div>
            <div>
              <span>Media</span>
              <strong>
                {mimeType || version.deliverable?.format || 'Unknown'}
              </strong>
            </div>
            <div>
              <span>Size</span>
              <strong>{formatBytes(version.fileAsset?.sizeBytes)}</strong>
            </div>
            <div>
              <span>Processing</span>
              <strong>
                {readable(version.fileAsset?.processingStatus ?? 'ready')}
              </strong>
            </div>
          </div>

          <article className="review-card caption-card">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Submitted caption</p>
                <h2>Post copy</h2>
              </div>
              <span>{version.captionText?.length ?? 0} characters</span>
            </div>
            <p className={version.captionText ? '' : 'empty-copy'}>
              {version.captionText ||
                'No caption was supplied with this version.'}
            </p>
          </article>

          <article className="review-card">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Review conversation</p>
                <h2>Comments</h2>
              </div>
              <span>{comments.length}</span>
            </div>

            <div className="comment-list">
              {comments.length ? (
                comments.map((comment) => (
                  <div className="comment" key={comment.id}>
                    <div className="comment-avatar">
                      {(
                        comment.author?.displayName ??
                        comment.createdBy?.displayName ??
                        'R'
                      )
                        .charAt(0)
                        .toUpperCase()}
                    </div>
                    <div>
                      <div className="comment-meta">
                        <strong>
                          {comment.author?.displayName ??
                            comment.createdBy?.displayName ??
                            'Reviewer'}
                        </strong>
                        {comment.timestampMs !== undefined &&
                          comment.timestampMs !== null && (
                            <button
                              type="button"
                              onClick={() => seekTo(comment.timestampMs)}
                            >
                              ▶ {formatTimestamp(comment.timestampMs)}
                            </button>
                          )}
                        {comment.createdAt && (
                          <time dateTime={comment.createdAt}>
                            {new Date(comment.createdAt).toLocaleDateString()}
                          </time>
                        )}
                      </div>
                      <p>{comment.body}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="review-empty-list">
                  <strong>No comments yet</strong>
                  <p>
                    Start the review with a general note or capture a video
                    moment.
                  </p>
                </div>
              )}
            </div>

            <form className="comment-form" onSubmit={submitComment}>
              <label htmlFor="comment-body">Add feedback</label>
              <textarea
                id="comment-body"
                value={commentBody}
                onChange={(event) => setCommentBody(event.target.value)}
                placeholder="Be specific, actionable, and kind…"
                required
                maxLength={2000}
              />
              <div className="comment-form-actions">
                {!isImage && mediaUrl && (
                  <button
                    className="timestamp-button"
                    type="button"
                    onClick={captureTimestamp}
                  >
                    {timestampMs === undefined
                      ? '＋ Attach current time'
                      : `✓ ${formatTimestamp(timestampMs)} attached`}
                  </button>
                )}
                {timestampMs !== undefined && (
                  <button
                    className="clear-time"
                    type="button"
                    onClick={() => setTimestampMs(undefined)}
                  >
                    Remove time
                  </button>
                )}
                <button className="primary-button" disabled={commentBusy}>
                  {commentBusy ? 'Posting…' : 'Post comment'}
                </button>
              </div>
            </form>
          </article>
        </section>

        <aside className="review-sidebar">
          <section className="review-card findings-card">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Automated checks</p>
                <h2>Findings</h2>
              </div>
              <span>{findings.length}</span>
            </div>
            <div className="finding-list">
              {findings.length ? (
                findings.map((finding) => (
                  <article
                    className={`finding severity-${(finding.severity ?? 'info').toLowerCase()}`}
                    key={finding.id}
                  >
                    <div>
                      <span>{readable(finding.severity)}</span>
                      <span>
                        {readable(finding.requirement?.type ?? finding.code)}
                      </span>
                    </div>
                    <strong>{finding.title}</strong>
                    <p>{finding.explanation}</p>
                    {finding.evidenceText && (
                      <blockquote>{finding.evidenceText}</blockquote>
                    )}
                    <div className="finding-review">
                      <span>{readable(finding.reviewStatus)}</span>
                      {finding.reviewStatus === 'OPEN' ? (
                        <div>
                          <button
                            type="button"
                            disabled={findingBusy === finding.id}
                            onClick={() =>
                              void reviewFinding(finding, 'ACCEPTED')
                            }
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={findingBusy === finding.id}
                            onClick={() =>
                              void reviewFinding(finding, 'DISMISSED')
                            }
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <small>
                          {finding.reviewedBy?.displayName ?? 'Reviewer'}
                          {finding.reviewReason
                            ? ` · ${finding.reviewReason}`
                            : ''}
                        </small>
                      )}
                    </div>
                  </article>
                ))
              ) : (
                <div className="review-empty-list compact">
                  <strong>No findings</strong>
                  <p>Automated checks have not raised any issues.</p>
                </div>
              )}
            </div>
            <p className="advisory-note">
              Automated findings are advisory. Your decision remains
              authoritative.
            </p>
          </section>

          <section className="review-card decision-card">
            <p className="eyebrow">Final step</p>
            <h2>Agency decision</h2>
            {latestApproval && (
              <div className="previous-decision">
                <span>Latest decision</span>
                <strong>{readable(latestApproval.decision)}</strong>
                {latestApproval.reason && <p>{latestApproval.reason}</p>}
              </div>
            )}
            <form onSubmit={submitDecision}>
              <fieldset>
                <legend>Choose an outcome</legend>
                <label className={decision === 'APPROVED' ? 'selected' : ''}>
                  <input
                    type="radio"
                    name="decision"
                    value="APPROVED"
                    checked={decision === 'APPROVED'}
                    onChange={() => setDecision('APPROVED')}
                  />
                  <span>
                    <strong>Approve version</strong>
                    <small>Ready for brand review or publication</small>
                  </span>
                </label>
                <label
                  className={
                    decision === 'REVISION_REQUESTED' ? 'selected revision' : ''
                  }
                >
                  <input
                    type="radio"
                    name="decision"
                    value="REVISION_REQUESTED"
                    checked={decision === 'REVISION_REQUESTED'}
                    onChange={() => setDecision('REVISION_REQUESTED')}
                  />
                  <span>
                    <strong>Request revision</strong>
                    <small>Send this version back to the creator</small>
                  </span>
                </label>
              </fieldset>
              <label htmlFor="decision-reason">
                {decision === 'REVISION_REQUESTED'
                  ? 'Revision summary'
                  : 'Decision note (optional)'}
              </label>
              <textarea
                id="decision-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={
                  decision === 'REVISION_REQUESTED'
                    ? 'Summarize the required changes…'
                    : 'Add context for the approval record…'
                }
                required={decision === 'REVISION_REQUESTED'}
                maxLength={2000}
              />
              <button
                className={
                  decision === 'APPROVED'
                    ? 'decision-submit approve'
                    : 'decision-submit revise'
                }
                disabled={decisionBusy}
              >
                {decisionBusy
                  ? 'Saving decision…'
                  : decision === 'APPROVED'
                    ? 'Approve this version'
                    : 'Request a revision'}
              </button>
            </form>
          </section>
        </aside>
      </div>
    </main>
  );
}
