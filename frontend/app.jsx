import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  gradeOptions,
  validateCustomSubjectName,
  validateLessonRequest,
  validatePasswordReset,
  validatePasswordResetRequest,
  validateRegistration,
  validateSignIn
} from '../shared/validation.js';
import { buildLessonModules, gradeLabel, minutesLabel, subjectLabel, supportedLanguages } from '../shared/lessonTemplates.js';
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

function AuthPanel({ initialMode, initialMessage, onAuthenticated, onForgotPassword }) {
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
      setAuthMessage({ key: 'checkFields' });
      focusFirstInvalidField(validationErrors);
      return;
    }

    setIsSubmitting(true);
    setAuthMessage({ key: isRegistering ? 'creating' : 'signingIn' });
    try {
      const { user } = await (isRegistering ? apiClient.register(values) : apiClient.signIn(values));
      onAuthenticated(user, { key: isRegistering ? 'welcomeNew' : 'welcomeBack', params: { name: user.firstName } });
    } catch (error) {
      setFieldErrors(error.fieldErrors);
      setAuthMessage({ key: 'plainError', params: { reasonCode: error.code } });
      focusFirstInvalidField(error.fieldErrors);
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
        <div className={isRegistering ? 'form-actions' : 'form-actions form-actions-split'}>
          {!isRegistering && (
            <button className="link-button" type="button" onClick={() => onForgotPassword(signIn.email.trim())}>
              {t.auth.forgotLink}
            </button>
          )}
          <button className="button button-primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? t.auth.wait : isRegistering ? t.auth.registerButton : t.auth.signInButton}
          </button>
        </div>
      </form>

      <StatusMessage message={authMessage} />
    </section>
  );
}

function ForgotPasswordPanel({ initialEmail, onBack }) {
  const { language, t } = useLanguage();
  const [email, setEmail] = useState(initialEmail);
  const [emailError, setEmailError] = useState('');
  const [message, setMessage] = useState({ key: 'forgotIntro' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const emailRef = useRef(null);

  function handleEmailChange(event) {
    setEmail(event.target.value);
    if (emailError) setEmailError(validatePasswordResetRequest({ email: event.target.value, language }).fieldErrors.email ?? '');
  }

  async function submitRequest(event) {
    event.preventDefault();
    if (isSubmitting) return;
    const { values, fieldErrors } = validatePasswordResetRequest({ email, language });
    setEmailError(fieldErrors.email ?? '');
    if (fieldErrors.email) {
      setMessage({ key: 'checkFields' });
      emailRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    setMessage({ key: 'sendingLink' });
    try {
      await apiClient.requestPasswordReset(values);
      setMessage({ key: 'resetLinkSent', params: { email: values.email } });
    } catch (error) {
      setEmailError(error.fieldErrors?.email ?? '');
      setMessage({ key: 'plainError', params: { reasonCode: error.code } });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="planner auth-panel" aria-labelledby="forgot-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t.auth.panelEyebrow}</p>
          <h2 id="forgot-title">{t.auth.forgotTitle}</h2>
        </div>
        <button className="link-button" type="button" onClick={onBack}>{t.auth.backToSignIn}</button>
      </div>

      <form className="auth-form" onSubmit={submitRequest} noValidate>
        <TextField
          id="reset-email-input"
          name="email"
          label={t.auth.email}
          type="email"
          autoComplete="email"
          maxLength={120}
          inputRef={emailRef}
          value={email}
          onChange={handleEmailChange}
          errorCode={emailError}
        />
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? t.auth.wait : t.auth.sendLink}
          </button>
        </div>
      </form>

      <StatusMessage message={message} />
    </section>
  );
}

function ResetPasswordPanel({ token, onPasswordChanged, onRequestNewLink }) {
  const { t } = useLanguage();
  const [passwords, setPasswords] = useState({ password: '', confirmPassword: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [message, setMessage] = useState({ key: 'resetIntro' });
  const [isLinkInvalid, setIsLinkInvalid] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const formRef = useRef(null);

  function updatePassword(fieldName, fieldValue) {
    const nextPasswords = { ...passwords, [fieldName]: fieldValue };
    setPasswords(nextPasswords);
    if (fieldErrors.password || fieldErrors.confirmPassword) {
      setFieldErrors(validatePasswordReset({ token, ...nextPasswords }).fieldErrors);
    }
  }

  async function submitNewPassword(event) {
    event.preventDefault();
    if (isSubmitting) return;
    const { values, fieldErrors: validationErrors } = validatePasswordReset({ token, ...passwords });
    if (validationErrors.token) {
      setIsLinkInvalid(true);
      setMessage({ key: 'plainError', params: { reasonCode: 'resetLinkInvalid' } });
      return;
    }
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setMessage({ key: 'checkFields' });
      formRef.current?.querySelector(`[name="${Object.keys(validationErrors)[0]}"]`)?.focus();
      return;
    }

    setIsSubmitting(true);
    setMessage({ key: 'savingPassword' });
    try {
      await apiClient.resetPassword(values);
      onPasswordChanged();
    } catch (error) {
      setIsLinkInvalid(error.code === 'resetLinkInvalid');
      setFieldErrors(error.fieldErrors ?? {});
      setMessage({ key: 'plainError', params: { reasonCode: error.code } });
      setIsSubmitting(false);
    }
  }

  return (
    <section className="planner auth-panel" aria-labelledby="reset-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t.auth.panelEyebrow}</p>
          <h2 id="reset-title">{t.auth.resetTitle}</h2>
        </div>
        <button className="link-button" type="button" onClick={onRequestNewLink}>{t.auth.requestNewLink}</button>
      </div>

      <form className="auth-form" ref={formRef} onSubmit={submitNewPassword} noValidate>
        <TextField
          id="new-password-input"
          name="password"
          label={t.auth.newPassword}
          type="password"
          autoComplete="new-password"
          maxLength={72}
          value={passwords.password}
          onChange={(event) => updatePassword('password', event.target.value)}
          errorCode={fieldErrors.password}
        />
        <TextField
          id="confirm-password-input"
          name="confirmPassword"
          label={t.auth.confirmPassword}
          type="password"
          autoComplete="new-password"
          maxLength={72}
          value={passwords.confirmPassword}
          onChange={(event) => updatePassword('confirmPassword', event.target.value)}
          errorCode={fieldErrors.confirmPassword}
        />
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={isSubmitting || isLinkInvalid}>
            {isSubmitting ? t.auth.wait : t.auth.saveNewPassword}
          </button>
        </div>
      </form>

      <StatusMessage message={message} />
    </section>
  );
}

// `start` says which panel opens first: the account forms, the forgot-password form, or the
// new-password form when the page was opened from a reset link.
function AuthPage({ notice, start, resetToken, onAuthenticated, onPasswordChanged, onRequestNewLink }) {
  const { language, t } = useLanguage();
  const [view, setView] = useState(resetToken ? 'reset' : start.mode === 'forgot' ? 'forgot' : 'account');
  const [accountStart, setAccountStart] = useState(start);
  const [forgotEmail, setForgotEmail] = useState('');
  usePageTitle(t.pageTitles.auth);

  function showForgotPassword(email) {
    setForgotEmail(email);
    setView('forgot');
  }

  function showSignIn() {
    setAccountStart({ mode: 'signin', message: { key: 'authSignIn' } });
    setView('account');
  }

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
      {view === 'account' && (
        <AuthPanel
          initialMode={accountStart.mode}
          initialMessage={accountStart.message}
          onAuthenticated={onAuthenticated}
          onForgotPassword={showForgotPassword}
        />
      )}
      {view === 'forgot' && <ForgotPasswordPanel initialEmail={forgotEmail} onBack={showSignIn} />}
      {view === 'reset' && (
        <ResetPasswordPanel token={resetToken} onPasswordChanged={onPasswordChanged} onRequestNewLink={onRequestNewLink} />
      )}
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

// Shows all generated stages as one continuous lesson plan instead of separate cards.
function LessonPlanDocument({ modules, subject, request, headingRef }) {
  const { language, t } = useLanguage();
  const totalMinutes = modules.reduce((sum, module) => sum + module.minutes, 0);

  return (
    <article className="lesson-plan">
      <h3 ref={headingRef} tabIndex={headingRef ? '-1' : undefined}>{request.topic}</h3>
      <p className="lesson-subject">
        {subjectLabel(subject, language)} | {gradeLabel(request.grade, language)} | {minutesLabel(totalMinutes, language)}
      </p>
      <h4>{t.planner.objectives}</h4>
      <ul className="lesson-objectives">
        {modules.map((module) => <li key={module.id}>{module.objectives}</li>)}
      </ul>
      <h4>{t.planner.lessonFlow}</h4>
      {modules.map((module) => (
        <p className="lesson-step" key={module.id}>
          <strong>{module.title} ({module.duration}).</strong> {module.activities}
        </p>
      ))}
    </article>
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
  const [savedPlans, setSavedPlans] = useState([]);
  const [currentView, setCurrentView] = useState('generate');
  const [selectedSavedPlan, setSelectedSavedPlan] = useState(null);
  const [savedPlanToOpenId, setSavedPlanToOpenId] = useState('');
  const [pendingDeletePlan, setPendingDeletePlan] = useState(null);
  const [savedPlansError, setSavedPlansError] = useState('');
  const [savedPlanError, setSavedPlanError] = useState('');
  const [lastRequest, setLastRequest] = useState(null);
  const [planSubject, setPlanSubject] = useState(null);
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
      const { modules, subject, user: updatedUser } = await apiRequest('/api/lesson-plans/generate', { method: 'POST', body: lessonRequest });
      setPlans(modules);
      setLastRequest(lessonRequest);
      setPlanSubject(subject);
      onUserUpdated(updatedUser);
      setStatusMessage({
        key: 'saved',
        params: { topic: lessonRequest.topic, grade: lessonRequest.grade, count: modules.length }
      });
    } catch (error) {
      setPlans([]);
      setLastRequest(null);
      setStatusMessage({ key: 'saveFailed', params: { reasonCode: error.code } });
    } finally {
      setIsLoading(false);
    }
  }

  // Rebuild an existing plan in the newly chosen language so the whole page matches it.
  useEffect(() => {
    if (lastRequest && planSubject && lastRequest.language !== language && !isLoading) {
      const translatedRequest = { ...lastRequest, language };
      setPlans(buildLessonModules({ ...translatedRequest, subject: planSubject }));
      setLastRequest(translatedRequest);
      setStatusMessage({
        key: 'saved',
        params: { topic: translatedRequest.topic, grade: translatedRequest.grade, count: plans.length }
      });
    }
  }, [language]);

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

  useEffect(() => {
    if (selectedSavedPlan) savedPlanDetailHeadingRef.current?.focus();
  }, [selectedSavedPlan]);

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
  const savedPlanDetailModules = selectedSavedPlan?.modules.map((module) => ({
    id: module.id,
    title: module.title,
    objectives: module.objectives,
    minutes: module.durationMinutes,
    duration: minutesLabel(module.durationMinutes, language),
    activities: module.activity
  }));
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
            {plans.length > 0 && <LessonPlanDocument modules={plans} subject={planSubject} request={lastRequest} />}
          </div>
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
                modules={savedPlanDetailModules}
                subject={selectedSavedPlan.subject}
                request={{ topic: selectedSavedPlan.topic, grade: String(selectedSavedPlan.gradeLevel) }}
                headingRef={savedPlanDetailHeadingRef}
              />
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

// Reset links look like /#reset=<token>; the token stays in the fragment so it never reaches server logs.
function readResetToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get('reset') ?? '';
}

const defaultAuthStart = { mode: 'register', message: { key: 'authIntro' } };

function App() {
  const [language, setLanguage] = useState(initialLanguage);
  const [resetToken, setResetToken] = useState(readResetToken);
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

  useEffect(() => {
    const handleHashChange = () => setResetToken(readResetToken());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  function leaveResetLink(nextAuthStart) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setAuthStart(nextAuthStart);
    setResetToken('');
  }

  // The server revoked every session of this account, so this tab is signed out too.
  function handlePasswordChanged() {
    apiClient.clearSession();
    setUser(null);
    setAuthNotice(null);
    leaveResetLink({ mode: 'signin', message: { key: 'passwordUpdated' } });
  }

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

      {(resetToken || user === null) && (
        <AuthPage
          key={resetToken ? 'reset' : authStart.mode + authStart.message.key}
          notice={resetToken ? null : authNotice}
          start={authStart}
          resetToken={resetToken}
          onAuthenticated={handleAuthenticated}
          onPasswordChanged={handlePasswordChanged}
          onRequestNewLink={() => leaveResetLink({ mode: 'forgot', message: { key: 'forgotIntro' } })}
        />
      )}
      {!resetToken && user === undefined && (
        <main className="page-shell page-content">
          <StatusMessage message={{ key: 'checking' }} />
        </main>
      )}
      {!resetToken && user && <PlannerPage user={user} initialMessage={plannerMessage} onUserUpdated={setUser} />}
    </LanguageContext.Provider>
  );
}

createRoot(document.getElementById('root')).render(<App />);
