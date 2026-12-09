// Lesson-plan content in every supported language. Shared so the server builds plans and the
// frontend shows subject names from one source.
export const supportedLanguages = ['kk', 'ru', 'en'];

// Lesson phases of a short-term plan (ҚМЖ); stored in lesson_plan_modules.phase.
export const lessonPhases = ['START', 'MIDDLE', 'END'];

// Names for the curriculum subjects in prisma/seed.sql, keyed by subjects.code.
// Subjects without an entry (for example a teacher's own subject) show their stored name.
export const subjectNames = {
  MATH: { kk: 'Математика', ru: 'Математика', en: 'Mathematics' },
  PHYS: { kk: 'Физика', ru: 'Физика', en: 'Physics' },
  KAZ_LANG: { kk: 'Қазақ тілі', ru: 'Казахский язык', en: 'Kazakh Language' },
  HIST: { kk: 'Тарих', ru: 'История', en: 'History' },
  BIO: { kk: 'Биология', ru: 'Биология', en: 'Biology' },
  INF: { kk: 'Информатика', ru: 'Информатика', en: 'Informatics' },
  ENG: { kk: 'Ағылшын тілі', ru: 'Английский язык', en: 'English' },
  GEO: { kk: 'География', ru: 'География', en: 'Geography' },
  CHEM: { kk: 'Химия', ru: 'Химия', en: 'Chemistry' },
  PRIMARY: { kk: 'Бастауыш білім', ru: 'Начальное образование', en: 'Primary Education' }
};

// `subject` is a { code, name } object from the API.
export function subjectLabel(subject, language) {
  if (!subject) return '';
  return subjectNames[subject.code]?.[language] ?? subject.name;
}

export function gradeLabel(grade, language) {
  if (language === 'kk') return `${grade}-сынып`;
  if (language === 'ru') return `${grade} класс`;
  return `Grade ${grade}`;
}

export function minutesLabel(minutes, language) {
  return language === 'en' ? `${minutes} minutes` : `${minutes} минут`;
}

// Whole-lesson texts of the plan header and the homework row.
const planTexts = {
  kk: {
    curriculumObjectives: '{gradeNumber}-сынып «{subject}» оқу бағдарламасы бойынша «{topic}» тақырыбына қатысты білім мен дағдыларды меңгеру.',
    lessonGoal: 'Оқушылар «{topic}» тақырыбының негізгі ұғымдарын түсінеді, оларға мысал келтіреді және практикалық тапсырмаларда қолданады.',
    homework: '«{topic}» тақырыбы бойынша 3 практикалық сұрақ немесе есеп құрастырып келу.'
  },
  ru: {
    curriculumObjectives: 'Освоение знаний и умений по теме «{topic}» в соответствии с учебной программой по предмету «{subject}» для {gradeNumber} класса.',
    lessonGoal: 'Учащиеся понимают основные понятия темы «{topic}», приводят примеры и применяют их в практических заданиях.',
    homework: 'Составить 3 практических вопроса или задачи по теме «{topic}».'
  },
  en: {
    curriculumObjectives: 'Master the knowledge and skills of "{topic}" set by the grade {gradeNumber} {subject} curriculum.',
    lessonGoal: 'Students understand the key ideas of "{topic}", give their own examples and apply them in practical tasks.',
    homework: 'Write 3 practical questions or problems about "{topic}".'
  }
};

// One 45-minute lesson in the ҚМЖ layout: beginning, middle and end, each stage with the
// teacher's and students' actions, assessment and resources. Assessed stages total 20 points.
const lessonStages = [
  {
    phase: 'START',
    minutes: 3,
    kk: {
      title: 'Ұйымдастыру кезеңі',
      thinkingLevel: '',
      objectives: 'Оқушыларды сабаққа дайындау және ынтымақтастық атмосферасын құру.',
      teacherActivity: 'Оқушылармен амандасып, түгендейді. «Пазл» әдісімен топқа бөледі: әр оқушы «{topic}» тақырыбына қатысты сөз жазылған карточканың бөлігін алып, өз тобын табады.',
      studentActivity: 'Мұғаліммен амандасады, карточкалар арқылы топқа бөлінеді, топ атауын таңдайды.',
      assessment: 'Мадақтау, қолдау көрсету.',
      resources: 'Қима қағаздар, карточкалар.'
    },
    ru: {
      title: 'Организационный момент',
      thinkingLevel: '',
      objectives: 'Настроить учащихся на урок и создать атмосферу сотрудничества.',
      teacherActivity: 'Приветствует учащихся, отмечает отсутствующих. Делит класс на группы методом «Пазл»: каждый ученик получает часть карточки со словом по теме «{topic}» и находит свою группу.',
      studentActivity: 'Приветствуют учителя, делятся на группы по карточкам, выбирают название группы.',
      assessment: 'Похвала, поддержка.',
      resources: 'Разрезные карточки.'
    },
    en: {
      title: 'Organisation',
      thinkingLevel: '',
      objectives: 'Get students ready for the lesson and set a cooperative atmosphere.',
      teacherActivity: 'Greets the class and takes the register. Forms groups with the "Puzzle" method: each student takes part of a card with a word about "{topic}" and finds their group.',
      studentActivity: 'Greet the teacher, form groups using the cards and choose a group name.',
      assessment: 'Praise and encouragement.',
      resources: 'Cut-up cards.'
    }
  },
  {
    phase: 'START',
    minutes: 5,
    kk: {
      title: 'Үй тапсырмасын тексеру және өткен сабаққа шолу',
      thinkingLevel: 'Білу',
      objectives: 'Өткен сабақтағы білімді еске түсіріп, «{topic}» тақырыбымен байланыстыру.',
      teacherActivity: 'Үй тапсырмасының орындалуын тексереді. «Блиц-сұрақ» әдісімен өткен сабақ бойынша 5 қысқа сұрақ қояды және оларды «{topic}» тақырыбына байланыстырады.',
      studentActivity: 'Үй тапсырмасын тексертеді, блиц сұрақтарға жауап беріп, өткен сабақты еске түсіреді.',
      assessment: 'Әр дұрыс жауапқа 1 балл. Барлығы 5 балл.',
      resources: 'Презентация, сұрақ карточкалары.'
    },
    ru: {
      title: 'Проверка домашнего задания и повторение',
      thinkingLevel: 'Знание',
      objectives: 'Актуализировать знания прошлого урока и связать их с темой «{topic}».',
      teacherActivity: 'Проверяет выполнение домашнего задания. Методом «Блиц-опрос» задаёт 5 коротких вопросов по прошлому уроку и связывает их с темой «{topic}».',
      studentActivity: 'Показывают домашнее задание, отвечают на блиц-вопросы, вспоминают прошлый урок.',
      assessment: '1 балл за каждый верный ответ. Всего 5 баллов.',
      resources: 'Презентация, карточки с вопросами.'
    },
    en: {
      title: 'Homework check and review',
      thinkingLevel: 'Knowledge',
      objectives: 'Recall the previous lesson and link it to "{topic}".',
      teacherActivity: 'Checks the homework. Runs a "Quick-fire questions" round of 5 short questions on the previous lesson and links them to "{topic}".',
      studentActivity: 'Hand in the homework, answer the quick-fire questions and recall the previous lesson.',
      assessment: '1 point for each correct answer. 5 points in total.',
      resources: 'Slides, question cards.'
    }
  },
  {
    phase: 'MIDDLE',
    minutes: 8,
    kk: {
      title: 'Жаңа сабақ',
      thinkingLevel: 'Түсіну',
      objectives: '«{subject}» пәні бойынша «{topic}» тақырыбының негізгі ұғымдарын түсіну.',
      teacherActivity: 'Сабақтың тақырыбы мен мақсатын таныстырады. «{topic}» тақырыбын {gradeNumber}-сынып оқушыларына түсінікті мысалдармен, презентация немесе бейнежазба арқылы түсіндіреді. Сұрақтар қояды: «Бұл ұғым дегеніміз не?», «Оған қандай мысал келтіре аламыз?»',
      studentActivity: 'Жаңа материалды тыңдап, негізгі ұғымдарды дәптерге жазады, сұрақтарға жауап береді.',
      assessment: 'Ауызша кері байланыс, мадақтау.',
      resources: 'Презентация, бейнежазба, оқулық.'
    },
    ru: {
      title: 'Новый материал',
      thinkingLevel: 'Понимание',
      objectives: 'Понять основные понятия темы «{topic}» по предмету «{subject}».',
      teacherActivity: 'Сообщает тему и цель урока. Объясняет тему «{topic}» на примерах, понятных ученикам {gradeNumber} класса, с помощью презентации или видео. Задаёт вопросы: «Что означает это понятие?», «Какой пример можно привести?»',
      studentActivity: 'Слушают объяснение, записывают ключевые понятия в тетрадь, отвечают на вопросы.',
      assessment: 'Устная обратная связь, похвала.',
      resources: 'Презентация, видео, учебник.'
    },
    en: {
      title: 'New material',
      thinkingLevel: 'Understanding',
      objectives: 'Understand the key ideas of "{topic}" in {subject}.',
      teacherActivity: 'Shares the topic and lesson goal. Explains "{topic}" with examples suited to grade {gradeNumber}, using slides or a video. Asks: "What does this idea mean?", "What example can we give?"',
      studentActivity: 'Listen, write the key ideas in their notebooks and answer the questions.',
      assessment: 'Oral feedback and praise.',
      resources: 'Slides, video, textbook.'
    }
  },
  {
    phase: 'MIDDLE',
    minutes: 10,
    kk: {
      title: 'Топтық жұмыс',
      thinkingLevel: 'Қолдану',
      objectives: 'Жаңа білімді топпен бірлесіп практикалық тапсырмаларда қолдану.',
      teacherActivity: 'Әр топқа «{topic}» бойынша практикалық тапсырмалар береді. Әр дұрыс орындалған тапсырмаға 1 балл, барлық тапсырманы бірінші болып дұрыс аяқтаған топқа қосымша 1 балл беріледі. Топтардың жұмысын бақылап, бағыт береді.',
      studentActivity: 'Топпен бірлесіп тапсырмаларды орындайды, нәтижесін сыныпқа таныстырады.',
      assessment: 'Дескриптор: тапсырмаларды дұрыс орындайды – 6 балл; бірінші болып аяқтайды – 1 балл. Барлығы 7 балл. Топтар бірін-бірі бағалайды.',
      resources: 'Тапсырма карточкалары, постер, маркерлер.'
    },
    ru: {
      title: 'Групповая работа',
      thinkingLevel: 'Применение',
      objectives: 'Применить новые знания в практических заданиях в группе.',
      teacherActivity: 'Выдаёт каждой группе практические задания по теме «{topic}». За каждое верное задание группа получает 1 балл, группа, первой верно выполнившая все задания, получает ещё 1 балл. Наблюдает за работой и направляет.',
      studentActivity: 'Выполняют задания в группе и представляют результат классу.',
      assessment: 'Дескриптор: верно выполняют задания – 6 баллов; завершают первыми – 1 балл. Всего 7 баллов. Взаимооценивание групп.',
      resources: 'Карточки с заданиями, постер, маркеры.'
    },
    en: {
      title: 'Group work',
      thinkingLevel: 'Application',
      objectives: 'Apply the new knowledge to practical tasks as a group.',
      teacherActivity: 'Gives each group practical tasks about "{topic}". Each correct task earns 1 point; the first group to finish all tasks correctly gets 1 extra point. Monitors the groups and guides them.',
      studentActivity: 'Complete the tasks together and present the result to the class.',
      assessment: 'Descriptor: completes the tasks correctly – 6 points; finishes first – 1 point. 7 points in total. Groups assess each other.',
      resources: 'Task cards, poster paper, markers.'
    }
  },
  {
    phase: 'MIDDLE',
    minutes: 2,
    kk: {
      title: 'Сергіту сәті',
      thinkingLevel: '',
      objectives: 'Оқушылардың зейінін қалпына келтіру.',
      teacherActivity: 'Әуенмен қысқа сергіту жаттығуын жүргізеді.',
      studentActivity: 'Бейнежазбадағы қимылдарды әуен ырғағына сай қайталайды.',
      assessment: 'Мадақтау.',
      resources: 'Бейнежазба, әуен.'
    },
    ru: {
      title: 'Физминутка',
      thinkingLevel: '',
      objectives: 'Восстановить внимание учащихся.',
      teacherActivity: 'Проводит короткую разминку под музыку.',
      studentActivity: 'Повторяют движения из видео в ритм музыки.',
      assessment: 'Похвала.',
      resources: 'Видео, музыка.'
    },
    en: {
      title: 'Movement break',
      thinkingLevel: '',
      objectives: 'Refresh students\' attention.',
      teacherActivity: 'Leads a short movement break to music.',
      studentActivity: 'Copy the moves from the video in time with the music.',
      assessment: 'Praise.',
      resources: 'Video, music.'
    }
  },
  {
    phase: 'MIDDLE',
    minutes: 10,
    kk: {
      title: 'Жеке жұмыс',
      thinkingLevel: 'Талдау',
      objectives: '«{topic}» тақырыбы бойынша білімді өз бетінше қолданып, нәтижені талдау.',
      teacherActivity: 'Әр оқушыға күрделілігі әртүрлі A, B, C тапсырмаларын береді (A – білу, B – қолдану, C – талдау). Қажет болса, жеке қолдау көрсетеді.',
      studentActivity: 'A, B, C тапсырмаларын өз бетінше орындайды, жауабын үлгімен салыстырып тексереді.',
      assessment: 'Дескриптор: A тапсырмасы – 2 балл; B тапсырмасы – 3 балл; C тапсырмасы – 3 балл. Барлығы 8 балл. Өзін-өзі бағалау.',
      resources: 'Жұмыс парағы, оқулық.'
    },
    ru: {
      title: 'Индивидуальная работа',
      thinkingLevel: 'Анализ',
      objectives: 'Самостоятельно применить знания по теме «{topic}» и проанализировать результат.',
      teacherActivity: 'Выдаёт каждому ученику задания A, B, C разного уровня (A – знание, B – применение, C – анализ). При необходимости оказывает индивидуальную поддержку.',
      studentActivity: 'Самостоятельно выполняют задания A, B, C и сверяют ответы с образцом.',
      assessment: 'Дескриптор: задание A – 2 балла; задание B – 3 балла; задание C – 3 балла. Всего 8 баллов. Самооценивание.',
      resources: 'Рабочий лист, учебник.'
    },
    en: {
      title: 'Individual work',
      thinkingLevel: 'Analysis',
      objectives: 'Apply knowledge of "{topic}" independently and analyse the result.',
      teacherActivity: 'Gives each student tasks A, B and C of rising difficulty (A – knowledge, B – application, C – analysis). Supports individual students where needed.',
      studentActivity: 'Complete tasks A, B and C on their own and check their answers against a model.',
      assessment: 'Descriptor: task A – 2 points; task B – 3 points; task C – 3 points. 8 points in total. Self-assessment.',
      resources: 'Worksheet, textbook.'
    }
  },
  {
    phase: 'END',
    minutes: 7,
    kk: {
      title: 'Рефлексия және бағалау',
      thinkingLevel: 'Бағалау',
      objectives: 'Сабақта не үйренгенін саралап, өз нәтижесін бағалау.',
      teacherActivity: 'Сабақты қорытындылайды. «Бағдаршам» рефлексиясын өткізеді. Сабақ бойы жиналған ұпайларды есептеп, үй тапсырмасын түсіндіреді.',
      studentActivity: '«Бүгін мен ... үйрендім», «Маған ... қиын болды» сөйлемдерін аяқтайды, стикерді бағдаршамның тиісті түсіне жапсырады.',
      assessment: 'Жалпы 20 балл. Оқушылар ұпайларын бағалау парағына жазады.',
      resources: 'Стикерлер, «Бағдаршам» постері, бағалау парағы.'
    },
    ru: {
      title: 'Рефлексия и оценивание',
      thinkingLevel: 'Оценка',
      objectives: 'Осмыслить изученное и оценить свой результат.',
      teacherActivity: 'Подводит итоги урока. Проводит рефлексию «Светофор». Подсчитывает баллы, набранные за урок, и объясняет домашнее задание.',
      studentActivity: 'Заканчивают предложения «Сегодня я узнал(а)…», «Мне было трудно…» и клеят стикер на нужный цвет светофора.',
      assessment: 'Всего 20 баллов. Ученики записывают баллы в оценочный лист.',
      resources: 'Стикеры, постер «Светофор», оценочный лист.'
    },
    en: {
      title: 'Reflection and assessment',
      thinkingLevel: 'Evaluation',
      objectives: 'Reflect on what was learned and assess one\'s own result.',
      teacherActivity: 'Sums up the lesson. Runs a "Traffic light" reflection. Adds up the points earned during the lesson and explains the homework.',
      studentActivity: 'Finish the sentences "Today I learned..." and "I found ... difficult" and put a sticker on the matching traffic-light colour.',
      assessment: '20 points in total. Students record their points on the assessment sheet.',
      resources: 'Sticky notes, "Traffic light" poster, assessment sheet.'
    }
  }
];

function fillTemplate(template, values) {
  return template.replace(/\{(\w+)\}/g, (placeholder, name) => values[name] ?? placeholder);
}

export function buildLessonModules({ subject, grade, topic, language }) {
  const values = { topic, subject: subjectLabel(subject, language), gradeNumber: grade };
  return lessonStages.map((stage, index) => {
    const text = stage[language];
    return {
      id: index + 1,
      phase: stage.phase,
      title: text.title,
      thinkingLevel: text.thinkingLevel,
      targetGrade: gradeLabel(grade, language),
      objectives: fillTemplate(text.objectives, values),
      duration: minutesLabel(stage.minutes, language),
      minutes: stage.minutes,
      teacherActivity: fillTemplate(text.teacherActivity, values),
      studentActivity: fillTemplate(text.studentActivity, values),
      assessment: text.assessment,
      resources: text.resources
    };
  });
}

// Builds the whole short-term plan: curriculum objectives, goal, homework and ordered stages.
export function buildLessonPlan({ subject, grade, topic, language }) {
  const values = { topic, subject: subjectLabel(subject, language), gradeNumber: grade };
  return {
    curriculumObjectives: fillTemplate(planTexts[language].curriculumObjectives, values),
    lessonGoal: fillTemplate(planTexts[language].lessonGoal, values),
    homework: fillTemplate(planTexts[language].homework, values),
    modules: buildLessonModules({ subject, grade, topic, language })
  };
}

// Converts a plan from the API (GET /api/lesson-plans/:id) to the editable content shape that
// PUT /api/lesson-plans/:id and the AI assistant use. Plans saved before the ҚМЖ layout have no
// phase, so their stages count as the middle of the lesson.
export function lessonPlanContent(lessonPlan) {
  return {
    curriculumObjectives: lessonPlan.curriculumObjectives ?? '',
    lessonGoal: lessonPlan.lessonGoal ?? '',
    homework: lessonPlan.homework ?? '',
    modules: lessonPlan.modules.map((module) => ({
      phase: module.phase ?? 'MIDDLE',
      title: module.title,
      thinkingLevel: module.thinkingLevel ?? '',
      objectives: module.objectives ?? '',
      minutes: module.durationMinutes,
      teacherActivity: module.activity,
      studentActivity: module.studentActivity ?? '',
      assessment: module.assessment ?? '',
      resources: module.resources ?? ''
    }))
  };
}
