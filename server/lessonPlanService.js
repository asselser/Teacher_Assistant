import { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';
import { RequestError } from './http.js';
import { toPublicSubject } from './subjectService.js';

export { lessonPlanContent as toLessonPlanContent } from '../shared/lessonTemplates.js';

const lessonPlanInclude = {
  subject: true,
  modules: { orderBy: { position: 'asc' } }
};

export function mapGeneratedModulesToRows(generatedModules) {
  return generatedModules.map((module, index) => ({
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
  }));
}

export function toPublicLessonPlan(lessonPlan) {
  return {
    id: lessonPlan.id,
    topic: lessonPlan.topic,
    gradeLevel: lessonPlan.gradeLevel,
    durationMinutes: lessonPlan.durationMinutes,
    curriculumObjectives: lessonPlan.curriculumObjectives ?? null,
    lessonGoal: lessonPlan.lessonGoal ?? null,
    homework: lessonPlan.homework ?? null,
    status: lessonPlan.status,
    createdAt: lessonPlan.createdAt,
    subject: toPublicSubject(lessonPlan.subject),
    modules: lessonPlan.modules.map((module) => ({
      id: module.id,
      position: module.position,
      phase: module.phase ?? null,
      title: module.title,
      thinkingLevel: module.thinkingLevel ?? null,
      objectives: module.objectives,
      activity: module.activity,
      studentActivity: module.studentActivity ?? null,
      assessment: module.assessment ?? null,
      resources: module.resources ?? null,
      durationMinutes: module.durationMinutes
    }))
  };
}

export async function createLessonPlan({ authorId, subject, topic, grade, curriculumObjectives, lessonGoal, homework, modules }, database = prisma) {
  const moduleRows = mapGeneratedModulesToRows(modules);
  const lessonPlan = await database.lessonPlan.create({
    data: {
      authorId,
      subjectId: subject.id,
      topic,
      gradeLevel: Number(grade),
      curriculumObjectives,
      lessonGoal,
      homework,
      durationMinutes: moduleRows.reduce((total, module) => total + module.durationMinutes, 0),
      modules: { create: moduleRows }
    },
    include: lessonPlanInclude
  });
  return toPublicLessonPlan(lessonPlan);
}

export async function listLessonPlans(authorId, database = prisma) {
  const lessonPlans = await database.lessonPlan.findMany({
    where: { authorId },
    orderBy: { createdAt: 'desc' },
    include: lessonPlanInclude
  });
  return lessonPlans.map(toPublicLessonPlan);
}

export async function findLessonPlan(authorId, id, database = prisma) {
  const lessonPlan = await database.lessonPlan.findFirst({
    where: { id, authorId },
    include: lessonPlanInclude
  });
  if (!lessonPlan) throw new RequestError(404, 'notFound');
  return toPublicLessonPlan(lessonPlan);
}

export async function deleteLessonPlan(authorId, id, database = prisma) {
  const lessonPlan = await database.lessonPlan.findFirst({
    where: { id, authorId },
    select: { status: true, classLessons: { select: { id: true } } }
  });
  if (!lessonPlan) throw new RequestError(404, 'notFound');
  if (lessonPlan.status !== 'DRAFT' || lessonPlan.classLessons.length > 0) {
    throw new RequestError(409, 'lessonPlanNotDeletable');
  }

  let result;
  try {
    result = await database.lessonPlan.deleteMany({ where: { id, authorId, status: 'DRAFT' } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      throw new RequestError(409, 'lessonPlanNotDeletable');
    }
    throw error;
  }
  if (result.count !== 1) throw new RequestError(409, 'lessonPlanNotDeletable');
}

// Replaces the plan's header texts, homework and stages with edited content (validated by
// validateLessonPlanContent). Only the author's drafts can be edited.
export async function updateLessonPlanContent(authorId, id, content, database = prisma) {
  const lessonPlan = await database.lessonPlan.findFirst({ where: { id, authorId }, select: { status: true } });
  if (!lessonPlan) throw new RequestError(404, 'notFound');
  if (lessonPlan.status !== 'DRAFT') throw new RequestError(409, 'lessonPlanNotEditable');

  const moduleRows = mapGeneratedModulesToRows(content.modules);
  // One nested write, so the old stages are removed and the new ones created atomically.
  const updatedPlan = await database.lessonPlan.update({
    where: { id },
    data: {
      curriculumObjectives: content.curriculumObjectives,
      lessonGoal: content.lessonGoal,
      homework: content.homework,
      durationMinutes: moduleRows.reduce((total, module) => total + module.durationMinutes, 0),
      modules: { deleteMany: {}, create: moduleRows }
    },
    include: lessonPlanInclude
  });
  return toPublicLessonPlan(updatedPlan);
}
