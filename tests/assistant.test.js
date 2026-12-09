// AI assistant: content validation, the Claude call (with a fake client) and saving edited plans.
import assert from 'node:assert/strict';
import test from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { assistantModel, editLessonPlanWithAssistant } from '../server/assistantService.js';
import { toLessonPlanContent, updateLessonPlanContent } from '../server/lessonPlanService.js';
import { buildLessonPlan } from '../shared/lessonTemplates.js';
import { validateAssistantInstruction, validateLessonPlanContent } from '../shared/validation.js';

const lessonPlanId = '8e4a9d11-2b64-4fe9-98ea-772f1f62ce45';
const subject = { id: 2, code: 'PHYS', name: 'Physics' };

function generatedContent() {
  const plan = buildLessonPlan({ subject, grade: '7', topic: 'Жылу берілу', language: 'kk' });
  return validateLessonPlanContent(plan).values;
}

function storedPlan(content = generatedContent(), status = 'DRAFT') {
  return {
    id: lessonPlanId,
    topic: 'Жылу берілу',
    gradeLevel: 7,
    durationMinutes: 45,
    curriculumObjectives: content.curriculumObjectives,
    lessonGoal: content.lessonGoal,
    homework: content.homework,
    status,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    subject,
    modules: content.modules.map((module, index) => ({
      id: `module-${index + 1}`,
      position: index + 1,
      phase: module.phase,
      title: module.title,
      thinkingLevel: module.thinkingLevel || null,
      objectives: module.objectives,
      activity: module.teacherActivity,
      studentActivity: module.studentActivity,
      assessment: module.assessment,
      resources: module.resources,
      durationMinutes: module.minutes
    }))
  };
}

function fakeClient(message, onRequest = () => {}) {
  return {
    beta: {
      messages: {
        stream(params) {
          onRequest(params);
          return { finalMessage: async () => (message instanceof Error ? Promise.reject(message) : message) };
        }
      }
    }
  };
}

function textMessage(payload, stopReason = 'end_turn') {
  return { stop_reason: stopReason, content: [{ type: 'text', text: JSON.stringify(payload) }] };
}

test('instruction validation trims text and rejects empty or overlong requests', () => {
  assert.deepEqual(validateAssistantInstruction('  Үй тапсырмасын жеңілдет  '), { value: 'Үй тапсырмасын жеңілдет', error: '' });
  assert.equal(validateAssistantInstruction('   ').error, 'instructionRequired');
  assert.equal(validateAssistantInstruction(42).error, 'instructionRequired');
  assert.equal(validateAssistantInstruction('a'.repeat(1001)).error, 'instructionTooLong');
});

test('a generated ҚМЖ is valid content and survives the stored-plan round trip', () => {
  const content = generatedContent();
  assert.equal(content.modules.length, 7);
  assert.deepEqual(validateLessonPlanContent(toLessonPlanContent(storedPlan(content))).values, content);
});

test('content validation rejects empty texts, bad stages, out-of-order phases and bad lengths', () => {
  const content = generatedContent();
  assert.equal(validateLessonPlanContent({ ...content, lessonGoal: ' ' }).error, 'planContentInvalid');
  assert.equal(validateLessonPlanContent({ ...content, curriculumObjectives: 'x'.repeat(301) }).error, 'planContentInvalid');
  assert.equal(validateLessonPlanContent({ ...content, modules: [] }).error, 'planStagesInvalid');
  const badPhase = content.modules.map((module, index) => index === 0 ? { ...module, phase: 'LATER' } : module);
  assert.equal(validateLessonPlanContent({ ...content, modules: badPhase }).error, 'planStagesInvalid');
  const reversed = [...content.modules].reverse();
  assert.equal(validateLessonPlanContent({ ...content, modules: reversed }).error, 'planStagesInvalid');
  const tooLong = content.modules.map((module) => ({ ...module, minutes: 30 }));
  assert.equal(validateLessonPlanContent({ ...content, modules: tooLong }).error, 'planDurationInvalid');
  const fractional = content.modules.map((module, index) => index === 0 ? { ...module, minutes: 2.5 } : module);
  assert.equal(validateLessonPlanContent({ ...content, modules: fractional }).error, 'planStagesInvalid');
});

test('the assistant sends the plan and instruction to Claude and returns validated content', async () => {
  const content = generatedContent();
  const edited = { ...content, homework: 'Оқулықтағы 3-жаттығуды орындау.' };
  let request;
  const result = await editLessonPlanWithAssistant({
    lessonPlan: storedPlan(content),
    content,
    instruction: 'Үй тапсырмасын жеңілдет',
    language: 'kk'
  }, fakeClient(textMessage({ reply: 'Үй тапсырмасы жеңілдетілді.', plan: edited }), (params) => { request = params; }));

  assert.equal(request.model, assistantModel);
  assert.equal(request.output_config.format.type, 'json_schema');
  assert.match(request.messages[0].content, /Үй тапсырмасын жеңілдет/);
  assert.match(request.messages[0].content, /Kazakh/);
  assert.equal(result.reply, 'Үй тапсырмасы жеңілдетілді.');
  assert.equal(result.content.homework, 'Оқулықтағы 3-жаттығуды орындау.');
  assert.deepEqual(result.content.modules, content.modules);
});

test('the assistant rejects invalid plans, refusals, truncated output and API errors', async () => {
  const content = generatedContent();
  const input = { lessonPlan: storedPlan(content), content, instruction: 'Change it', language: 'en' };

  await assert.rejects(
    editLessonPlanWithAssistant(input, fakeClient(textMessage({ reply: 'Done', plan: { ...content, modules: [] } }))),
    { status: 502, message: 'assistantFailed' }
  );
  await assert.rejects(
    editLessonPlanWithAssistant(input, fakeClient({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'not json' }] })),
    { status: 502, message: 'assistantFailed' }
  );
  await assert.rejects(
    editLessonPlanWithAssistant(input, fakeClient({ stop_reason: 'refusal', content: [] })),
    { status: 422, message: 'assistantRefused' }
  );
  await assert.rejects(
    editLessonPlanWithAssistant(input, fakeClient(textMessage({ reply: '', plan: content }, 'max_tokens'))),
    { status: 502, message: 'assistantFailed' }
  );
  const rateLimited = new Anthropic.RateLimitError(429, { type: 'error' }, 'rate limited', new Headers());
  await assert.rejects(editLessonPlanWithAssistant(input, fakeClient(rateLimited)), { status: 429, message: 'assistantBusy' });
});

test('the assistant reports that it is unavailable when no API key is configured', async (context) => {
  const savedKey = process.env.ANTHROPIC_API_KEY;
  context.after(() => {
    if (savedKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = savedKey;
  });
  delete process.env.ANTHROPIC_API_KEY;
  const content = generatedContent();
  await assert.rejects(
    editLessonPlanWithAssistant({ lessonPlan: storedPlan(content), content, instruction: 'x', language: 'en' }),
    { status: 503, message: 'assistantUnavailable' }
  );
});

test('updating a plan replaces its stages in one nested write and recalculates the duration', async () => {
  const content = generatedContent();
  const shorter = { ...content, modules: content.modules.slice(0, 5) };
  let updateArgs;
  const database = {
    lessonPlan: {
      findFirst: async ({ where }) => {
        assert.deepEqual(where, { id: lessonPlanId, authorId: 'teacher-1' });
        return { status: 'DRAFT' };
      },
      update: async (args) => {
        updateArgs = args;
        return storedPlan(shorter);
      }
    }
  };

  const result = await updateLessonPlanContent('teacher-1', lessonPlanId, shorter, database);
  assert.deepEqual(updateArgs.data.modules.deleteMany, {});
  assert.equal(updateArgs.data.modules.create.length, 5);
  assert.deepEqual(updateArgs.data.modules.create.map((row) => row.position), [1, 2, 3, 4, 5]);
  assert.equal(updateArgs.data.durationMinutes, shorter.modules.reduce((total, module) => total + module.minutes, 0));
  assert.equal(result.modules.length, 5);
});

test("updating refuses other teachers' plans and plans that are not drafts", async () => {
  const content = generatedContent();
  const missing = { lessonPlan: { findFirst: async () => null } };
  await assert.rejects(updateLessonPlanContent('teacher-2', lessonPlanId, content, missing), { status: 404, message: 'notFound' });
  const published = { lessonPlan: { findFirst: async () => ({ status: 'PUBLISHED' }) } };
  await assert.rejects(updateLessonPlanContent('teacher-1', lessonPlanId, content, published), { status: 409, message: 'lessonPlanNotEditable' });
});
