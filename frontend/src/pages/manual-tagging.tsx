export default function ManualTaggingPage() {
  return (
    <iframe
      src="/tagger/index.html"
      className="w-full border-0"
      style={{ height: 'calc(100vh - 4rem)' }}
      allow="clipboard-write"
      title="Soccer Tagger"
    />
  );
}
