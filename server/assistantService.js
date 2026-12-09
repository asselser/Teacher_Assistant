// AssistantService: edits a saved ҚМЖ with Claude, following the teacher's instruction.
// Claude returns the whole edited plan as JSON (structured outputs), which is validated with the
// same rules as a manual edit before it is saved.
import Anthropic from '@anthropic-ai/sdk';
import { RequestError } from './http.js';
import { lessonPhases } from '../shared/lessonTemplates.js';
import { validateLessonPlanContent } from '../shared/validation.js';

export const assistantModel = 'claude-opus-5-5';

const languageNames = { kk: 'Kazakh', ru: 'Russian', en: 'English' };

const stageSchema = {
  type: 'object',
  properties: {
    phase: { type: 'string', enum: lessonPhases },
    title: { type: 'string' },
    thinkingLevel: { type: 'string' },
    objectives: { type: 'string' },
    minutes: { type: 'integer' },
    teacherActivity: { type: 'string' },
    studentActivity: { type: 'string' },
    assessment: { type: 'string' },
    resources: { type: 'string' }
  },
  required: ['phase', 'title', 'thinkingLevel', 'objectives', 'minutes', 'teacherActivity', 'studentActivity', 'assessment', 'resources'],
  additionalProperties: false
};

export const assistantResponseSchema = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    plan: {
      type: 'object',
      properties: {
        curriculumObjectives: { type: 'string' },
        lessonGoal: { type: 'string' },
        homework: { type: 'string' },
        modules: { type: 'array', items: stageSchema }
      },
      required: ['curriculumObjectives', 'lessonGoal', 'homework', 'modules'],
      additionalProperties: false
    }
  },
  required: ['reply', 'plan'],
  additionalProperties: false
};

const systemPrompt = `You help a school teacher in Kazakhstan edit a short-term lesson plan (ҚМЖ, қысқа мерзімді жоспар) before they print or download it.

You receive the current plan as JSON and the teacher's instruction. Apply the instruction and return the whole plan, including the parts you did not change, plus a short reply to the teacher.

Rules for the plan:
- Change only what the instruction asks for, and whatever must change with it (for example, minutes of other stages when a stage gets longer). Keep every other text exactly as it is.
- Keep the plan's language unless the teacher asks to translate it.
- Stages stay in lesson order: START stages first, then MIDDLE, then END. Allowed phases: START, MIDDLE, END.
- Each stage has 1 to 90 minutes, there are 1 to 12 stages, and the lesson lasts 10 to 180 minutes in total. Keep the original total length unless the teacher asks to change it.
- curriculumObjectives has at most 300 characters, a stage title at most 120, thinkingLevel at most 30 (a Bloom level such as "Түсіну" or "Қолдану", or an empty string), every other text at most 2000.
- teacherActivity and objectives are never empty. studentActivity, assessment and resources may be empty strings.
- Write content that is accurate and suitable for the grade and subject.
- If the instruction is unclear, unrelated to the lesson plan, or cannot be done within these rules, return the plan unchanged and explain why in the reply.

Rules for the reply: one to three short sentences in the teacher's interface language (given below), saying what you changed.`;

let defaultClient = null;

function assistantClient() {
  if (!process.env.ANTHROPIC_API_KEY) throw new RequestError(503, 'assistantUnavailable');
  defaultClient ??= new Anthropic();
  return defaultClient;
}

function lessonContext(lessonPlan) {
  return {
    subject: lessonPlan.subject?.name ?? '',
    grade: lessonPlan.gradeLevel,
    topic: lessonPlan.topic
  };
}

// Maps Anthropic SDK errors to the API's own error codes; anything unexpected is rethrown.
function toRequestError(error) {
  if (error instanceof Anthropic.RateLimitError) return new RequestError(429, 'assistantBusy');
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new RequestError(503, 'assistantUnavailable');
  }
  if (error instanceof Anthropic.APIError) return new RequestError(502, 'assistantFailed');
  return error;
}

// Returns { reply, content } where content is validated, ready for updateLessonPlanContent.
export async function editLessonPlanWithAssistant({ lessonPlan, content, instruction, language }, client = assistantClient()) {
  const userMessage = [
    `Interface language for the reply: ${languageNames[language] ?? 'Kazakh'}.`,
    `Lesson: ${JSON.stringify(lessonContext(lessonPlan))}`,
    `Current plan:\n${JSON.stringify(content)}`,
    `Teacher's instruction:\n${instruction}`
  ].join('\n\n');

  let message;
  try {
    message = await client.beta.messages.stream({
      model: assistantModel,
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: assistantResponseSchema } },
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }]
    }).finalMessage();
  } catch (error) {
    throw toRequestError(error);
  }

  if (message.stop_reason === 'refusal') throw new RequestError(422, 'assistantRefused');
  if (message.stop_reason === 'max_tokens') throw new RequestError(502, 'assistantFailed');

  const text = message.content.filter((block) => block.type === 'text').map((block) => block.text).join('');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new RequestError(502, 'assistantFailed');
  }
  const { values, error } = validateLessonPlanContent(parsed?.plan);
  if (error) throw new RequestError(502, 'assistantFailed');
  const reply = typeof parsed.reply === 'string' ? parsed.reply.trim().slice(0, 1000) : '';
  return { reply, content: values };
}
