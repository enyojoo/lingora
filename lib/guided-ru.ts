import part1 from "../data/en-ru.v1.json" with { type: "json" };
import part2 from "../data/en-ru.part-2.json" with { type: "json" };
import part3 from "../data/en-ru.part-3.json" with { type: "json" };
import part4 from "../data/en-ru.part-4.json" with { type: "json" };
import type { Pair, Round, Stage } from "./guided.ts";
import { forLearner, retarget } from "./ru-forms.ts";
import { translit } from "./translit.ts";

type Layer = {
  title: Pair;
  goal: Pair;
  game?: Pair;
  home?: Pair;
  scene?: Pair;
  sound: { task: Pair; model: Pair; tr: string };
  grammar: { task: Pair; model: Pair };
};
export const russianLayer = {
  ...part1.lessons,
  ...part2.lessons,
  ...part3.lessons,
  ...part4.lessons,
} as unknown as Record<string, Layer>;
export const russianUnitIds = Object.keys(russianLayer);

/** Everything the builder needs from the bilingual source lesson (English first, Russian second). */
export type RussianSource = {
  words: readonly (readonly string[])[];
  phrases: readonly Pair[];
  dialog: readonly Pair[];
  cards: readonly (readonly string[])[];
  scene: Pair;
  game: Pair;
  mission: { cue: Pair; exit: Pair };
  starterRu: Record<string, string>;
  prior: Pair | null;
  teacherWords?: { en: string; ru: string }[];
};

/** Target-language model: [Russian, English gloss]. */
const model = (p: Pair): Pair => [forLearner(p[1]), p[0]];

export function buildRoundsRu(id: string, src: RussianSource): Round[] {
  const layer = russianLayer[id];
  if (!layer) throw Error("No Russian layer for " + id);
  const rounds: Round[] = [];
  const add = (stage: Stage, key: string, task: Pair, detail: Partial<Round> = {}) =>
    rounds.push({ lang: "ru", ...detail, stage, id: stage + "." + key, task });
  const phrases = src.phrases.map((p) => [p[0], forLearner(p[1])] as Pair);

  add(
    "warmup",
    "recall",
    src.prior
      ? [
          "Recall the Russian for this cue. Say it once, then change one detail.",
          "Вспомни русскую фразу по подсказке. Произнеси её, затем измени одну деталь.",
        ]
      : [
          "Greet a friend at the door. Listen to the model, then try it from memory.",
          "Поздоровайся с гостем у двери. Послушай образец и повтори по памяти.",
        ],
    { model: src.prior ? model(src.prior) : ["Привет!", "Hello!"] }
  );
  add(
    "warmup",
    "exchange",
    [
      "Try the greeting again. This time let the other person start.",
      "Повтори приветствие. На этот раз пусть собеседник начнёт.",
    ],
    { model: model(phrases[0]), extra: true }
  );

  add("words", "sound", layer.sound.task, {
    model: layer.sound.model,
    audio: undefined,
    translit: layer.sound.tr,
  });
  src.words.slice(0, 8).forEach(([, en, ru], i) => {
    add(
      "words",
      "word" + i,
      [
        "Say the Russian word, then open the model and check how it is read.",
        "Назови слово по-русски, затем открой образец и проверь чтение.",
      ],
      { model: [forLearner(ru), en] }
    );
  });
  (src.teacherWords ?? []).forEach((w, i) =>
    add(
      "words",
      "teacher" + i,
      [
        "Your teacher added this word. Say it in Russian and use it once.",
        "Преподаватель добавил это слово. Произнеси по-русски и используй один раз.",
      ],
      { model: [w.ru, w.en] }
    )
  );

  const items = phrases.slice(0, 3);
  items.forEach((item, i) => {
    const options = Array.from(new Set(items.map((x) => x[0])));
    if (options.length < 2) return;
    const rotate = (i + id.charCodeAt(id.length - 1)) % options.length;
    const rotated = options.slice(rotate).concat(options.slice(0, rotate));
    add(
      "listening",
      "listen" + i,
      ["Listen and choose what the speaker means.", "Послушай и выбери смысл фразы."],
      { audio: item[1], choices: rotated, correct: rotated.indexOf(item[0]), extra: i === 2 }
    );
  });

  add("practice", "pattern", layer.grammar.task, { model: layer.grammar.model });
  const example =
    phrases.find((p) => p[1].split(/\s+/).length >= 3 && !/[…/]/.test(p[1])) || phrases[0];
  add("practice", "build", ["Build the Russian sentence.", "Собери фразу на русском."], {
    model: [example[1], example[0]],
    // A lone dash stays attached to the word before it so every tile is a word.
    order: example[1].split(/\s+/).reduce<string[]>((out, tk) => {
      if (/^[---]$/.test(tk) && out.length) out[out.length - 1] += " " + tk;
      else out.push(tk);
      return out;
    }, []),
  });
  add(
    "practice",
    "vary",
    [
      "Change a word or detail and say the new sentence aloud. Notice which ending changed.",
      "Измени слово или деталь и произнеси новую фразу. Заметь, какое окончание изменилось.",
    ],
    { model: [example[1], example[0]], extra: true }
  );

  for (const role of [0, 1]) {
    src.dialog.forEach(([en, ru], i) => {
      const speaking = i % 2 === role;
      const line = forLearner(ru);
      add(
        "dialogue",
        "role" + role + "line" + i,
        speaking
          ? [
              "It’s your turn. Say this line in Russian, then check the model.",
              "Твоя очередь. Произнеси реплику по-русски и проверь по образцу.",
            ]
          : [
              "Listen to your partner’s line. Prepare your reply.",
              "Послушай реплику собеседника. Подготовь ответ.",
            ],
        {
          model: [line, en.replace(/^[AB]:\s*/, "")],
          audio: speaking ? undefined : line,
          partner: speaking
            ? ["Listen and give them time to answer.", "Выслушай и дай время на ответ."]
            : [
                "Read this model aloud for the learner.",
                "Прочитай ученику эту реплику вслух.",
              ],
          extra: role === 1,
        }
      );
    });
  }

  const cue = model(src.mission.cue);
  add("conversation", "mission", layer.game ?? retarget(src.game), {
    model: cue,
    audio: cue[0],
    partner: [
      "Take the other role. Ask one follow-up using a word from today.",
      "Возьми вторую роль. Задай уточняющий вопрос со словом из урока.",
    ],
    soloCue: [
      "Alone: answer both sides yourself or use the recorded cue as your partner.",
      "В одиночку: ответь за обе стороны или используй запись как партнёра.",
    ],
  });
  const card = src.cards[0];
  if (card)
    add("conversation", "card", retarget([card[0], card[1]]), {
      model: [forLearner(src.starterRu[card[2]] ?? card[1]), card[2]],
    });
  add("conversation", "variation", layer.scene ?? retarget(src.scene), {
    model: model(phrases[1] ?? phrases[0]),
    extra: true,
  });
  add("reflection", "transfer", retarget(src.mission.exit), { model: model(phrases[phrases.length - 1]) });

  for (const r of rounds)
    if (r.model && !r.translit && r.lang === "ru") r.translit = translit(r.model[0]);
  return rounds;
}
