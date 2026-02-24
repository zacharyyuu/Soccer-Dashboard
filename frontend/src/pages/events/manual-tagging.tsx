import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

const TAGGER_URL = 'http://localhost:3001';

export default function ManualTaggingPage() {
  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-4 px-4 py-3 border-b border-blaze-border bg-blaze-surface flex-shrink-0">
        <Link
          href="/events"
          className="p-2 rounded-lg hover:bg-blaze-surface-light text-blaze-text-secondary hover:text-blaze-text transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="flex-1">
          <h1 className="text-lg font-bold text-blaze-text">Soccer Tagger</h1>
          <p className="text-xs text-blaze-text-secondary">
            Tag events, then export CSV and import on the Events page
          </p>
        </div>
        <a
          href={TAGGER_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1.5 text-sm text-blaze-text-secondary hover:text-blaze-text border border-blaze-border rounded-lg hover:bg-blaze-surface-light transition-colors"
        >
          Open in New Tab
        </a>
      </div>

      {/* Tagger iframe */}
      <iframe
        src={TAGGER_URL}
        className="flex-1 w-full border-0"
        allow="clipboard-write"
        title="Soccer Tagger"
      />
    </div>
  );
}
