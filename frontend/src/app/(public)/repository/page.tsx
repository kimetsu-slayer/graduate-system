import { RepositoryBrowser } from "@/components/repository/repository-browser";

export default function RepositoryPage() {
  return (
    <>
      <header className="public-information-header">
        <div className="public-body-frame">
          <p className="public-body-eyebrow">EARIST Graduate School</p>
          <div className="public-information-header__layout">
            <h1 className="public-information-title">Research Repository</h1>
            <p className="public-information-lead">
              Explore approved graduate theses, dissertations, abstracts,
              citations, and validated research instruments from EARIST.
            </p>
          </div>
        </div>
      </header>

      <section aria-label="Repository catalog" className="public-body-section">
        <div className="public-body-frame">
          <RepositoryBrowser
            title="Published Research & Instruments Catalog"
            description="Browse approved graduate manuscripts and validated research instruments. Institutional sign-in is required for full-text and instrument file downloads."
          />
        </div>
      </section>
    </>
  );
}
