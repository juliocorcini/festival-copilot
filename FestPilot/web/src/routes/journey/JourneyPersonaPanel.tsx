/**
 * Journey persona panel — visual, short, optional questions.
 *
 * Displays 4 questions as cards with icon options. All questions are optional —
 * "not sure" and "skip" are always available. Answers HIGHLIGHT content
 * (collapsed sections with reasons) but NEVER hide critical information.
 *
 * Reuses existing onboarding data when available (accommodation, transport).
 */

import { useCallback, useState } from "react";
import {
  PERSONA_QUESTIONS,
  type JourneyPersona,
  type PersonaQuestion,
} from "../../domain/journeyPersona";
import { JOURNEY_ASSET_BASE } from "../../domain/journeyAssets";
import type { TranslateFn } from "../../i18n";

/** Single ambient image for the persona card — NOT repeated per question.
 * Uses gathering-night to avoid duplicating the CH-1 prep cover (ch-prep-luggage). */
const PERSONA_BG_IMAGE = `${JOURNEY_ASSET_BASE}/gathering-night.webp`;

interface Props {
  persona: JourneyPersona;
  onSubmit: (persona: JourneyPersona) => void;
  onSkip: () => void;
  t: TranslateFn;
}

export function JourneyPersonaPanel({ persona, onSubmit, onSkip, t }: Props): JSX.Element {
  const [answers, setAnswers] = useState<JourneyPersona>({ ...persona });
  const [step, setStep] = useState(0);
  const question = PERSONA_QUESTIONS[step];
  const isLast = step === PERSONA_QUESTIONS.length - 1;

  const handleSelect = useCallback((questionId: keyof JourneyPersona, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    if (isLast) {
      onSubmit({ ...answers, [questionId]: value });
    } else {
      setStep((s) => s + 1);
    }
  }, [isLast, onSubmit, answers]);

  const handleBack = useCallback(() => {
    if (step > 0) setStep((s) => s - 1);
  }, [step]);

  return (
    <div className="journey-persona" role="region" aria-label={t("journey.personalize")}>
      {/* Ambient contextual image — single photo, not repeated per question */}
      <div className="journey-persona-ambient">
        <img
          src={PERSONA_BG_IMAGE}
          alt=""
          className="journey-persona-ambient-img"
          loading="eager"
          width={640}
          height={427}
        />
        <div className="journey-persona-ambient-fade" />
      </div>

      <div className="journey-persona-card glass">
        <div className="journey-persona-header">
          <span className="ms" style={{ fontSize: 24, color: "var(--accent)" }}>tune</span>
          <div>
            <h3 className="journey-persona-title">{t("journey.personalize")}</h3>
            <p className="journey-persona-intro">{t("journey.persona.intro")}</p>
          </div>
        </div>

        {/* Progress dots */}
        <div className="journey-persona-dots">
          {PERSONA_QUESTIONS.map((_, i) => (
            <span
              key={i}
              className={`journey-persona-dot ${i === step ? "active" : i < step ? "done" : ""}`}
            />
          ))}
        </div>

        {/* Question */}
        <QuestionCard
          question={question}
          currentValue={answers[question.id] as string}
          onSelect={(value) => handleSelect(question.id, value)}
          t={t}
        />

        {/* Navigation */}
        <div className="journey-persona-nav">
          {step > 0 && (
            <button className="btn btn-ghost journey-persona-back" onClick={handleBack}>
              <span className="ms" style={{ fontSize: 18 }}>arrow_back</span>
            </button>
          )}
          <button className="btn btn-ghost journey-persona-skip" onClick={onSkip}>
            {t("journey.skipPersona")}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Question card
// ---------------------------------------------------------------------------

function QuestionCard({
  question, currentValue, onSelect, t,
}: {
  question: PersonaQuestion;
  currentValue: string;
  onSelect: (value: string) => void;
  t: TranslateFn;
}): JSX.Element {
  return (
    <div className="journey-question">
      <h4 className="journey-question-title">
        <span className="ms" style={{ fontSize: 20, color: "var(--accent)" }}>{question.icon}</span>
        {t(question.titleKey as Parameters<typeof t>[0])}
      </h4>
      <div className="journey-question-options" role="radiogroup">
        {question.options.map((opt) => (
          <button
            key={opt.value}
            role="radio"
            aria-checked={currentValue === opt.value}
            className={`journey-option ${currentValue === opt.value ? "selected" : ""}`}
            onClick={() => onSelect(opt.value)}
          >
            <span className="ms journey-option-icon" aria-hidden="true">{opt.icon}</span>
            <span className="journey-option-label">
              {t(opt.labelKey as Parameters<typeof t>[0])}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
