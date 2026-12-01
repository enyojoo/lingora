import fs from "node:fs";
import course from "../data/ru-en.v1.json" with { type: "json" };

const solo = [
  "Alone: answer both sides yourself or use the recording as your partner.",
  "В одиночку: ответь за обе стороны или используй запись как партнёра.",
];
const soloListen = [
  "Alone: listen to the recording, then respond in English.",
  "В одиночку: послушай запись и ответь по-английски.",
];
const partner = [
  "Take the other role. React with one short follow-up.",
  "Возьми вторую роль. Ответь одним коротким уточнением.",
];

const monthListen = {
  1: [
    "Listen for a greeting or introduction detail.",
    "Послушай приветствие или деталь при знакомстве.",
  ],
  2: [
    "Listen for when or how often something happens.",
    "Послушай, когда или как часто что-то происходит.",
  ],
  3: [
    "Listen for a feeling, need or polite request.",
    "Послушай чувство, потребность или вежливую просьбу.",
  ],
  4: [
    "Listen for a place, price, time or direction.",
    "Послушай место, цену, время или направление.",
  ],
  5: [
    "Listen for a past time or sequence of events.",
    "Послушай время в прошлом или порядок событий.",
  ],
  6: [
    "Listen for an opinion, comparison or future plan.",
    "Послушай мнение, сравнение или план на будущее.",
  ],
};

const overrides = {
  "ru-en-001": null,
  "ru-en-002": null,
  "ru-en-003": null,
  "ru-en-017": null,
  "ru-en-018": null,
};

function priorPhrase(i) {
  if (i <= 0) return null;
  const p = course.lessons[i - 1].phrases[0];
  return [p[0], p[1]];
}

function weekskill(id, lesson, phrases) {
  const month = lesson.month;
  const title = lesson.title;
  if (id === "ru-en-001")
    return {
      key: "intro",
      task: [
        "Robin introduces himself. Choose what he is doing.",
        "Робин представляется. Выбери, что он делает.",
      ],
      audio: "Good evening! I'm Robin.",
      choices: [
        "Introducing himself",
        "Ordering food",
        "Saying goodbye",
      ],
      correct: 0,
      soloCue: soloListen,
      partner,
    };
  if (id === "ru-en-002")
    return {
      key: "faces",
      task: [
        "Which person looks worried? Describe one clue, then act out another feeling for your partner to guess.",
        "Кто выглядит встревоженным? Опиши подсказку и покажи другое чувство, чтобы партнёр его угадал.",
      ],
      picture: "faces",
      choices: ["Left · Слева", "Middle · В центре", "Right · Справа"],
      correct: 2,
      soloCue: [
        "Alone: point at the worried face, then mime a different feeling.",
        "В одиночку: укажи на встревоженное лицо, затем покажи другое чувство.",
      ],
    };
  if (id === "ru-en-003")
    return {
      key: "cafedate",
      task: [
        "Take Robin’s order at the café. Choose what they asked for.",
        "Прими заказ Робина в кафе. Выбери то, что он попросил.",
      ],
      picture: "menu",
      audio: "Nice to meet you! I'd like some tea, please.",
      choices: ["Tea only", "Coffee and cake", "Tea and soup"],
      correct: 0,
      partner: [
        "You are Robin at the table. Ask for tea and say how you feel.",
        "Ты — Робин за столом. Попроси чай и скажи, как ты себя чувствуешь.",
      ],
      soloCue: soloListen,
    };
  if (id === "ru-en-017")
    return {
      key: "takeorder",
      task: [
        "Take the customer’s order. Choose the dish and drink they asked for.",
        "Прими заказ. Выбери блюдо и напиток, которые попросил посетитель.",
      ],
      picture: "menu",
      audio: "I'd like some soup and a glass of water, please.",
      correct: 0,
      partner: [
        "You are the guest. Order soup and water, then change your mind if the soup is gone.",
        "Ты гость. Закажи суп и воду, затем измени заказ, если супа нет.",
      ],
      soloCue: soloListen,
    };
  if (id === "ru-en-018")
    return {
      key: "recipe",
      task: [
        "Put these instructions in a sensible order. Give them to the cook.",
        "Расставь инструкции по порядку. Объясни повару, что делать.",
      ],
      picture: "menu",
      order: ["Wash the vegetables.", "Cut the carrots.", "Add salt."],
      soloCue: solo,
    };
  if ([25, 26, 29, 46].includes(lesson.legacyIndex + 1))
    return {
      key: "mood",
      task: [
        `Which face matches the speaker’s mood in “${title}”? Then name your own feeling.`,
        `Какое лицо подходит под настроение в уроке «${lesson.ru}»? Назови и своё чувство.`,
      ],
      picture: "faces",
      choices: ["Happy · Радость", "Tired · Усталость", "Worried · Тревога"],
      correct: lesson.legacyIndex % 3,
      soloCue: solo,
      partner,
    };
  if ([16, 17, 18, 56].includes(lesson.legacyIndex + 1))
    return {
      key: "menuplay",
      task: [
        "Use the menu picture. Pick what fits the recorded order.",
        "По меню выбери то, что совпадает с записью заказа.",
      ],
      picture: "menu",
      audio: phrases[0][0],
      choices: [
        "Soup and water",
        "Salad and juice",
        "Soup and juice",
      ],
      correct: 0,
      soloCue: soloListen,
      partner,
    };
  const focus = monthListen[month];
  return {
    key: "weekskill",
    task: [
      `Today’s focus: ${title}. ${focus[0]}`,
      `Сегодня: «${lesson.ru}». ${focus[1]}`,
    ],
    audio: phrases[Math.min(1, phrases.length - 1)][0],
    choices: phrases.slice(0, 3).map((p) => p[1]),
    correct: Math.min(1, phrases.length - 1),
    soloCue: soloListen,
    partner,
  };
}

function extraConversation(id, lesson) {
  if (id === "ru-en-001")
    return {
      key: "swapnames",
      task: [
        "Swap invented names and greet again as different fictional guests.",
        "Поменяйтесь вымышленными именами и снова поприветствуйте друг друга.",
      ],
      extra: true,
      partner,
      soloCue: solo,
    };
  if (id === "ru-en-003")
    return {
      key: "help",
      task: [
        "Something is unclear. Ask your partner to repeat politely.",
        "Что-то непонятно. Вежливо попроси собеседника повторить.",
      ],
      model: [
        "Could you repeat that, please?",
        "Не мог бы ты повторить, пожалуйста?",
      ],
      extra: true,
    };
  if (id === "ru-en-017")
    return {
      key: "soldout",
      task: [
        "The soup is sold out. Order a different dish and keep the same drink.",
        "Суп закончился. Закажи другое блюдо и тот же напиток.",
      ],
      picture: "menu",
      model: ["Could I have the salad instead?", "Можно мне вместо супа салат?"],
      extra: true,
    };
  if (id === "ru-en-018")
    return {
      key: "replace",
      task: [
        "Tomatoes are gone. Suggest another ingredient for the salad.",
        "Помидоры кончились. Предложи другой ингредиент для салата.",
      ],
      picture: "menu",
      model: ["Let's add carrots instead.", "Давай вместо них добавим морковь."],
      extra: true,
    };
  if (id === "ru-en-067" || id === "ru-en-068")
    return {
      key: "clarify",
      task: [
        "You misunderstood. Ask for clarification in one polite sentence.",
        "Ты не понял. Вежливо попроси уточнить одним предложением.",
      ],
      model: ["Sorry, what do you mean?", "Прости, что ты имеешь в виду?"],
      extra: true,
    };
  return {
    key: "replay",
    task: [
      "Swap roles or change one detail, then run the exchange again.",
      "Поменяйтесь ролями или измените деталь и повторите диалог.",
    ],
    extra: true,
    partner,
    soloCue: solo,
  };
}

function buildLesson(lesson, index) {
  const id = lesson.id;
  const prior = priorPhrase(index);
  const phrases = lesson.phrases;
  const month = lesson.month;
  const listen = monthListen[month];

  let recall;
  if (id === "ru-en-001") {
    recall = {
      task: [
        "Meet someone new. Use an invented English name, not your real one.",
        "Познакомься с новым человеком. Используй вымышленное имя по-английски, не настоящее.",
      ],
      model: ["Hello! My name is Robin.", "Привет! Меня зовут Робин."],
    };
  } else if (id === "ru-en-002") {
    recall = {
      task: [
        "Reuse a greeting from lesson 1, then ask how someone feels today.",
        "Повтори приветствие из урока 1 и спроси, как кто-то себя чувствует сегодня.",
      ],
      model: prior ?? ["Hello!", "Привет!"],
    };
  } else if (id === "ru-en-003") {
    recall = {
      task: [
        "Greet Robin again. Ask how they feel before you sit down.",
        "Снова поприветствуй Робина. Спроси, как он себя чувствует, прежде чем сесть.",
      ],
      model: prior ?? phrases[0],
    };
  } else {
    recall = {
      task: [
        `Recall language from the last lesson, then use it in today’s theme: ${lesson.title}.`,
        `Вспомни фразу из прошлого урока и используй её в теме «${lesson.ru}».`,
      ],
      model: prior ?? phrases[0],
    };
  }

  let exchange;
  if (id === "ru-en-001") {
    exchange = {
      task: [
        "Your partner starts. Greet them and ask their invented name.",
        "Пусть собеседник начнёт. Поздоровайся и спроси его вымышленное имя.",
      ],
      model: phrases[2] ? phrases[2] : phrases[0],
    };
  } else if (id === "ru-en-002") {
    exchange = {
      task: [
        "Answer with a feeling word. Change the detail each time.",
        "Ответь словом о чувстве. Меняй деталь каждый раз.",
      ],
      model: phrases[0],
    };
  } else if (id === "ru-en-003") {
    exchange = {
      task: [
        "Invite someone for tea in English. Use a polite question.",
        "Пригласи кого-то на чай по-английски. Задай вежливый вопрос.",
      ],
      model: phrases[0],
    };
  } else {
    exchange = {
      task: [
        `Let your partner start today’s topic: ${lesson.title}. Then respond.`,
        `Пусть партнёр начнёт тему «${lesson.ru}». Затем ответь.`,
      ],
      model: phrases[0],
    };
  }

  const mainConv = weekskill(id, lesson, phrases);
  const conversation = [mainConv, extraConversation(id, lesson)].filter(Boolean);

  const warmupExtras =
    id === "ru-en-001"
      ? [
          {
            key: "alphabet",
            task: [
              "Optional: say the letters in your invented name. Skip if you prefer speaking.",
              "По желанию: произнеси буквы в вымышленном имени. Можно пропустить.",
            ],
            model: ["Robin — R O B I N", "Робин — R O B I N"],
            extra: true,
          },
        ]
      : undefined;

  return {
    warmup: {
      recall,
      exchange,
      ...(warmupExtras ? { extras: warmupExtras } : {}),
    },
    listening: {
      listen0: {
        task: [
          `Listen for the main idea in “${lesson.title}”.`,
          `Послушай основную мысль урока «${lesson.ru}».`,
        ],
      },
      listen1: { task: listen },
      listen2: {
        task: [
          "Listen again for a new detail, time or place in the phrase.",
          "Послушай ещё раз новую деталь, время или место в фразе.",
        ],
      },
    },
    practice: {
      pattern: {
        task: [
          `Use today’s grammar pattern in one sentence about a fictional person in “${lesson.title}”.`,
          `Составь по грамматике урока одно предложение о вымышленном человеке в теме «${lesson.ru}».`,
        ],
      },
      vary: {
        task: [
          "Change the person, time or place so the sentence means something different.",
          "Измени человека, время или место, чтобы фраза означала другое.",
        ],
      },
    },
    conversation,
  };
}

const out = {};
for (let i = 0; i < course.lessons.length; i++) {
  out[course.lessons[i].id] = buildLesson(course.lessons[i], i);
}

fs.writeFileSync(
  new URL("../data/guided-authors.v1.json", import.meta.url),
  JSON.stringify(out, null, 2) + "\n"
);
console.log("Wrote", Object.keys(out).length, "lesson authors");