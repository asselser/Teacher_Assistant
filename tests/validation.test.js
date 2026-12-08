import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateCustomSubjectName,
  validateLessonPlanId,
  validateLessonRequest,
  validateRegistration,
  validateSignIn
} from '../shared/validation.js';

test('registration accepts valid values and normalizes the email', () => {
  const result = validateRegistration({
    firstName: '  Aigerim ',
    lastName: 'Teacher',
    email: ' AIGERIM@example.com ',
    password: 'secure-pass'
  });

  assert.deepEqual(result.fieldErrors, {});
  assert.deepEqual(result.values, {
    firstName: 'Aigerim',
    lastName: 'Teacher',
    email: 'aigerim@example.com',
    password: 'secure-pass'
  });
});

test('registration rejects missing or invalid values', () => {
  const result = validateRegistration({
    firstName: '',
    lastName: 'T'.repeat(51),
    email: 'not-an-email',
    password: 'short'
  });

  assert.deepEqual(result.fieldErrors, {
    firstName: 'firstNameInvalid',
    lastName: 'lastNameInvalid',
    email: 'emailInvalid',
    password: 'passwordInvalid'
  });
});

test('registration enforces the bcrypt 72-byte password limit', () => {
  assert.equal(validateRegistration({
    firstName: 'A',
    lastName: 'B',
    email: 'teacher@example.com',
    password: 'a'.repeat(72)
  }).fieldErrors.password, undefined);
  assert.equal(validateRegistration({
    firstName: 'A',
    lastName: 'B',
    email: 'teacher@example.com',
    password: 'a'.repeat(73)
  }).fieldErrors.password, 'passwordInvalid');
  assert.equal(validateRegistration({
    firstName: 'A',
    lastName: 'B',
    email: 'teacher@example.com',
    password: 'я'.repeat(36)
  }).fieldErrors.password, undefined);
  assert.equal(validateRegistration({
    firstName: 'A',
    lastName: 'B',
    email: 'teacher@example.com',
    password: 'я'.repeat(37)
  }).fieldErrors.password, 'passwordInvalid');
});

test('sign-in accepts valid credentials and rejects missing or malformed values', () => {
  const valid = validateSignIn({ email: ' TEACHER@example.com ', password: 'anything' });
  assert.deepEqual(valid.values, { email: 'teacher@example.com', password: 'anything' });
  assert.deepEqual(valid.fieldErrors, {});

  const invalid = validateSignIn({ email: 'bad', password: '' });
  assert.deepEqual(invalid.fieldErrors, { email: 'signInEmail', password: 'signInPassword' });
});

test('lesson request accepts a curriculum id and rejects invalid fields', () => {
  const valid = validateLessonRequest({
    subject: { id: 2 },
    grade: '5',
    topic: 'Water cycle',
    curriculumObjectives: ' 5.2.1.1 Describe the water cycle ',
    language: 'en'
  });
  assert.deepEqual(valid.fieldErrors, {});
  assert.deepEqual(valid.values.subject, { id: 2 });
  assert.equal(valid.values.curriculumObjectives, '5.2.1.1 Describe the water cycle');

  const invalid = validateLessonRequest({
    subject: null,
    grade: '12',
    topic: '   ',
    curriculumObjectives: '   ',
    language: 'fr'
  });
  assert.deepEqual(invalid.fieldErrors, {
    subject: 'subjectRequired',
    grade: 'gradeInvalid',
    topic: 'topicInvalid',
    curriculumObjectives: 'curriculumObjectivesInvalid',
    language: 'languageInvalid'
  });
});

test('curriculum objectives are required and limited to 300 characters', () => {
  const base = { subject: { id: 2 }, grade: '6', topic: 'Linear algorithms', language: 'kk' };

  assert.equal(validateLessonRequest(base).fieldErrors.curriculumObjectives, 'curriculumObjectivesInvalid');
  assert.equal(validateLessonRequest({ ...base, curriculumObjectives: 'x'.repeat(300) }).fieldErrors.curriculumObjectives, undefined);
  assert.equal(validateLessonRequest({ ...base, curriculumObjectives: 'x'.repeat(301) }).fieldErrors.curriculumObjectives, 'curriculumObjectivesInvalid');
});

test('custom subject names allow multilingual text and reject invalid names', () => {
  assert.equal(validateCustomSubjectName('Қазақ тілі'), '');
  assert.equal(validateCustomSubjectName('Music & arts'), '');
  assert.equal(validateCustomSubjectName('A'), 'subjectLength');
  assert.equal(validateCustomSubjectName('Music!'), 'subjectCharacters');
});

test('lesson-plan route validation accepts UUIDs and rejects malformed IDs', () => {
  assert.equal(validateLessonPlanId('8e4a9d11-2b64-4fe9-98ea-772f1f62ce45'), '');
  assert.equal(validateLessonPlanId('not-a-uuid'), 'planIdInvalid');
  assert.equal(validateLessonPlanId(42), 'planIdInvalid');
});
