import { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';
import { RequestError } from './http.js';
import { toPublicSubject } from './subjectService.js';

const lessonPlanInclude = {
  subject: true,
  modules: { orderBy: { position: 'asc' } }
};

export function mapGeneratedModulesToRows(generatedModules) {
  return generatedModules.map((module, index) => ({
    position: index + 1,
    title: module.title,
    objectives: module.objectives,
    activity: module.activities,
    durationMinutes: module.minutes
  }));
}

export function toPublicLessonPlan(lessonPlan) {
  return {
    id: lessonPlan.id,
    topic: lessonPlan.topic,
    gradeLevel: lessonPlan.gradeLevel,
    durationMinutes: lessonPlan.durationMinutes,
    status: lessonPlan.status,
    createdAt: lessonPlan.createdAt,
    subject: toPublicSubject(lessonPlan.subject),
    modules: lessonPlan.modules.map((module) => ({
      id: module.id,
      position: module.position,
      title: module.title,
      objectives: module.objectives,
      activity: module.activity,
      durationMinutes: module.durationMinutes
    }))
  };
}

export async function createLessonPlan({ authorId, subject, topic, grade, modules }, database = prisma) {
  const moduleRows = mapGeneratedModulesToRows(modules);
  const lessonPlan = await database.lessonPlan.create({
    data: {
      authorId,
      subjectId: subject.id,
      topic,
      gradeLevel: Number(grade),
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
