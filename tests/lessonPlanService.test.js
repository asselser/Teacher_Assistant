import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createLessonPlan,
  deleteLessonPlan,
  findLessonPlan,
  listLessonPlans,
  mapGeneratedModulesToRows
} from '../server/lessonPlanService.js';
import { buildLessonModules } from '../shared/lessonTemplates.js';

const teacherId = 'teacher-1';
const anotherTeacherId = 'teacher-2';
const lessonPlanId = '8e4a9d11-2b64-4fe9-98ea-772f1f62ce45';

function samplePlan(authorId = teacherId) {
  return {
    id: lessonPlanId,
    authorId,
    topic: 'Water cycle',
    gradeLevel: 5,
    durationMinutes: 45,
    status: 'DRAFT',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    subject: { id: 2, code: 'PHYS', name: 'Physics' },
    modules: [{
      id: 'module-1',
      position: 1,
      title: 'Warm-up',
      objectives: 'Recall prior knowledge.',
      activity: 'Discuss the topic.',
      durationMinutes: 5
    }],
    classLessons: []
  };
}

test('maps all six generated modules to ordered rows with numeric minutes totaling 45', () => {
  const generatedModules = buildLessonModules({
    subject: { id: 2, code: 'PHYS', name: 'Physics' },
    grade: '5',
    topic: 'Water cycle',
    language: 'en'
  });

  const rows = mapGeneratedModulesToRows(generatedModules);

  assert.equal(rows.length, 6);
  assert.deepEqual(rows.map((module) => module.position), [1, 2, 3, 4, 5, 6]);
  assert.ok(rows.every((module) => typeof module.durationMinutes === 'number'));
  assert.equal(rows.reduce((total, module) => total + module.durationMinutes, 0), 45);
  assert.equal(rows[0].objectives, generatedModules[0].objectives);
  assert.equal(rows[0].activity, generatedModules[0].activities);
});

test('generated lesson plan and ordered modules are saved with their objectives', async () => {
  let savedData;
  const database = {
    lessonPlan: {
      async create({ data }) {
        savedData = data;
        return {
          ...samplePlan(),
          ...data,
          subject: { id: 2, code: 'PHYS', name: 'Physics' },
          modules: data.modules.create.map((module, index) => ({ id: `module-${index + 1}`, ...module }))
        };
      }
    }
  };
  const modules = buildLessonModules({
    subject: { id: 2, code: 'PHYS', name: 'Physics' },
    grade: '5',
    topic: 'Water cycle',
    language: 'en'
  });

  const lessonPlan = await createLessonPlan({
    authorId: teacherId,
    subject: { id: 2 },
    topic: 'Water cycle',
    grade: '5',
    modules
  }, database);

  assert.equal(savedData.authorId, teacherId);
  assert.equal(savedData.subjectId, 2);
  assert.equal(savedData.gradeLevel, 5);
  assert.equal(savedData.durationMinutes, 45);
  assert.equal(savedData.modules.create[0].position, 1);
  assert.ok(savedData.modules.create[0].objectives);
  assert.equal(lessonPlan.modules.length, 6);
  assert.equal(lessonPlan.modules[0].activity, modules[0].activities);
});

test('lesson-plan list is restricted to the caller and sorted newest first', async () => {
  let query;
  const database = {
    lessonPlan: {
      async findMany(options) {
        query = options;
        return [samplePlan()];
      }
    }
  };

  const result = await listLessonPlans(teacherId, database);

  assert.deepEqual(query.where, { authorId: teacherId });
  assert.deepEqual(query.orderBy, { createdAt: 'desc' });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, lessonPlanId);
});

test('a teacher cannot read another teacher’s plan', async () => {
  let query;
  const database = {
    lessonPlan: {
      async findFirst(options) {
        query = options;
        return options.where.authorId === anotherTeacherId ? samplePlan(anotherTeacherId) : null;
      }
    }
  };

  await assert.rejects(findLessonPlan(teacherId, lessonPlanId, database), {
    status: 404,
    message: 'notFound'
  });
  assert.deepEqual(query.where, { id: lessonPlanId, authorId: teacherId });
});

test('a teacher cannot delete another teacher’s plan', async () => {
  let deleteAttempted = false;
  let lookup;
  const database = {
    lessonPlan: {
      async findFirst(options) {
        lookup = options;
        return options.where.authorId === anotherTeacherId
          ? { status: 'DRAFT', classLessons: [] }
          : null;
      },
      async deleteMany() {
        deleteAttempted = true;
        return { count: 1 };
      }
    }
  };

  await assert.rejects(deleteLessonPlan(teacherId, lessonPlanId, database), {
    status: 404,
    message: 'notFound'
  });
  assert.deepEqual(lookup.where, { id: lessonPlanId, authorId: teacherId });
  assert.equal(deleteAttempted, false);
});

test('a plan can be deleted only when it is a draft with no scheduled lessons', async () => {
  const database = {
    lessonPlan: {
      async findFirst() {
        return { status: 'PUBLISHED', classLessons: [] };
      },
      async deleteMany() {
        assert.fail('A non-draft plan must not be deleted');
      }
    }
  };

  await assert.rejects(deleteLessonPlan(teacherId, lessonPlanId, database), {
    status: 409,
    message: 'lessonPlanNotDeletable'
  });
});

test('a scheduled draft cannot be deleted', async () => {
  const database = {
    lessonPlan: {
      async findFirst() {
        return { status: 'DRAFT', classLessons: [{ id: 'class-lesson-1' }] };
      },
      async deleteMany() {
        assert.fail('A scheduled plan must not be deleted');
      }
    }
  };

  await assert.rejects(deleteLessonPlan(teacherId, lessonPlanId, database), {
    status: 409,
    message: 'lessonPlanNotDeletable'
  });
});
