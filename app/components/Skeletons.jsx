"use client";

export function SkeletonCards({ count = 12 }) {
  return (
    <div className="manga-grid skeleton-grid" role="status" aria-label="Memuat konten">
      {Array.from({ length: count }, (_, index) => (
        <div className="skeleton-card" key={index} aria-hidden="true">
          <div className="skeleton-block skeleton-cover" />
          <div className="skeleton-copy">
            <div className="skeleton-block skeleton-line" />
            <div className="skeleton-block skeleton-line short" />
          </div>
        </div>
      ))}
      <span className="skeleton-sr">Sedang memuat katalog...</span>
    </div>
  );
}

export function SkeletonRows({ count = 5 }) {
  return (
    <div className="skeleton-rows" role="status" aria-label="Memuat daftar">
      {Array.from({ length: count }, (_, index) => (
        <div className="skeleton-row" key={index} aria-hidden="true">
          <div className="skeleton-block skeleton-row-line" />
          <div className="skeleton-block skeleton-row-meta" />
        </div>
      ))}
      <span className="skeleton-sr">Sedang memuat daftar...</span>
    </div>
  );
}
