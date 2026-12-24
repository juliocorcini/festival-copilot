/**
 * Minimal guide module (Step 03). Public route — no onboarding required.
 *
 * Routes:
 *   /f/:slug/guide          → guide index (list of articles)
 *   /f/:slug/guide/:article → single article view
 *
 * This is the foundational module under an internal flag. The real catalog
 * and full screen arrive in Steps 04 and 05 respectively. For now, a single
 * local test article proves the route and context isolation work.
 *
 * Guide context is separate from the music context: a `guide:slug` edition key
 * in the companion store tracks guide-only progress without loading the musical
 * lineup (LEIA 01/03 isolation).
 */
import { useParams, useNavigate, Link } from "react-router-dom";
import { StackHeader } from "../../app/StackHeader";
import { useT } from "../../i18n";
import { useLanguage } from "../../app/settings";

/** Internal flag — the guide module is minimal in Step 03. */
const GUIDE_ENABLED = true;

/** Local test article for Step 03 (catalog arrives in Step 04). */
const TEST_ARTICLES: Record<string, { title: Record<string, string>; body: Record<string, string> }> = {
  "getting-started": {
    title: {
      en: "Getting started at the festival",
      pt: "Começando no festival",
    },
    body: {
      en: "Welcome to the festival guide! This is a test article for the minimal guide module. The full catalog with real content will be available soon.",
      pt: "Bem-vindo ao guia do festival! Este é um artigo de teste do módulo mínimo do guia. O catálogo completo com conteúdo real estará disponível em breve.",
    },
  },
};

export function GuideScreen(): JSX.Element {
  const { slug, article } = useParams<{ slug: string; article?: string }>();
  const t = useT();

  if (!GUIDE_ENABLED) {
    return (
      <>
        <StackHeader title={t("guide.title")} backTo="/" />
        <div className="screen">
          <div className="state">
            <span className="ms">auto_stories</span>
            <p>{t("guide.articleNotFound")}</p>
          </div>
        </div>
      </>
    );
  }

  if (article) {
    return <GuideArticle slug={slug!} articleSlug={article} />;
  }

  return <GuideIndex slug={slug!} />;
}

function GuideIndex({ slug }: { slug: string }): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const { language } = useLanguage();
  const lang = language === "pt" ? "pt" : "en";

  return (
    <>
      <StackHeader title={t("guide.title")} backTo="/" />
      <div className="screen">
        {/* Public banner: invite the user to set up their festival. */}
        <button
          className="glass info-note"
          style={{ marginBottom: 16, cursor: "pointer", width: "100%", textAlign: "left" }}
          onClick={() => navigate("/onboarding")}
          data-testid="guide-setup-banner"
        >
          <span className="ms" style={{ color: "var(--accent)", fontSize: 18 }}>festival</span>
          <div>{t("guide.publicBanner")}</div>
        </button>

        <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 12 }}>{t("guide.explore")}</h2>

        <div className="ob-options">
          {Object.entries(TEST_ARTICLES).map(([key, art]) => (
            <Link
              key={key}
              to={`/f/${slug}/guide/${key}`}
              className="opt"
              style={{ textDecoration: "none" }}
            >
              <span className="opt-ico">
                <span className="ms">article</span>
              </span>
              <span className="opt-main">
                <span className="opt-title">{art.title[lang] ?? art.title.en}</span>
              </span>
              <span className="ms">chevron_right</span>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}

function GuideArticle({ slug, articleSlug }: { slug: string; articleSlug: string }): JSX.Element {
  const t = useT();
  const { language } = useLanguage();
  const lang = language === "pt" ? "pt" : "en";
  const article = TEST_ARTICLES[articleSlug];

  if (!article) {
    return (
      <>
        <StackHeader title={t("guide.title")} backTo={`/f/${slug}/guide`} />
        <div className="screen">
          <div className="state">
            <span className="ms">search_off</span>
            <p>{t("guide.articleNotFound")}</p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <StackHeader title={article.title[lang] ?? article.title.en} backTo={`/f/${slug}/guide`} />
      <div className="screen" style={{ padding: 16 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.2, marginBottom: 16 }}>
          {article.title[lang] ?? article.title.en}
        </h1>
        <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--ink)" }}>
          {article.body[lang] ?? article.body.en}
        </p>
      </div>
    </>
  );
}
