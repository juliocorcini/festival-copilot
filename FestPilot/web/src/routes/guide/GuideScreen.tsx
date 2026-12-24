/**
 * Minimal guide module (Step 03). Public route — no onboarding required.
 *
 * Routes:
 *   /f/:slug/guide          → guide index (list of articles)
 *   /f/:slug/guide/:article → single article view
 *
 * The guide catalog is loaded from the companion store or a network source
 * in Step 04. For Step 03, a small set of test articles is available only
 * when an internal test flag is active (`__fp_guide_test` in localStorage).
 * The flag is never set by the app itself — only by test harnesses (Vitest,
 * Playwright). Production users see the "coming soon" state.
 *
 * Guide context is separate from the music context: a `guide:slug` edition key
 * in the companion store tracks guide-only progress without loading the musical
 * lineup (LEIA 01/03 isolation).
 */
import { useParams, useNavigate, Link } from "react-router-dom";
import { StackHeader } from "../../app/StackHeader";
import { useT } from "../../i18n";
import { useLanguage } from "../../app/settings";

/** Runtime test flag: only enabled by E2E/unit test harnesses, never by the app. */
function isGuideTestMode(): boolean {
  try {
    return localStorage.getItem("__fp_guide_test") === "1";
  } catch {
    return false;
  }
}

/** Step 03 test articles — only accessible when the test flag is active. */
function getTestArticles(): Record<string, { title: Record<string, string>; body: Record<string, string> }> {
  if (!isGuideTestMode()) return {};
  return {
    "getting-started": {
      title: { en: "Getting started at the festival", pt: "Começando no festival" },
      body: {
        en: "Welcome to the festival guide! This is a test article for the minimal guide module. The full catalog with real content will be available soon.",
        pt: "Bem-vindo ao guia do festival! Este é um artigo de teste do módulo mínimo do guia. O catálogo completo com conteúdo real estará disponível em breve.",
      },
    },
  };
}

export function GuideScreen(): JSX.Element {
  const { slug, article } = useParams<{ slug: string; article?: string }>();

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
  const articles = Object.entries(getTestArticles());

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

        {articles.length > 0 ? (
          <>
            <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 12 }}>{t("guide.explore")}</h2>
            <div className="ob-options">
              {articles.map(([key, art]) => (
                <Link
                  key={key}
                  to={`/f/${slug}/guide/${key}`}
                  className="opt"
                  style={{ textDecoration: "none" }}
                  data-testid={`guide-article-${key}`}
                >
                  <span className="opt-ico"><span className="ms">article</span></span>
                  <span className="opt-main">
                    <span className="opt-title">{art.title[lang] ?? art.title.en}</span>
                  </span>
                  <span className="ms">chevron_right</span>
                </Link>
              ))}
            </div>
          </>
        ) : (
          <div className="state">
            <span className="ms" style={{ fontSize: 48 }}>auto_stories</span>
            <h2>{t("guide.title")}</h2>
            <p>{t("guide.articleNotFound")}</p>
          </div>
        )}
      </div>
    </>
  );
}

function GuideArticle({ slug, articleSlug }: { slug: string; articleSlug: string }): JSX.Element {
  const t = useT();
  const { language } = useLanguage();
  const lang = language === "pt" ? "pt" : "en";
  const articles = getTestArticles();
  const article = articles[articleSlug];

  if (!article) {
    // Localized recovery for invalid slugs — no redirect loop, just an honest error.
    return (
      <>
        <StackHeader title={t("guide.title")} backTo={`/f/${slug}/guide`} />
        <div className="screen">
          <div className="state">
            <span className="ms" style={{ fontSize: 48 }}>search_off</span>
            <h2>{t("guide.articleNotFound")}</h2>
            <Link to={`/f/${slug}/guide`} className="btn btn-ghost" style={{ marginTop: 16 }}>
              {t("guide.back")}
            </Link>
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
