// Shared by the React frontend and the API server so both apply the same rules.
// Validators return error codes; the frontend turns each code into text in the chosen language.
import { lessonPhases, supportedLanguages } from './lessonTemplates.js';

export const gradeOptions = Array.from({ length: 11 }, (_, offset) => String(offset + 1));

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const uuidPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
// Custom subjects may use letters from any language, digits, spaces, and light punctuation.
const customSubjectPattern = /^[\p{L}\p{N}][\p{L}\p{N} .,'&()-]*$/u;

function readText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function readPassword(value) {
  return typeof value === 'string' ? value : '';
}

// Returns an error code, or an empty string when a typed ("Other") subject name is valid.
export function validateCustomSubjectName(name) {
  if (!name) return 'subjectRequired';
  if (name.length < 2 || name.length > 50) return 'subjectLength';
  if (!customSubjectPattern.test(name)) return 'subjectCharacters';
  return '';
}

// A subject is either { id } of a row in the subjects table or { name } typed by the teacher.
export function validateSubjectInput(input) {
  if (input && Number.isInteger(input.id) && input.id > 0) return { value: { id: input.id }, error: '' };
  const name = readText(input?.name);
  const error = validateCustomSubjectName(name);
  return { value: error ? null : { name }, error };
}

// bcrypt only uses the first 72 bytes, so longer passwords are rejected instead of silently truncated.
function isValidNewPassword(password) {
  return password.length >= 8 && new TextEncoder().encode(password).length <= 72;
}

export function validateRegistration(input) {
  const values = {
    firstName: readText(input.firstName),
    lastName: readText(input.lastName),
    email: readText(input.email).toLowerCase(),
    password: readPassword(input.password)
  };
  const fieldErrors = {};

  if (!values.firstName || values.firstName.length > 50) fieldErrors.firstName = 'firstNameInvalid';
  if (!values.lastName || values.lastName.length > 50) fieldErrors.lastName = 'lastNameInvalid';
  if (!emailPattern.test(values.email) || values.email.length > 120) fieldErrors.email = 'emailInvalid';
  if (!isValidNewPassword(values.password)) fieldErrors.password = 'passwordInvalid';

  return { values, fieldErrors };
}

export function validateSignIn(input) {
  const values = { email: readText(input.email).toLowerCase(), password: readPassword(input.password) };
  const fieldErrors = {};

  if (!emailPattern.test(values.email)) fieldErrors.email = 'signInEmail';
  if (!values.password) fieldErrors.password = 'signInPassword';

  return { values, fieldErrors };
}

export function validateLessonRequest(input) {
  const { value: subject, error: subjectError } = validateSubjectInput(input.subject);
  const values = {
    subject,
    grade: readText(input.grade),
    topic: readText(input.topic),
    language: readText(input.language)
  };
  const fieldErrors = {};

  if (subjectError) fieldErrors.subject = subjectError;
  if (!gradeOptions.includes(values.grade)) fieldErrors.grade = 'gradeInvalid';
  if (!values.topic || values.topic.length > 80) fieldErrors.topic = 'topicInvalid';
  if (!supportedLanguages.includes(values.language)) fieldErrors.language = 'languageInvalid';

  return { values, fieldErrors };
}

export function validateLessonPlanId(id) {
  return typeof id === 'string' && uuidPattern.test(id) ? '' : 'planIdInvalid';
}

// Limits for a teacher's (or the AI assistant's) edited ҚМЖ content.
export const assistantInstructionMaxLength = 1000;
export const planTextMaxLength = 2000;
export const curriculumObjectivesMaxLength = 300;
export const stageTitleMaxLength = 120;
export const thinkingLevelMaxLength = 30;
export const stageCountRange = { min: 1, max: 12 };
export const stageMinutesRange = { min: 1, max: 90 };
export const lessonMinutesRange = { min: 10, max: 180 };

export function validateAssistantInstruction(value) {
  const instruction = readText(value);
  if (!instruction) return { value: '', error: 'instructionRequired' };
  if (instruction.length > assistantInstructionMaxLength) return { value: '', error: 'instructionTooLong' };
  return { value: instruction, error: '' };
}

function readPlanText(value, maxLength, { optional = false } = {}) {
  const text = readText(value);
  if (!text) return optional ? { text: '', isValid: true } : { text: '', isValid: false };
  return { text, isValid: text.length <= maxLength };
}

function validateStage(input) {
  if (!input || typeof input !== 'object') return null;
  const phase = lessonPhases.includes(input.phase) ? input.phase : null;
  const minutes = Number(input.minutes);
  const fields = {
    title: readPlanText(input.title, stageTitleMaxLength),
    thinkingLevel: readPlanText(input.thinkingLevel, thinkingLevelMaxLength, { optional: true }),
    objectives: readPlanText(input.objectives, planTextMaxLength),
    teacherActivity: readPlanText(input.teacherActivity, planTextMaxLength),
    studentActivity: readPlanText(input.studentActivity, planTextMaxLength, { optional: true }),
    assessment: readPlanText(input.assessment, planTextMaxLength, { optional: true }),
    resources: readPlanText(input.resources, planTextMaxLength, { optional: true })
  };
  const isValidMinutes = Number.isInteger(minutes) && minutes >= stageMinutesRange.min && minutes <= stageMinutesRange.max;
  if (!phase || !isValidMinutes || Object.values(fields).some((field) => !field.isValid)) return null;
  return {
    phase,
    minutes,
    ...Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.text]))
  };
}

// Validates a whole edited plan: header texts, homework and the ordered stages.
// Returns { values, error } where error is a single code describing the first problem.
export function validateLessonPlanContent(input) {
  const header = {
    curriculumObjectives: readPlanText(input?.curriculumObjectives, curriculumObjectivesMaxLength),
    lessonGoal: readPlanText(input?.lessonGoal, planTextMaxLength),
    homework: readPlanText(input?.homework, planTextMaxLength)
  };
  if (Object.values(header).some((field) => !field.isValid)) return { values: null, error: 'planContentInvalid' };

  const rawModules = Array.isArray(input?.modules) ? input.modules : [];
  if (rawModules.length < stageCountRange.min || rawModules.length > stageCountRange.max) {
    return { values: null, error: 'planStagesInvalid' };
  }
  const modules = rawModules.map(validateStage);
  if (modules.some((module) => module === null)) return { values: null, error: 'planStagesInvalid' };
  // Stages must stay in lesson order: beginning, then middle, then end.
  const phaseOrder = modules.map((module) => lessonPhases.indexOf(module.phase));
  if (phaseOrder.some((order, index) => index > 0 && order < phaseOrder[index - 1])) {
    return { values: null, error: 'planStagesInvalid' };
  }
  const totalMinutes = modules.reduce((total, module) => total + module.minutes, 0);
  if (totalMinutes < lessonMinutesRange.min || totalMinutes > lessonMinutesRange.max) {
    return { values: null, error: 'planDurationInvalid' };
  }

  return {
    values: {
      curriculumObjectives: header.curriculumObjectives.text,
      lessonGoal: header.lessonGoal.text,
      homework: header.homework.text,
      modules
    },
    error: ''
  };
}
