'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useState } from 'react';
import './submit.css';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export default function SubmitDeliverablePage() {
  const { deliverableId } = useParams<{ deliverableId: string }>();
  const [file, setFile] = useState<File>();
  const [caption, setCaption] = useState('');
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState(
    'Choose a file to submit a new version.',
  );
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setError('');
    setStatus('Authorizing secure upload…');
    try {
      const presignResponse = await fetch(
        `${apiUrl}/api/deliverables/${deliverableId}/uploads/presign`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            caption: caption || undefined,
          }),
        },
      );
      const presign = await presignResponse.json();
      if (!presignResponse.ok) throw new Error(presign.error?.message);

      setStatus('Uploading directly to private storage…');
      await uploadFile(presign.upload.url, file, setProgress);
      setStatus('Confirming upload and creating immutable version…');
      const completionResponse = await fetch(
        `${apiUrl}/api/file-assets/${presign.fileAsset.id}/complete`,
        { method: 'POST', credentials: 'include' },
      );
      const completion = await completionResponse.json();
      if (!completionResponse.ok) throw new Error(completion.error?.message);
      setStatus(
        `Version ${completion.version.versionNumber} submitted. Media processing is queued.`,
      );
      watchProgress(presign.fileAsset.id, setProgress, setStatus);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Upload failed.');
      setStatus('The version was not submitted.');
    }
  }

  return (
    <main className="submit-shell">
      <section className="submit-card">
        <p className="eyebrow">Creator submission</p>
        <h1>Submit a draft</h1>
        <p>
          The original file uploads directly to private storage. Every
          submission becomes a separate, immutable version.
        </p>
        {error && <p className="submit-error">{error}</p>}
        <form onSubmit={submit}>
          <label>
            Media file
            <input
              type="file"
              accept="video/*,image/*,application/pdf"
              required
              onChange={(event) => setFile(event.target.files?.[0])}
            />
          </label>
          <label>
            Caption
            <textarea
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="Paste the proposed publication caption"
              maxLength={5000}
            />
          </label>
          <button disabled={!file} type="submit">
            Upload new version
          </button>
        </form>
        <div className="progress" aria-live="polite">
          <div>
            <span style={{ width: `${progress}%` }} />
          </div>
          <p>{status}</p>
        </div>
        <Link href="/creator/assignments">Back to assignments</Link>
      </section>
    </main>
  );
}

function uploadFile(
  url: string,
  file: File,
  onProgress: (value: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.setRequestHeader(
      'content-type',
      file.type || 'application/octet-stream',
    );
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        onProgress(Math.round((event.loaded / event.total) * 90));
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error('Object storage rejected the upload.'));
    request.onerror = () => reject(new Error('The upload connection failed.'));
    request.send(file);
  });
}

function watchProgress(
  fileAssetId: string,
  onProgress: (value: number) => void,
  onStatus: (value: string) => void,
) {
  const events = new EventSource(
    `${apiUrl}/api/file-assets/${fileAssetId}/progress`,
    { withCredentials: true },
  );
  events.addEventListener('media-progress', (event) => {
    const data = JSON.parse((event as MessageEvent).data);
    onProgress(data.status === 'READY' ? 100 : Math.max(90, data.progress));
    onStatus(
      data.status === 'READY'
        ? 'Preview processing complete.'
        : `Processing media: ${data.status.toLowerCase()}…`,
    );
    if (data.status === 'READY' || data.status === 'FAILED') events.close();
  });
  events.onerror = () => events.close();
}
