export function ProductCardSkeleton() {
  return (
    <div className="card skeleton-card" aria-hidden="true">
      <div className="skeleton-box skeleton-media" />
      <div className="card-details">
        <div className="skeleton-line short" />
        <div className="skeleton-line title" />
        <div className="skeleton-line price" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }) {
  return (
    <div className="grid" aria-busy="true" aria-label="Loading fragrances">
      {Array.from({ length: count }).map((_, idx) => (
        <ProductCardSkeleton key={idx} />
      ))}
    </div>
  );
}

export function ProductCarouselSkeleton({ count = 4 }) {
  return (
    <div className="carousel-skeleton-row" aria-busy="true" aria-label="Loading fragrances">
      {Array.from({ length: count }).map((_, idx) => (
        <div className="slide" key={idx}>
          <ProductCardSkeleton />
        </div>
      ))}
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div className="container pdp-page" aria-busy="true" aria-label="Loading fragrance details">
      <div className="pdp">
        <div className="gallery">
          <div className="skeleton-box skeleton-pdp-img" />
        </div>
        <div className="info skeleton-pdp-info">
          <div className="skeleton-line short" />
          <div className="skeleton-line heading" />
          <div className="skeleton-line price" />
          <div className="skeleton-line medium" />
          <div className="skeleton-box skeleton-cta" />
          <div className="skeleton-line full" />
          <div className="skeleton-line full" />
        </div>
      </div>
    </div>
  );
}

export function BlogGridSkeleton({ count = 4 }) {
  return (
    <div className="blog-grid" aria-busy="true" aria-label="Loading articles">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="blog-card skeleton-card">
          <div className="skeleton-box skeleton-blog-img" />
          <div className="blog-card-content">
            <div className="skeleton-line short" />
            <div className="skeleton-line title" />
            <div className="skeleton-line full" />
            <div className="skeleton-line medium" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminTableSkeleton({ rows = 6, cols = 5 }) {
  return (
    <div className="admin-skeleton-wrap" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div key={rIdx} className="admin-skeleton-row">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <div key={cIdx} className="skeleton-line" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function AdminChartsSkeleton() {
  return (
    <div className="dash-card admin-charts-container" style={{ marginTop: 24, padding: '24px 24px 20px' }} aria-busy="true" aria-label="Loading analytics charts">
      <div className="dash-card-head" style={{ marginBottom: 16 }}>
        <div style={{ flex: 1 }}>
          <div className="skeleton-line skeleton-dark short" />
          <div className="skeleton-line skeleton-dark heading" style={{ marginTop: 8, width: '48%' }} />
        </div>
      </div>
      <div className="admin-charts-kpi-bar">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="chart-kpi-item">
            <div className="skeleton-line skeleton-dark medium" />
            <div className="skeleton-line skeleton-dark title" style={{ marginTop: 8 }} />
          </div>
        ))}
      </div>
      <div className="admin-charts-grid" style={{ marginTop: 18 }}>
        <div className="chart-box-card span-2">
          <div className="skeleton-box skeleton-dark" style={{ height: 220 }} />
        </div>
        <div className="chart-box-card">
          <div className="skeleton-box skeleton-dark" style={{ height: 200 }} />
        </div>
        <div className="chart-box-card">
          <div className="skeleton-box skeleton-dark" style={{ height: 200 }} />
        </div>
      </div>
    </div>
  );
}
