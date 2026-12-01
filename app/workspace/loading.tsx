export default function Loading() {
  return (
    <main className="reader" aria-busy="true">
      <span className="sr-only">Loading</span>
      <div className="skeleton-line wide" />
      <div className="skeleton-line" />
      <div className="skeleton-card" />
      <div className="skeleton-card short" />
    </main>
  );
}
