import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  gradeOptions,
  assistantInstructionMaxLength,
  validateAssistantInstruction,
  validateCustomSubjectName,
  validateLessonRequest,
  validateRegistration,
  validateSignIn
} from '../shared/validation.js';
import { buildLessonPlan, gradeLabel, lessonPlanContent, minutesLabel, subjectLabel, supportedLanguages } from '../shared/lessonTemplates.js';
import * as apiClient from './apiClient.js';
import { apiRequest } from './apiClient.js';
import { translations } from './translations.js';
import './styles.css';

const otherSubjectChoice = '__other__';
const languageStorageKey = 'teacher-assistant-language';
const emptyRegistration = { firstName: '', lastName: '', email: '', password: '' };
const emptySignIn = { email: '', password: '' };

const LanguageContext = createContext({ language: 'en', t: translations.en });
const useLanguage = () => useContext(LanguageContext);

function initialLanguage() {
  const savedLanguage = window.localStorage.getItem(languageStorageKey);
  if (supportedLanguages.includes(savedLanguage)) return savedLanguage;
  const browserLanguage = (navigator.language ?? '').slice(0, 2);
  return supportedLanguages.includes(browserLanguage) ? browserLanguage : 'kk';
}

function errorText(t, code) {
  return t.errors[code] ?? t.errors.unknown;
}

// Status messages are kept as { key, params } so they re-render in a newly chosen language.
function formatMessage(t, language, message) {
  const params = message.params ?? {};
  const values = {
    ...params,
    subject: params.subject === undefined ? undefined : subjectLabel(params.subject, language),
    grade: params.grade === undefined ? undefined : gradeLabel(params.grade, language),
    count: params.count === undefined ? undefined : t.planner.stageCount(params.count),
    reason: params.reasonCode ? errorText(t, params.reasonCode) : ''
  };
  return t.status[message.key].replace(/\{(\w+)\}/g, (placeholder, name) => values[name] ?? placeholder);
}

// The subject picker stores a list choice (a subject id) plus free text for "Other".
// These convert between that picker state and the API's subject objects.
function splitSubject(subject) {
  if (!subject) return { subjectChoice: '', customSubject: '' };
  return subject.isCustom
    ? { subjectChoice: otherSubjectChoice, customSubject: subject.name }
    : { subjectChoice: String(subject.id), customSubject: '' };
}

function subjectInput(subjectChoice, customSubject) {
  if (subjectChoice === otherSubjectChoice) return { name: customSubject.trim() };
  return subjectChoice ? { id: Number(subjectChoice) } : null;
}

function usePageTitle(pageTitle) {
  useEffect(() => {
    document.title = `${pageTitle} - Teacher Assistant`;
  }, [pageTitle]);
}

function StatusMessage({ message, isError = false }) {
  const { language, t } = useLanguage();
  return (
    <div
      className={`status-message${isError ? ' status-error' : ''}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      {formatMessage(t, language, message)}
    </div>
  );
}

function FieldError({ id, code }) {
  const { t } = useLanguage();
  if (!code) return null;
  return <p className="field-error" id={id}>{t.errorPrefix}: {errorText(t, code)}</p>;
}

function TextField({ id, label, errorCode, inputRef, ...inputProps }) {
  const errorId = `${id}-error`;
  return (
    <div className="field-group">
      <label htmlFor={id}>{label}</label>
      <input
        ref={inputRef}
        id={id}
        aria-invalid={errorCode ? 'true' : 'false'}
        aria-describedby={errorCode ? errorId : undefined}
        {...inputProps}
      />
      <FieldError id={errorId} code={errorCode} />
    </div>
  );
}

function LanguageSwitcher({ language, onLanguageChange }) {
  const { t } = useLanguage();
  return (
    <nav className="language-switcher" aria-label={t.languagePicker}>
      {supportedLanguages.map((languageCode) => (
        <button
          key={languageCode}
          className="language-button"
          type="button"
          lang={languageCode}
          aria-pressed={language === languageCode ? 'true' : 'false'}
          onClick={() => onLanguageChange(languageCode)}
        >
          {translations[languageCode].languageName}
        </button>
      ))}
    </nav>
  );
}

function AuthPanel({ initialMode, initialMessage, onAuthenticated }) {
  const { t } = useLanguage();
  const [mode, setMode] = useState(initialMode);
  const [registration, setRegistration] = useState(emptyRegistration);
  const [signIn, setSignIn] = useState(emptySignIn);
  const [fieldErrors, setFieldErrors] = useState({});
  const [authMessage, setAuthMessage] = useState(initialMessage);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const formRef = useRef(null);
  const isRegistering = mode === 'register';

  function switchMode(nextMode) {
    setMode(nextMode);
    setFieldErrors({});
    setAuthMessage({ key: nextMode === 'register' ? 'authRegister' : 'authSignIn' });
  }

  // Re-validate an edited field so its error clears as soon as the value becomes valid.
  function updateField(fieldName, fieldValue) {
    const nextValues = { ...(isRegistering ? registration : signIn), [fieldName]: fieldValue };
    (isRegistering ? setRegistration : setSignIn)(nextValues);
    if (fieldErrors[fieldName]) {
      const { fieldErrors: nextErrors } = isRegistering ? validateRegistration(nextValues) : validateSignIn(nextValues);
      setFieldErrors((currentErrors) => ({ ...currentErrors, [fieldName]: nextErrors[fieldName] }));
    }
  }

  function focusFirstInvalidField(errors) {
    const firstFieldName = Object.keys(errors).find((fieldName) => errors[fieldName]);
    formRef.current?.querySelector(`[name="${firstFieldName}"]`)?.focus();
  }

  async function submitAuth(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const { values, fieldErrors: validationErrors } = isRegistering
      ? validateRegistration(registration)
      : validateSignIn(signIn);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setAuthMessage({ key: 'checkFields', isError: true });
      focusFirstInvalidField(validationErrors);
      return;
    }

    setIsSubmitting(true);
    setAuthMessage({ key: isRegistering ? 'creating' : 'signingIn' });
    try {
      const { user } = await (isRegistering ? apiClient.register(values) : apiClient.signIn(values));
      onAuthenticated(user, { key: isRegistering ? 'welcomeNew' : 'welcomeBack', params: { name: user.firstName } });
    } catch (error) {
      // The server does not say which of the two was wrong, so the error goes under the password field.
      const nextFieldErrors = error.code === 'wrongCredentials' ? { password: 'wrongCredentials' } : error.fieldErrors ?? {};
      setFieldErrors(nextFieldErrors);
      setAuthMessage({ key: 'plainError', params: { reasonCode: error.code }, isError: true });
      focusFirstInvalidField(nextFieldErrors);
      setIsSubmitting(false);
    }
  }

  return (
    <section className="planner auth-panel" aria-labelledby="auth-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t.auth.panelEyebrow}</p>
          <h2 id="auth-title">{isRegistering ? t.auth.registerTitle : t.auth.signInTitle}</h2>
        </div>
        <button
          className="link-button"
          type="button"
          onClick={() => switchMode(isRegistering ? 'signin' : 'register')}
        >
          {isRegistering ? t.auth.toSignIn : t.auth.toRegister}
        </button>
      </div>

      <form className="auth-form" ref={formRef} onSubmit={submitAuth} noValidate>
        {isRegistering && (
          <>
            <TextField
              id="first-name-input"
              name="firstName"
              label={t.auth.firstName}
              type="text"
              autoComplete="given-name"
              maxLength={50}
              value={registration.firstName}
              onChange={(event) => updateField('firstName', event.target.value)}
              errorCode={fieldErrors.firstName}
            />
            <TextField
              id="last-name-input"
              name="lastName"
              label={t.auth.lastName}
              type="text"
              autoComplete="family-name"
              maxLength={50}
              value={registration.lastName}
              onChange={(event) => updateField('lastName', event.target.value)}
              errorCode={fieldErrors.lastName}
            />
          </>
        )}
        <TextField
          id="email-input"
          name="email"
          label={t.auth.email}
          type="email"
          autoComplete="email"
          maxLength={120}
          value={isRegistering ? registration.email : signIn.email}
          onChange={(event) => updateField('email', event.target.value)}
          errorCode={fieldErrors.email}
        />
        <TextField
          id="password-input"
          name="password"
          label={t.auth.password}
          type="password"
          autoComplete={isRegistering ? 'new-password' : 'current-password'}
          maxLength={72}
          value={isRegistering ? registration.password : signIn.password}
          onChange={(event) => updateField('password', event.target.value)}
          errorCode={fieldErrors.password}
        />
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? t.auth.wait : isRegistering ? t.auth.registerButton : t.auth.signInButton}
          </button>
        </div>
      </form>

      <StatusMessage message={authMessage} isError={Boolean(authMessage.isError)} />
    </section>
  );
}

function AuthPage({ notice, start, onAuthenticated }) {
  const { language, t } = useLanguage();
  usePageTitle(t.pageTitles.auth);

  return (
    <main className="page-shell page-content auth-page">
      <section className="hero" aria-labelledby="page-title">
        <h1 id="page-title">{t.auth.heading}</h1>
        <p className="hero-copy">{t.auth.intro}</p>
      </section>
      {notice && (
        <div className="status-message status-error" role="alert">
          {t.errorPrefix}: {formatMessage(t, language, notice)}
        </div>
      )}
      <AuthPanel
        initialMode={start.mode}
        initialMessage={start.message}
        onAuthenticated={onAuthenticated}
      />
    </main>
  );
}

// A list of default subjects plus "Other", which reveals a text field for the teacher's own subject.
function SubjectPicker({ subjects, subjectChoice, customSubject, onChoiceChange, onCustomChange, errorCode, disabled }) {
  const { language, t } = useLanguage();
  const isOther = subjectChoice === otherSubjectChoice;
  const customInputRef = useRef(null);
  const wasOtherRef = useRef(isOther);

  // Move focus into the new text field only when the teacher switches to "Other".
  useEffect(() => {
    if (isOther && !wasOtherRef.current) customInputRef.current?.focus();
    wasOtherRef.current = isOther;
  }, [isOther]);

  return (
    <>
      <div className="field-group">
        <label htmlFor="subject-select">{t.planner.subject}</label>
        <select
          id="subject-select"
          name={isOther ? 'subjectChoice' : 'subject'}
          value={subjectChoice}
          onChange={(event) => onChoiceChange(event.target.value)}
          disabled={disabled}
          aria-invalid={errorCode && !isOther ? 'true' : 'false'}
          aria-describedby={errorCode && !isOther ? 'subject-select-error' : undefined}
        >
          {!subjectChoice && <option value="">{t.planner.selectSubject}</option>}
          {subjects.map((subject) => (
            <option key={subject.id} value={String(subject.id)}>{subjectLabel(subject, language)}</option>
          ))}
          <option value={otherSubjectChoice}>{t.planner.otherSubject}</option>
        </select>
        {!isOther && <FieldError id="subject-select-error" code={errorCode} />}
      </div>
      {isOther && (
        <TextField
          id="custom-subject-input"
          inputRef={customInputRef}
          name="subject"
          label={t.planner.customSubject}
          type="text"
          maxLength={50}
          placeholder={t.planner.customSubjectPlaceholder}
          value={customSubject}
          onChange={(event) => onCustomChange(event.target.value)}
          disabled={disabled}
          errorCode={errorCode}
        />
      )}
    </>
  );
}

// Short-term plans write the date as DD.MM.YYYY in every language.
function formatLessonDate(dateValue) {
  const date = dateValue ? new Date(dateValue) : new Date();
  const twoDigits = (number) => String(number).padStart(2, '0');
  return `${twoDigits(date.getDate())}.${twoDigits(date.getMonth() + 1)}.${date.getFullYear()}`;
}

function teacherFullName(user, language) {
  return language === 'en' ? `${user.firstName} ${user.lastName}` : `${user.lastName} ${user.firstName}`;
}

// Consecutive stages of the same phase form one table body; plans saved before phases existed form one group.
function groupStagesByPhase(modules) {
  const groups = [];
  for (const module of modules) {
    const phase = module.phase ?? null;
    const lastGroup = groups.at(-1);
    if (lastGroup && lastGroup.phase === phase) lastGroup.modules.push(module);
    else groups.push({ phase, modules: [module] });
  }
  return groups;
}

function BlankCell() {
  const { t } = useLanguage();
  return <td className="blank-cell"><span className="visually-hidden">{t.planner.document.blank}</span></td>;
}

function HeaderRow({ label, children }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      {children ? <td>{children}</td> : <BlankCell />}
    </tr>
  );
}

// Renders a plan in the short-term plan (ҚМЖ) layout: a details table, the lesson-flow table and homework.
// Fields the system does not know (unit, attendance, curriculum code) stay blank for the teacher to fill in.
function LessonPlanDocument({ plan, subject, request, teacher, createdAt, headingRef }) {
  const { language, t } = useLanguage();
  const labels = t.planner.document;
  const totalMinutes = plan.modules.reduce((sum, module) => sum + module.minutes, 0);
  const lessonDate = formatLessonDate(createdAt);

  return (
    <>
      <article className="lesson-plan">
        <p className="lesson-plan-kind">{labels.kind}</p>
        <h3 ref={headingRef} tabIndex={headingRef ? '-1' : undefined}>{request.topic}</h3>
        <p className="lesson-subject">
          {subjectLabel(subject, language)} | {gradeLabel(request.grade, language)} | {minutesLabel(totalMinutes, language)}
        </p>

        <table className="plan-details-table">
          <caption className="visually-hidden">{labels.headerCaption}</caption>
          <tbody>
            <HeaderRow label={labels.section} />
            <HeaderRow label={labels.teacher}>{teacherFullName(teacher, language)}</HeaderRow>
            <HeaderRow label={labels.date}>{lessonDate}</HeaderRow>
            <HeaderRow label={labels.subject}>{subjectLabel(subject, language)}</HeaderRow>
            <HeaderRow label={labels.grade}>{gradeLabel(request.grade, language)}</HeaderRow>
            <HeaderRow label={labels.present} />
            <HeaderRow label={labels.absent} />
            <HeaderRow label={labels.topic}>{request.topic}</HeaderRow>
            <HeaderRow label={labels.curriculumObjectives}>{plan.curriculumObjectives}</HeaderRow>
            <HeaderRow label={labels.lessonGoal}>{plan.lessonGoal}</HeaderRow>
            <HeaderRow label={labels.values}>{labels.valuesText}</HeaderRow>
          </tbody>
        </table>

        <h4>{t.planner.lessonFlow}</h4>
        <div className="table-scroll" role="region" aria-label={labels.flowCaption} tabIndex="0">
          <table className="plan-flow-table">
            <caption className="visually-hidden">{labels.flowCaption}</caption>
            <thead>
              <tr>
                <th scope="col">{labels.stageColumn}</th>
                <th scope="col">{labels.teacherColumn}</th>
                <th scope="col">{labels.studentColumn}</th>
                <th scope="col">{labels.assessmentColumn}</th>
                <th scope="col">{labels.resourcesColumn}</th>
              </tr>
            </thead>
            {groupStagesByPhase(plan.modules).map((group, groupIndex) => (
              <tbody key={group.phase ?? groupIndex}>
                {group.phase && (
                  <tr className="phase-row">
                    <th scope="rowgroup" colSpan="5">{labels.phases[group.phase]}</th>
                  </tr>
                )}
                {group.modules.map((module) => (
                  <tr key={module.id}>
                    <th scope="row" className="stage-cell">
                      <span className="stage-title">{module.title}</span>
                      <span className="stage-meta">{minutesLabel(module.minutes, language)}</span>
                      {module.thinkingLevel && <span className="stage-level">{module.thinkingLevel}</span>}
                      {module.objectives && <span className="stage-goal">{labels.stageGoal}: {module.objectives}</span>}
                    </th>
                    <td>{module.teacherActivity}</td>
                    <td>{module.studentActivity}</td>
                    <td>{module.assessment}</td>
                    <td>{module.resources}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>

        <table className="plan-details-table plan-homework-table">
          <tbody>
            <HeaderRow label={labels.homework}>{plan.homework}</HeaderRow>
          </tbody>
        </table>
      </article>
      <div className="plan-actions plan-print-action">
        <button className="button button-secondary" type="button" onClick={() => window.print()}>{labels.print}</button>
      </div>
    </>
  );
}

// Maps a plan from the API to the shape LessonPlanDocument renders.
function toPlanDocument(lessonPlan) {
  return {
    curriculumObjectives: lessonPlan.curriculumObjectives,
    lessonGoal: lessonPlan.lessonGoal,
    homework: lessonPlan.homework,
    modules: lessonPlan.modules.map((module) => ({
      id: module.id,
      phase: module.phase,
      title: module.title,
      thinkingLevel: module.thinkingLevel,
      objectives: module.objectives,
      minutes: module.durationMinutes,
      teacherActivity: module.activity,
      studentActivity: module.studentActivity,
      assessment: module.assessment,
      resources: module.resources
    }))
  };
}

// The AI assistant panel: the teacher describes a change, the server edits and saves the plan
// with Claude, and the updated plan replaces the one on screen. Each change can be undone.
function PlanAssistant({ lessonPlan, onPlanUpdated }) {
  const { language, t } = useLanguage();
  const labels = t.assistant;
  const [instruction, setInstruction] = useState('');
  const [instructionError, setInstructionError] = useState('');
  const [conversation, setConversation] = useState([]);
  const [previousPlans, setPreviousPlans] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const instructionRef = useRef(null);
  const isBusy = isSending || isUndoing;

  function addConversationEntry(role, text) {
    setConversation((entries) => [...entries, { id: entries.length + 1, role, text }]);
  }

  function handleInstructionChange(event) {
    setInstruction(event.target.value);
    if (instructionError) setInstructionError(validateAssistantInstruction(event.target.value).error);
  }

  function applySuggestion(suggestion) {
    setInstruction(suggestion);
    setInstructionError('');
    instructionRef.current?.focus();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isBusy) return;
    const { value, error } = validateAssistantInstruction(instruction);
    setInstructionError(error);
    if (error) {
      instructionRef.current?.focus();
      return;
    }

    setIsSending(true);
    setFeedback({ key: 'sending' });
    addConversationEntry('teacher', value);
    try {
      const { lessonPlan: updatedPlan, reply } = await apiRequest(`/api/lesson-plans/${lessonPlan.id}/assistant`, {
        method: 'POST',
        body: { instruction: value, language }
      });
      setPreviousPlans((plans) => [...plans, lessonPlan]);
      addConversationEntry('assistant', reply || labels.applied);
      setInstruction('');
      setFeedback({ key: 'applied' });
      onPlanUpdated(updatedPlan);
    } catch (error) {
      if (error.fieldErrors?.instruction) setInstructionError(error.fieldErrors.instruction);
      setFeedback({ key: 'failed', reasonCode: error.code, isError: true });
    } finally {
      setIsSending(false);
    }
  }

  async function undoLastChange() {
    if (isBusy || previousPlans.length === 0) return;
    const previousPlan = previousPlans[previousPlans.length - 1];
    setIsUndoing(true);
    try {
      const { lessonPlan: restoredPlan } = await apiRequest(`/api/lesson-plans/${lessonPlan.id}`, {
        method: 'PUT',
        body: { content: lessonPlanContent(previousPlan) }
      });
      setPreviousPlans((plans) => plans.slice(0, -1));
      setFeedback({ key: 'undone' });
      onPlanUpdated(restoredPlan);
    } catch (error) {
      setFeedback({ key: 'failed', reasonCode: error.code, isError: true });
    } finally {
      setIsUndoing(false);
    }
  }

  const feedbackText = feedback && labels[feedback.key].replace('{reason}', () => errorText(t, feedback.reasonCode));

  return (
    <section className="plan-assistant" aria-labelledby="plan-assistant-title">
      <h3 id="plan-assistant-title">{labels.title}</h3>
      <p className="plan-assistant-intro">{labels.intro}</p>

      <div className="assistant-conversation" role="log" aria-label={labels.conversationLabel} tabIndex="0">
        {conversation.length === 0 ? (
          <p className="assistant-empty">{labels.emptyConversation}</p>
        ) : (
          <ol className="assistant-messages">
            {conversation.map((entry) => (
              <li key={entry.id} className={`assistant-message assistant-message-${entry.role}`}>
                <span className="assistant-role">{entry.role === 'teacher' ? labels.teacherRole : labels.assistantRole}</span>
                <p>{entry.text}</p>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="assistant-suggestions" role="group" aria-label={labels.suggestionsLabel}>
        {labels.suggestions.map((suggestion) => (
          <button key={suggestion} className="suggestion-button" type="button" onClick={() => applySuggestion(suggestion)} disabled={isBusy}>
            {suggestion}
          </button>
        ))}
      </div>

      <form className="assistant-form" onSubmit={handleSubmit} noValidate>
        <div className="field-group">
          <label htmlFor="assistant-instruction">{labels.instructionLabel}</label>
          <textarea
            ref={instructionRef}
            id="assistant-instruction"
            name="instruction"
            rows="3"
            maxLength={assistantInstructionMaxLength}
            placeholder={labels.instructionPlaceholder}
            value={instruction}
            onChange={handleInstructionChange}
            aria-invalid={instructionError ? 'true' : 'false'}
            aria-describedby={instructionError ? 'assistant-instruction-hint assistant-instruction-error' : 'assistant-instruction-hint'}
            aria-required="true"
          />
          <p className="field-hint" id="assistant-instruction-hint">{labels.instructionHint}</p>
          <FieldError id="assistant-instruction-error" code={instructionError} />
        </div>
        <div className="plan-actions">
          <button className="button button-primary" type="submit" disabled={isBusy}>
            {isSending ? labels.sending : labels.send}
          </button>
          {previousPlans.length > 0 && (
            <button className="button button-secondary" type="button" onClick={undoLastChange} disabled={isBusy}>
              {isUndoing ? labels.undoing : labels.undo}
            </button>
          )}
        </div>
      </form>

      <p
        className={`assistant-feedback${feedback?.isError ? ' assistant-feedback-error' : ''}`}
        role={feedback?.isError ? 'alert' : 'status'}
        aria-live={feedback?.isError ? 'assertive' : 'polite'}
      >
        {feedbackText}
      </p>
    </section>
  );
}

function LessonPlanner({ user, initialMessage, onUserUpdated }) {
  const { language, t } = useLanguage();
  const [subjectChoice, setSubjectChoice] = useState(() => splitSubject(user.subject).subjectChoice);
  const [customSubject, setCustomSubject] = useState(() => splitSubject(user.subject).customSubject);
  const [subjects, setSubjects] = useState([]);
  const [subjectError, setSubjectError] = useState('');
  const [isSavingSubject, setIsSavingSubject] = useState(false);
  const [grade, setGrade] = useState('');
  const [gradeError, setGradeError] = useState('');
  const [topic, setTopic] = useState('');
  const [topicError, setTopicError] = useState('');
  const [plans, setPlans] = useState([]);
  const [planTexts, setPlanTexts] = useState({ curriculumObjectives: '', lessonGoal: '', homework: '' });
  const [planCreatedAt, setPlanCreatedAt] = useState(null);
  const [savedPlans, setSavedPlans] = useState([]);
  const [currentView, setCurrentView] = useState('generate');
  const [selectedSavedPlan, setSelectedSavedPlan] = useState(null);
  const [savedPlanToOpenId, setSavedPlanToOpenId] = useState('');
  const [pendingDeletePlan, setPendingDeletePlan] = useState(null);
  const [savedPlansError, setSavedPlansError] = useState('');
  const [savedPlanError, setSavedPlanError] = useState('');
  const [lastRequest, setLastRequest] = useState(null);
  const [planSubject, setPlanSubject] = useState(null);
  // The saved copy of the plan on the generate view, kept so the AI assistant can edit it.
  const [generatedPlan, setGeneratedPlan] = useState(null);
  // Once the assistant has changed a plan, switching the site language no longer rebuilds it
  // from the template, which would throw the teacher's changes away.
  const [isGeneratedPlanEdited, setIsGeneratedPlanEdited] = useState(false);
  const [statusMessage, setStatusMessage] = useState(initialMessage);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSavedPlans, setIsLoadingSavedPlans] = useState(false);
  const [isLoadingSavedPlan, setIsLoadingSavedPlan] = useState(false);
  const [deletingPlanId, setDeletingPlanId] = useState('');
  const [shouldFocusPlansHeading, setShouldFocusPlansHeading] = useState(false);
  const formRef = useRef(null);
  const savedPlansHeadingRef = useRef(null);
  const savedPlanDetailHeadingRef = useRef(null);
  const savedPlanFeedbackRef = useRef(null);
  const deleteConfirmationRef = useRef(null);
  const deleteTriggerRef = useRef(null);
  const recordCount = lastRequest ? t.planner.stageCount(plans.length) : t.planner.noPlans;

  // The default subject list comes from the subjects table.
  useEffect(() => {
    apiRequest('/api/subjects')
      .then(({ subjects: curriculumSubjects }) => setSubjects(curriculumSubjects))
      .catch((error) => setStatusMessage({ key: 'subjectsFailed', params: { reasonCode: error.code } }));
  }, []);

  // Default subjects save right away; "Other" waits until the typed subject is used to generate a plan.
  async function handleSubjectChoiceChange(nextChoice) {
    setSubjectChoice(nextChoice);
    setSubjectError('');
    if (nextChoice === otherSubjectChoice) {
      setStatusMessage({ key: 'typeSubject' });
      return;
    }
    const chosenSubject = subjects.find((subject) => String(subject.id) === nextChoice);
    if (!chosenSubject) {
      setSubjectError('subjectRequired');
      return;
    }
    if (chosenSubject.id === user.subject?.id) return;

    setIsSavingSubject(true);
    setStatusMessage({ key: 'savingSubject', params: { subject: chosenSubject } });
    try {
      const { user: updatedUser } = await apiRequest('/api/me/subject', { method: 'PUT', body: { subject: { id: chosenSubject.id } } });
      onUserUpdated(updatedUser);
      setStatusMessage({ key: 'subjectSaved', params: { subject: updatedUser.subject } });
    } catch (error) {
      setSubjectError(error.fieldErrors.subject ?? '');
      setStatusMessage({ key: 'subjectSaveFailed', params: { reasonCode: error.code } });
    } finally {
      setIsSavingSubject(false);
    }
  }

  function handleCustomSubjectChange(nextCustom) {
    setCustomSubject(nextCustom);
    if (subjectError) setSubjectError(validateCustomSubjectName(nextCustom.trim()));
  }

  function handleGradeChange(event) {
    const nextGrade = event.target.value;
    setGrade(nextGrade);
    setGradeError(gradeOptions.includes(nextGrade) ? '' : 'gradeInvalid');
  }

  function handleTopicChange(event) {
    setTopic(event.target.value);
    if (topicError) setTopicError(event.target.value.trim() ? '' : 'topicInvalid');
  }

  async function requestPlans(lessonRequest) {
    setIsLoading(true);
    setStatusMessage({ key: 'building' });
    try {
      const { lessonPlan, modules, subject, user: updatedUser } = await apiRequest('/api/lesson-plans/generate', { method: 'POST', body: lessonRequest });
      setPlans(modules);
      setPlanTexts({ curriculumObjectives: lessonPlan.curriculumObjectives, lessonGoal: lessonPlan.lessonGoal, homework: lessonPlan.homework });
      setPlanCreatedAt(lessonPlan.createdAt);
      setLastRequest(lessonRequest);
      setPlanSubject(subject);
      setGeneratedPlan(lessonPlan);
      setIsGeneratedPlanEdited(false);
      onUserUpdated(updatedUser);
      setStatusMessage({
        key: 'saved',
        params: { topic: lessonRequest.topic, grade: lessonRequest.grade, count: modules.length }
      });
    } catch (error) {
      setPlans([]);
      setLastRequest(null);
      setGeneratedPlan(null);
      setStatusMessage({ key: 'saveFailed', params: { reasonCode: error.code } });
    } finally {
      setIsLoading(false);
    }
  }

  // Rebuild an existing plan in the newly chosen language so the whole page matches it.
  useEffect(() => {
    if (lastRequest && planSubject && lastRequest.language !== language && !isLoading && !isGeneratedPlanEdited) {
      const translatedRequest = { ...lastRequest, language };
      const translatedPlan = buildLessonPlan({ ...translatedRequest, subject: planSubject });
      setPlans(translatedPlan.modules);
      setPlanTexts({
        curriculumObjectives: translatedPlan.curriculumObjectives,
        lessonGoal: translatedPlan.lessonGoal,
        homework: translatedPlan.homework
      });
      setLastRequest(translatedRequest);
      setStatusMessage({
        key: 'saved',
        params: { topic: translatedRequest.topic, grade: translatedRequest.grade, count: plans.length }
      });
    }
  }, [language]);

  function handleGeneratedPlanEdited(updatedPlan) {
    const planDocument = toPlanDocument(updatedPlan);
    setGeneratedPlan(updatedPlan);
    setIsGeneratedPlanEdited(true);
    setPlans(planDocument.modules);
    setPlanTexts({
      curriculumObjectives: planDocument.curriculumObjectives,
      lessonGoal: planDocument.lessonGoal,
      homework: planDocument.homework
    });
  }

  function handleSavedPlanEdited(updatedPlan) {
    setSelectedSavedPlan(updatedPlan);
    setSavedPlans((currentPlans) => currentPlans.map((plan) => plan.id === updatedPlan.id ? updatedPlan : plan));
  }

  async function loadSavedPlans() {
    setIsLoadingSavedPlans(true);
    setSavedPlansError('');
    try {
      const { lessonPlans } = await apiRequest('/api/lesson-plans');
      setSavedPlans(lessonPlans);
    } catch (error) {
      setSavedPlansError(error.code);
    } finally {
      setIsLoadingSavedPlans(false);
    }
  }

  async function showSavedPlans() {
    setCurrentView('saved');
    setSelectedSavedPlan(null);
    setSavedPlanError('');
    savedPlansHeadingRef.current?.focus();
    await loadSavedPlans();
  }

  async function openSavedPlan(planId) {
    setSavedPlanToOpenId(planId);
    setSelectedSavedPlan(null);
    setSavedPlanError('');
    setIsLoadingSavedPlan(true);
    try {
      const { lessonPlan } = await apiRequest(`/api/lesson-plans/${planId}`);
      setSelectedSavedPlan(lessonPlan);
    } catch (error) {
      setSavedPlanError(error.code);
    } finally {
      setIsLoadingSavedPlan(false);
    }
  }

  function askToDeletePlan(plan, event) {
    deleteTriggerRef.current = event.currentTarget;
    setPendingDeletePlan(plan);
  }

  function cancelDeletePlan() {
    setPendingDeletePlan(null);
    deleteTriggerRef.current?.focus();
  }

  async function confirmDeletePlan() {
    if (!pendingDeletePlan || deletingPlanId) return;
    const planToDelete = pendingDeletePlan;
    setDeletingPlanId(planToDelete.id);
    try {
      await apiRequest(`/api/lesson-plans/${planToDelete.id}`, { method: 'DELETE' });
      setSavedPlans((currentPlans) => currentPlans.filter((plan) => plan.id !== planToDelete.id));
      setSelectedSavedPlan((currentPlan) => currentPlan?.id === planToDelete.id ? null : currentPlan);
      setPendingDeletePlan(null);
      setStatusMessage({ key: 'planDeleted' });
      setShouldFocusPlansHeading(true);
    } catch (error) {
      setStatusMessage({ key: 'deleteFailed', params: { reasonCode: error.code } });
    } finally {
      setDeletingPlanId('');
    }
  }

  useEffect(() => {
    if (pendingDeletePlan) deleteConfirmationRef.current?.focus();
  }, [pendingDeletePlan]);

  useEffect(() => {
    if (!shouldFocusPlansHeading) return;
    savedPlansHeadingRef.current?.focus();
    setShouldFocusPlansHeading(false);
  }, [shouldFocusPlansHeading]);

  // Focus the heading when a plan is opened, not when the assistant updates the open plan.
  useEffect(() => {
    if (selectedSavedPlan) savedPlanDetailHeadingRef.current?.focus();
  }, [selectedSavedPlan?.id]);

  useEffect(() => {
    if (savedPlanError) savedPlanFeedbackRef.current?.focus();
  }, [savedPlanError]);

  async function handleGenerate(event) {
    event.preventDefault();
    if (isLoading || isSavingSubject) return;

    const { values, fieldErrors } = validateLessonRequest({
      subject: subjectInput(subjectChoice, customSubject),
      grade,
      topic,
      language
    });
    setSubjectError(fieldErrors.subject ?? '');
    setGradeError(fieldErrors.grade ?? '');
    setTopicError(fieldErrors.topic ?? '');

    const firstInvalidField = ['subject', 'grade', 'topic'].find((fieldName) => fieldErrors[fieldName]);
    if (firstInvalidField) {
      const messageKeys = { subject: 'fixSubject', grade: 'selectGrade', topic: 'enterTopic' };
      setStatusMessage({ key: messageKeys[firstInvalidField] });
      formRef.current?.querySelector(`[name="${firstInvalidField}"]`)?.focus();
      return;
    }

    await requestPlans(values);
  }

  const isStatusError = ['saveFailed', 'deleteFailed', 'subjectsFailed', 'subjectSaveFailed'].includes(statusMessage.key);
  const shouldShowStatus = currentView === 'generate' || ['planDeleted', 'deleteFailed'].includes(statusMessage.key);
  const savedPlanDocument = selectedSavedPlan && toPlanDocument(selectedSavedPlan);
  const locale = { kk: 'kk-KZ', ru: 'ru-RU', en: 'en-US' }[language];

  return (
    <section className="planner" aria-label={t.planner.plannerArea}>
      <nav className="planner-navigation" aria-label={t.planner.viewNavigation}>
        <button
          className="planner-nav-button"
          type="button"
          aria-current={currentView === 'generate' ? 'page' : undefined}
          onClick={() => setCurrentView('generate')}
        >
          {t.planner.generateView}
        </button>
        <button
          className="planner-nav-button"
          type="button"
          aria-current={currentView === 'saved' ? 'page' : undefined}
          onClick={showSavedPlans}
        >
          {t.planner.myPlansView}
        </button>
      </nav>

      {shouldShowStatus && <StatusMessage message={statusMessage} isError={isStatusError} />}

      {currentView === 'generate' ? (
        <section aria-labelledby="planner-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{t.planner.studioEyebrow}</p>
              <h2 id="planner-title">{t.planner.studioTitle}</h2>
            </div>
            <p className="record-count">{recordCount}</p>
          </div>

          <form className="plan-form" id="plan-form" ref={formRef} onSubmit={handleGenerate} noValidate>
            <SubjectPicker
              subjects={subjects}
              subjectChoice={subjectChoice}
              customSubject={customSubject}
              onChoiceChange={handleSubjectChoiceChange}
              onCustomChange={handleCustomSubjectChange}
              disabled={isSavingSubject}
              errorCode={subjectError}
            />
            <div className="field-group">
              <label htmlFor="grade-select">{t.planner.grade}</label>
              <select
                id="grade-select"
                name="grade"
                value={grade}
                onChange={handleGradeChange}
                aria-invalid={gradeError ? 'true' : 'false'}
                aria-describedby={gradeError ? 'grade-error' : undefined}
                aria-required="true"
              >
                <option value="">{t.planner.selectGrade}</option>
                {gradeOptions.map((gradeOption) => (
                  <option key={gradeOption} value={gradeOption}>{gradeLabel(gradeOption, language)}</option>
                ))}
              </select>
              <FieldError id="grade-error" code={gradeError} />
            </div>
            <div className="field-group field-group-wide">
              <label htmlFor="topic-input">{t.planner.topic}</label>
              <input
                id="topic-input"
                name="topic"
                type="text"
                maxLength={80}
                placeholder={t.planner.topicPlaceholder}
                value={topic}
                onChange={handleTopicChange}
                aria-invalid={topicError ? 'true' : 'false'}
                aria-describedby={topicError ? 'topic-error' : undefined}
                aria-required="true"
              />
              <FieldError id="topic-error" code={topicError} />
            </div>
            <div className="form-actions">
              <button className="button button-primary" type="submit" disabled={isLoading}>
                {isLoading ? t.planner.generating : t.planner.generate}
              </button>
            </div>
          </form>

          <div aria-live="polite" aria-label={t.planner.plansLabel}>
            {plans.length > 0 && (
              <LessonPlanDocument
                plan={{ ...planTexts, modules: plans }}
                subject={planSubject}
                request={lastRequest}
                teacher={user}
                createdAt={planCreatedAt}
              />
            )}
          </div>
          {plans.length > 0 && generatedPlan && (
            <PlanAssistant key={generatedPlan.id} lessonPlan={generatedPlan} onPlanUpdated={handleGeneratedPlanEdited} />
          )}
        </section>
      ) : (
        <section aria-labelledby="saved-plans-title">
          <div className="section-heading">
            <h2 id="saved-plans-title" ref={savedPlansHeadingRef} tabIndex="-1">{t.planner.myPlansTitle}</h2>
            {!selectedSavedPlan && (
              <button className="button button-secondary" type="button" onClick={loadSavedPlans} disabled={isLoadingSavedPlans}>
                {t.planner.refreshPlans}
              </button>
            )}
          </div>

          {isLoadingSavedPlans ? (
            <p className="saved-plans-message" role="status" aria-live="polite">{t.planner.loadingPlans}</p>
          ) : savedPlansError ? (
            <div className="saved-plans-error" role="alert">
              <p>{t.planner.loadPlansFailed.replace('{reason}', errorText(t, savedPlansError))}</p>
              <button className="button button-secondary" type="button" onClick={loadSavedPlans}>{t.planner.retry}</button>
            </div>
          ) : isLoadingSavedPlan ? (
            <p className="saved-plans-message" role="status" aria-live="polite">{t.planner.loadingPlan}</p>
          ) : savedPlanError ? (
            <div className="saved-plans-error" role="alert">
              <p ref={savedPlanFeedbackRef} tabIndex="-1">{t.planner.loadPlanFailed.replace('{reason}', errorText(t, savedPlanError))}</p>
              <button className="button button-secondary" type="button" onClick={() => openSavedPlan(savedPlanToOpenId)}>{t.planner.retry}</button>
              <button className="button button-secondary" type="button" onClick={showSavedPlans}>{t.planner.backToPlans}</button>
            </div>
          ) : selectedSavedPlan ? (
            <div className="saved-plan-detail">
              <button className="button button-secondary" type="button" onClick={showSavedPlans}>{t.planner.backToPlans}</button>
              <LessonPlanDocument
                plan={savedPlanDocument}
                subject={selectedSavedPlan.subject}
                request={{ topic: selectedSavedPlan.topic, grade: String(selectedSavedPlan.gradeLevel) }}
                teacher={user}
                createdAt={selectedSavedPlan.createdAt}
                headingRef={savedPlanDetailHeadingRef}
              />
              <PlanAssistant key={selectedSavedPlan.id} lessonPlan={selectedSavedPlan} onPlanUpdated={handleSavedPlanEdited} />
              <p className="saved-plan-status">{t.planner.draft}</p>
              <div className="plan-actions">
                <button
                  className="button button-danger"
                  type="button"
                  aria-label={`${t.planner.deletePlan}: ${selectedSavedPlan.topic}`}
                  onClick={(event) => askToDeletePlan(selectedSavedPlan, event)}
                  disabled={Boolean(deletingPlanId)}
                >
                  {t.planner.deletePlan}
                </button>
                {pendingDeletePlan?.id === selectedSavedPlan.id && (
                  <DeletePlanConfirmation
                    plan={pendingDeletePlan}
                    isDeleting={deletingPlanId === pendingDeletePlan.id}
                    confirmationRef={deleteConfirmationRef}
                    onCancel={cancelDeletePlan}
                    onConfirm={confirmDeletePlan}
                  />
                )}
              </div>
            </div>
          ) : savedPlans.length === 0 ? (
            <p className="empty-state" role="status">{t.planner.noSavedPlans}</p>
          ) : (
            <ul className="saved-plan-list" aria-label={t.planner.savedPlansLabel}>
              {savedPlans.map((plan) => (
                <li className="saved-plan-item" key={plan.id}>
                  <article>
                    <h3>{plan.topic}</h3>
                    <p className="saved-plan-meta">
                      {subjectLabel(plan.subject, language)} · {gradeLabel(String(plan.gradeLevel), language)} · {t.planner.draft} · {new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(plan.createdAt))}
                    </p>
                    <div className="plan-actions">
                      <button
                        className="button button-secondary"
                        type="button"
                        aria-label={`${t.planner.openPlan}: ${plan.topic}`}
                        onClick={() => openSavedPlan(plan.id)}
                      >
                        {t.planner.openPlan}
                      </button>
                      <button
                        className="button button-danger"
                        type="button"
                        aria-label={`${t.planner.deletePlan}: ${plan.topic}`}
                        onClick={(event) => askToDeletePlan(plan, event)}
                        disabled={Boolean(deletingPlanId)}
                      >
                        {t.planner.deletePlan}
                      </button>
                      {pendingDeletePlan?.id === plan.id && (
                        <DeletePlanConfirmation
                          plan={pendingDeletePlan}
                          isDeleting={deletingPlanId === pendingDeletePlan.id}
                          confirmationRef={deleteConfirmationRef}
                          onCancel={cancelDeletePlan}
                          onConfirm={confirmDeletePlan}
                        />
                      )}
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}

function DeletePlanConfirmation({ plan, isDeleting, confirmationRef, onCancel, onConfirm }) {
  const { t } = useLanguage();
  return (
    <div className="delete-confirmation" role="group" aria-labelledby="delete-plan-question">
      <p id="delete-plan-question" ref={confirmationRef} tabIndex="-1">
        {t.planner.confirmDeletePlan.replace('{topic}', () => plan.topic)}
      </p>
      <button className="button button-danger" type="button" onClick={onConfirm} disabled={isDeleting}>
        {isDeleting ? t.planner.deletingPlan : t.planner.confirmDelete}
      </button>
      <button className="button button-secondary" type="button" onClick={onCancel} disabled={isDeleting}>
        {t.planner.cancelDelete}
      </button>
    </div>
  );
}

function PlannerPage({ user, initialMessage, onUserUpdated }) {
  const { t } = useLanguage();
  usePageTitle(t.pageTitles.planner);
  return (
    <main className="page-shell page-content">
      <section className="hero" aria-labelledby="page-title">
        <h1 id="page-title">{t.planner.heading}</h1>
        <p className="hero-copy">{t.planner.intro}</p>
      </section>
      <LessonPlanner user={user} initialMessage={initialMessage} onUserUpdated={onUserUpdated} />
    </main>
  );
}

const defaultAuthStart = { mode: 'register', message: { key: 'authIntro' } };

function App() {
  const [language, setLanguage] = useState(initialLanguage);
  const [authStart, setAuthStart] = useState(defaultAuthStart);
  // undefined while the saved session is being checked, null when signed out.
  const [user, setUser] = useState(undefined);
  const [plannerMessage, setPlannerMessage] = useState({ key: 'checking' });
  const [authNotice, setAuthNotice] = useState(null);
  const t = translations[language];

  useEffect(() => {
    document.documentElement.lang = language;
    window.localStorage.setItem(languageStorageKey, language);
  }, [language]);

  // Restore the session from the refresh cookie; a 401 simply means nobody is signed in.
  useEffect(() => {
    apiClient.onSessionExpired(() => {
      setAuthNotice({ key: 'plainError', params: { reasonCode: 'sessionExpired' } });
      setUser(null);
    });
    apiClient.refreshSession()
      .then(({ user: savedUser }) => {
        setPlannerMessage(savedUser.subject
          ? { key: 'welcomeBackSubject', params: { name: savedUser.firstName, subject: savedUser.subject } }
          : { key: 'welcomeBack', params: { name: savedUser.firstName } });
        setUser(savedUser);
      })
      .catch((error) => {
        setUser(null);
        if (error.status !== 401) setAuthNotice({ key: 'sessionFailed', params: { reasonCode: error.code } });
      });
  }, []);

  function handleAuthenticated(authenticatedUser, welcomeMessage) {
    setAuthNotice(null);
    setAuthStart(defaultAuthStart);
    setPlannerMessage(welcomeMessage);
    setUser(authenticatedUser);
    window.scrollTo(0, 0);
  }

  async function signOut() {
    try {
      await apiClient.signOut();
    } finally {
      setUser(null);
    }
  }

  return (
    <LanguageContext.Provider value={{ language, t }}>
      <header className="site-header">
        <div className="page-shell header-content">
          <a className="brand" href="/" aria-label={t.home}>
            <span className="brand-mark" aria-hidden="true">TA</span>
            <span>Teacher Assistant</span>
          </a>
          <div className="header-tools">
            <LanguageSwitcher language={language} onLanguageChange={setLanguage} />
            {user && (
              <div className="account-bar">
                <span className="account-name">{user.firstName} {user.lastName}</span>
                <button className="button button-secondary" type="button" onClick={signOut}>{t.signOut}</button>
              </div>
            )}
          </div>
        </div>
      </header>

      {user === null && (
        <AuthPage
          key={authStart.mode + authStart.message.key}
          notice={authNotice}
          start={authStart}
          onAuthenticated={handleAuthenticated}
        />
      )}
      {user === undefined && (
        <main className="page-shell page-content">
          <StatusMessage message={{ key: 'checking' }} />
        </main>
      )}
      {user && <PlannerPage user={user} initialMessage={plannerMessage} onUserUpdated={setUser} />}
    </LanguageContext.Provider>
  );
}

createRoot(document.getElementById('root')).render(<App />);
