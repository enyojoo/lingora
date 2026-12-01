import missions from "../data/guided-missions.v1.json" with { type: "json" };
import type { Unit } from "./course";
import { lessonSteps } from "./activities.ts";
import { applyAuthors } from "./guided-authors.ts";

export type Pair = readonly [string, string];
export type Stage = (typeof lessonSteps)[number];
export type Round = {
  id: string;
  stage: Stage;
  task: Pair;
  model?: Pair;
  audio?: string;
  choices?: string[];
  correct?: number;
  picture?: "faces" | "menu";
  partner?: Pair;
  extra?: boolean;
  order?: string[];
  menuCaption?: Pair;
  soloCue?: Pair;
  /** Language being learned in this round. Defaults to English. */
  lang?: "en" | "ru";
  /** Letter-by-letter reading aid for Cyrillic models. */
  translit?: string;
};
export type LessonState = {
  revision: number;
  minutes: 30 | 45;
  round_id: string;
  results: Record<string, "done" | "skipped">;
  social: "alone" | "invite" | "offer" | "joined";
  teacher_leads: boolean;
  finished: boolean;
  started: boolean;
};
export type GuidedPersonal = {
  favouriteFood?: string;
  teacherWords?: { en: string; ru: string }[];
};

type Lesson = Extract<Unit, { kind: "lesson" }>;

const menuCaption: Pair = [
  "Menu: tomato soup, carrot salad, orange juice and water.",
  "Меню: томатный суп, морковный салат, апельсиновый сок и вода.",
];

export function menuOrderChoices(favourite?: string) {
  const dish = favourite?.trim() || "carrot salad";
  const choices = [
    "Tomato soup and water",
    `${dish} and orange juice`,
    "Tomato soup and orange juice",
  ];
  return { choices, correct: 0, menuCaption: menuCaption };
}

export function buildRounds(
  id: string,
  l: Lesson,
  prior: Pair | null,
  personal: GuidedPersonal = {}
): Round[] {
  const mission = missions[id as keyof typeof missions];
  const rounds: Round[] = [];
  const add = (
    stage: Stage,
    key: string,
    task: Pair,
    detail: Partial<Round> = {}
  ) => rounds.push({ ...detail, stage, id: stage + "." + key, task });
  const phrases = l.material.phrases;
  const words = l.material.words.slice(0, 8);

  add(
    "warmup",
    "recall",
    prior
      ? [
          "Recall the English for this cue. Say it once, then use it with a different detail.",
          "Вспомни английскую фразу по подсказке. Произнеси её, затем измени одну деталь.",
        ]
      : [
          "Greet someone at the door. Listen to the model, then try it from memory.",
          "Поздоровайся с гостем у двери. Послушай образец и повтори по памяти.",
        ],
    { model: prior || ["Hello!", "Привет!"] }
  );
  add(
    "warmup",
    "exchange",
    [
      "Try the greeting again. This time let the other person start.",
      "Повтори приветствие. На этот раз пусть собеседник начнёт.",
    ],
    { model: phrases[0], extra: true }
  );

  words.forEach(([, en, ru], i) => {
    add(
      "words",
      "word" + i,
      [
        "Say the English word, then open the model and check the pronunciation.",
        "Назови слово по-английски, затем открой образец и проверь произношение.",
      ],
      { model: [en, ru] }
    );
  });

  const choose = (
    stage: Stage,
    key: string,
    task: Pair,
    audio: string,
    labels: string[],
    answer: number,
    extra = false
  ) => {
    const options = Array.from(new Set(labels));
    if (options.length < 2) return;
    const rotate = (answer + id.charCodeAt(id.length - 1)) % options.length;
    const rotated = options.slice(rotate).concat(options.slice(0, rotate));
    add(stage, key, task, {
      audio,
      choices: rotated,
      correct: rotated.indexOf(labels[answer]),
      extra,
    });
  };

  for (const i of [0, 1, 2]) {
    const items = phrases.slice(0, 3);
    if (i >= items.length) continue;
    choose(
      "listening",
      "listen" + i,
      [
        "Listen and choose what the speaker means.",
        "Послушай и выбери смысл фразы.",
      ],
      items[i][0],
      items.map((x) => x[1]),
      i,
      i === 2
    );
  }

  add(
    "practice",
    "pattern",
    [
      "Use the pattern to make one sentence about a fictional person.",
      "Составь по образцу предложение о вымышленном человеке.",
    ],
    { model: l.grammar }
  );
  const example =
    phrases.find(
      (p) => p[0].split(/\s+/).length >= 3 && !/[…/]/.test(p[0])
    ) || phrases[0];
  add(
    "practice",
    "build",
    [
      "Build the English sentence.",
      "Собери фразу на английском.",
    ],
    { model: example, order: example[0].split(/\s+/) }
  );
  add(
    "practice",
    "vary",
    [
      "Change a word or detail and say the new sentence. Explain how the meaning changed.",
      "Измени слово или деталь и произнеси новую фразу. Объясни, как изменился смысл.",
    ],
    { model: example, extra: true }
  );

  for (const role of [0, 1]) {
    l.material.dialog.forEach(([en, ru], i) => {
      const speaking = i % 2 === role;
      const clean = en.replace(/^[AB]:\s*/, "");
      add(
        "dialogue",
        "role" + role + "line" + i,
        speaking
          ? [
              "It’s your turn. Say this line in English, then check the model.",
              "Твоя очередь. Произнеси реплику по-английски и проверь по образцу.",
            ]
          : [
              "Listen to your partner’s line. Prepare your reply.",
              "Послушай реплику собеседника. Подготовь ответ.",
            ],
        {
          model: [clean, ru],
          audio: speaking ? undefined : clean,
          partner: speaking
            ? [
                "Listen and give them time to answer.",
                "Выслушай и дай время на ответ.",
              ]
            : [
                "Read this model aloud for the learner.",
                "Прочитай ученице эту реплику вслух.",
              ],
          extra: role === 1,
        }
      );
    });
  }

  add(
    "conversation",
    "mission",
    [l.material.game, l.material.gameRu],
    {
      model: mission.cue as unknown as Pair,
      audio: mission.cue[0],
      partner: [
        "Take the other role. Ask one follow-up using a word from today.",
        "Возьми вторую роль. Задай уточняющий вопрос со словом из урока.",
      ],
      soloCue: [
        "Alone: answer both sides yourself or use the recorded cue as your partner.",
        "В одиночку: ответь за обе стороны или используй запись как партнёра.",
      ],
    }
  );

  const prompt = l.material.cards[0];
  if (prompt)
    add("conversation", "card", [prompt[0], prompt[1]], {
      model: [
        prompt[2].split(" / ")[0],
        prompt[2].split(" / ").slice(1).join(" / ") || prompt[1],
      ],
    });
  add("conversation", "variation", l.scene, {
    model: phrases[1] || phrases[0],
    extra: true,
  });
  add("reflection", "transfer", mission.exit as unknown as Pair, {
    model: phrases.at(-1),
  });

  const menu = menuOrderChoices(personal.favouriteFood);
  const swap = personal.favouriteFood?.trim() || "carrots";
  applyAuthors(id, rounds, menu);

  for (const round of rounds) {
    if (round.id === "conversation.replace" && round.model) {
      round.model = [`Let's add ${swap} instead.`, `Давай вместо них добавим ${swap}.`];
    }
    if (round.id === "conversation.takeorder" && round.picture === "menu") {
      round.choices = menu.choices;
      round.correct = menu.correct;
      round.menuCaption = menu.menuCaption;
    }
  }

  const customWords = personal.teacherWords ?? [];
  let anchor = rounds.findIndex((r) => r.id === "words.word0");
  if (anchor < 0) anchor = rounds.findIndex((r) => r.stage === "words");
  customWords.forEach((word, i) => {
    const at = anchor + 1 + i;
    rounds.splice(at, 0, {
      stage: "words",
      id: "words.teacher" + i,
      task: [
        "Your teacher added this word. Say it in English and use it once.",
        "Преподаватель добавил это слово. Произнеси по-английски и используй один раз.",
      ],
      model: [word.en, word.ru],
    });
  });

  return rounds;
}

export function routeLength(rounds: Round[], minutes: 30 | 45) {
  return rounds.filter((r) => !r.extra || minutes === 45).length;
}