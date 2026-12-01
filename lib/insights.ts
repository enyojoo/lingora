/**
 * Love languages and a short personality profile.
 *
 * Love language questions are original wording (not the copyrighted official quiz).
 * Personality uses the Mini-IPIP, a 20-item public-domain Big Five measure
 * (Donnellan, Oswald, Baird and Lucas, 2006; items from the International Personality Item Pool).
 * Neither is a clinical or diagnostic tool: both are conversation starters.
 */
export type Pair = readonly [en: string, ru: string];

/* ───────────── love languages ───────────── */
export const loveKeys = ["words", "time", "gifts", "service", "touch"] as const;
export type LoveKey = (typeof loveKeys)[number];

export const loveMeta: Record<LoveKey, { name: Pair; blurb: Pair; icon: "chat" | "clock" | "gift" | "homework" | "heart" }> = {
  words: { name: ["Words of affirmation", "Слова поддержки и признания"], blurb: ["Feeling loved through kind, honest words.", "Чувствовать любовь через добрые и искренние слова."], icon: "chat" },
  time: { name: ["Quality time", "Время вместе"], blurb: ["Undivided attention and shared moments.", "Полное внимание и общие моменты."], icon: "clock" },
  gifts: { name: ["Thoughtful gifts", "Внимательные подарки"], blurb: ["Small symbols that show you were remembered.", "Небольшие знаки того, что о вас помнили."], icon: "gift" },
  service: { name: ["Acts of service", "Помощь и забота делом"], blurb: ["Care shown by doing something helpful.", "Забота, которая проявляется в делах."], icon: "homework" },
  touch: { name: ["Physical closeness", "Близость и прикосновения"], blurb: ["Warmth through hugs, closeness and touch.", "Тепло объятий, близости и прикосновений."], icon: "heart" },
};

/** A little context for each language: what it is, what it can look like, and what can hurt. */
export const loveGuide: Record<LoveKey, { about: Pair; examples: Pair[]; lovedWhen: Pair; hurtWhen: Pair }> = {
  words: {
    about: ["For some people, spoken or written appreciation is what lands most deeply. It is about being told, not only shown.", "Для одних людей важнее всего сказанное или написанное признание. Им нужно, чтобы это произнесли, а не только показали."],
    examples: [
      ["Telling you what they admire about you", "Говорить, что они в вас ценят"],
      ["A short note left where you will find it", "Короткая записка там, где вы её найдёте"],
      ["Saying thank you and naming what you did", "Благодарить и называть, что именно вы сделали"],
    ],
    lovedWhen: ["Kind words are said out loud or written down.", "Добрые слова сказаны вслух или написаны."],
    hurtWhen: ["Praise is rare, or words come out harsh.", "Похвала редка или слова звучат резко."],
  },
  time: {
    about: ["Undivided attention is the gift. It is less about what you do and more about being fully present together.", "Главный подарок: полное внимание. Важно не что вы делаете, а то, что вы по-настоящему рядом."],
    examples: [
      ["Putting phones away and just talking", "Убрать телефоны и просто поговорить"],
      ["A regular evening walk or coffee together", "Регулярная вечерняя прогулка или кофе вместе"],
      ["Doing a small project side by side", "Делать вместе небольшое дело"],
    ],
    lovedWhen: ["They have your full attention, even for a short time.", "Вам уделяют полное внимание, пусть и недолго."],
    hurtWhen: ["Plans are cancelled or screens take over.", "Планы отменяются или всё внимание уходит в экран."],
  },
  gifts: {
    about: ["A thoughtful gift is a visible sign that you were remembered. The thought matters far more than the price.", "Внимательный подарок: видимый знак того, что о вас помнили. Важна мысль, а не цена."],
    examples: [
      ["A small thing picked up because it reminded them of you", "Мелочь, купленная потому, что напомнила о вас"],
      ["A handwritten card or a little drawing", "Открытка или рисунок от руки"],
      ["Remembering a favourite snack or flower", "Помнить любимое лакомство или цветок"],
    ],
    lovedWhen: ["Someone remembers you with a small, personal token.", "О вас вспоминают с маленьким личным знаком внимания."],
    hurtWhen: ["Special days pass unnoticed.", "Особые дни проходят незамеченными."],
  },
  service: {
    about: ["Love shows up as help: easing a load, keeping a promise, doing the thing that makes the day lighter.", "Любовь проявляется как помощь: облегчить ношу, сдержать обещание, сделать то, что облегчает день."],
    examples: [
      ["Cooking dinner after you had a long day", "Приготовить ужин после вашего тяжёлого дня"],
      ["Taking care of a task you have been avoiding", "Взять на себя дело, которое вы откладывали"],
      ["Doing what they promised, without reminders", "Сделать обещанное без напоминаний"],
    ],
    lovedWhen: ["Someone eases their load without being asked.", "Кто-то облегчает их ношу, не дожидаясь просьбы."],
    hurtWhen: ["Promises go unkept or help feels like a burden.", "Обещания не выполняются или помощь воспринимается как бремя."],
  },
  touch: {
    about: ["Warm, welcome closeness says what words cannot. It is about comfort and connection, always with consent.", "Тёплая, желанная близость говорит то, что не выразить словами. Это про утешение и связь, всегда с согласия."],
    examples: [
      ["A long hug when you come home", "Долгие объятия, когда вы приходите домой"],
      ["Holding hands on a walk", "Держаться за руки на прогулке"],
      ["Sitting close on the sofa", "Сидеть рядом на диване"],
    ],
    lovedWhen: ["There is warm, welcome closeness.", "Есть тёплая, желанная близость."],
    hurtWhen: ["Affection fades or is held back.", "Нежности становится меньше или её скрывают."],
  },
};

/** Eight things that could feel like love, per language. The quiz asks which of two would mean more. */
export const loveStatements: Record<LoveKey, Pair[]> = {
  words: [
    ["Hearing “I’m proud of you” said out loud", "Услышать вслух: «Я горжусь тобой»"],
    ["Getting a heartfelt message from them", "Получить от близкого человека тёплое сообщение"],
    ["Being told what they appreciate about me", "Услышать, за что меня ценят"],
    ["Compliments that notice the little things", "Комплименты, которые замечают мелочи"],
    ["A voice message saying they are thinking of me", "Голосовое сообщение: «Я думаю о тебе»"],
    ["Hearing “I love you” often", "Часто слышать «Я люблю тебя»"],
    ["Encouraging words when I doubt myself", "Слова поддержки, когда я сомневаюсь в себе"],
    ["A thank-you that names exactly what was done", "Благодарность, в которой точно названо, что было сделано"],
  ],
  time: [
    ["Their full attention, phone away, just talking", "Полное внимание: телефон убран, просто разговор"],
    ["An evening with nothing planned except us", "Вечер без планов, только мы вдвоём"],
    ["A small daily ritual we share", "Небольшой общий ритуал каждый день"],
    ["A walk where we really talk", "Прогулка, на которой мы по-настоящему разговариваем"],
    ["Trying something new side by side", "Пробовать что-то новое вместе"],
    ["Cooking or tidying up together", "Готовить или убираться вместе"],
    ["Being listened to without interruption", "Чтобы меня слушали, не перебивая"],
    ["A weekend set aside just for the two of us", "Выходные, посвящённые только нам двоим"],
  ],
  gifts: [
    ["A small surprise that shows they thought of me", "Небольшой сюрприз, который показывает, что обо мне думали"],
    ["Something picked up because it reminded them of me", "Вещь, купленная потому, что она напомнила обо мне"],
    ["A carefully chosen present for a special day", "Тщательно выбранный подарок к особенному дню"],
    ["A handwritten keepsake I can keep", "Памятная вещь, написанная от руки, которую можно хранить"],
    ["My favourite snack or flowers waiting for me", "Мои любимые сладости или цветы, которые меня ждут"],
    ["A little souvenir from their trip", "Маленький сувенир из их поездки"],
    ["A gift that shows they remember what I like", "Подарок, по которому видно, что помнят мои вкусы"],
    ["Something made by hand just for me", "Что-то сделанное своими руками для меня"],
  ],
  service: [
    ["Taking a chore off my plate without being asked", "Взять на себя одно из моих дел, не дожидаясь просьбы"],
    ["Helping me when I am overwhelmed", "Помочь мне, когда у меня слишком много дел"],
    ["Making me a meal", "Приготовить для меня еду"],
    ["Fixing something that has been bothering me", "Починить то, что меня давно беспокоит"],
    ["Running errands so there is time to rest", "Сделать дела за меня, чтобы появилось время отдохнуть"],
    ["Handling a task I have been dreading", "Взять на себя задачу, которой я боюсь"],
    ["Doing exactly what they said they would", "Делать именно то, что обещали"],
    ["Looking after me when I am unwell", "Позаботиться обо мне, когда мне нездоровится"],
  ],
  touch: [
    ["A long hug when I come home", "Долгие объятия, когда я прихожу домой"],
    ["Holding hands while we walk", "Держаться за руки на прогулке"],
    ["A shoulder or back rub after a hard day", "Массаж плеч или спины после тяжёлого дня"],
    ["Sitting close together on the sofa", "Сидеть рядом на диване"],
    ["A kiss hello and goodbye", "Поцелуй при встрече и прощании"],
    ["Being held when I am upset", "Чтобы меня обняли, когда мне грустно"],
    ["A hand on my back as they walk past", "Рука на спине, когда проходят мимо"],
    ["Falling asleep close together", "Засыпать рядом, прижавшись друг к другу"],
  ],
};

export type LoveQuestion = { a: { key: LoveKey; text: Pair }; b: { key: LoveKey; text: Pair } };

/** Twenty forced-choice questions: every pair of languages meets twice, every statement is used once. */
export function loveQuiz(): LoveQuestion[] {
  const used: Record<LoveKey, number> = { words: 0, time: 0, gifts: 0, service: 0, touch: 0 };
  const questions: LoveQuestion[] = [];
  for (let round = 0; round < 2; round++)
    for (let i = 0; i < loveKeys.length; i++)
      for (let j = i + 1; j < loveKeys.length; j++) {
        const first = loveKeys[i], second = loveKeys[j];
        const left = { key: first, text: loveStatements[first][used[first]++] };
        const right = { key: second, text: loveStatements[second][used[second]++] };
        // Alternate sides so no language always sits on the left.
        questions.push((i + j + round) % 2 ? { a: left, b: right } : { a: right, b: left });
      }
  // A fixed interleave keeps similar pairs apart without randomness (same quiz for everyone).
  return questions.map((_, k) => questions[(k * 7) % questions.length]);
}

/** answers[i] is 0 when side a was chosen and 1 for side b. Returns languages from most to least important. */
export function scoreLove(answers: number[], questions = loveQuiz()): LoveKey[] {
  const wins: Record<LoveKey, number> = { words: 0, time: 0, gifts: 0, service: 0, touch: 0 };
  const head: Record<string, number> = {};
  answers.forEach((choice, i) => {
    const q = questions[i];
    if (!q) return;
    const won = choice === 0 ? q.a.key : q.b.key;
    const lost = choice === 0 ? q.b.key : q.a.key;
    wins[won] += 1;
    head[won + ">" + lost] = (head[won + ">" + lost] ?? 0) + 1;
  });
  return [...loveKeys].sort(
    (x, y) => wins[y] - wins[x] || (head[y + ">" + x] ?? 0) - (head[x + ">" + y] ?? 0) || loveKeys.indexOf(x) - loveKeys.indexOf(y)
  );
}

/* ───────────── personality (Mini-IPIP) ───────────── */
export const traitKeys = ["e", "a", "c", "s", "o"] as const;
export type TraitKey = (typeof traitKeys)[number];

export const traitMeta: Record<TraitKey, { name: Pair; levels: [Pair, Pair, Pair]; helps: [Pair, Pair, Pair] }> = {
  e: {
    name: ["Social energy", "Социальная энергия"],
    levels: [
      ["Recharges in quiet and enjoys calm one-to-one time.", "Набирается сил в тишине, любит спокойное общение один на один."],
      ["Comfortable both with company and on their own.", "Одинаково комфортно и в компании, и в одиночестве."],
      ["Recharges with people and enjoys activity and company.", "Набирается сил среди людей, любит активность и компанию."],
    ],
    helps: [
      ["Offer calm time together and leave space afterwards.", "Предложите спокойное время вдвоём и оставьте пространство после."],
      ["Mix quiet evenings with the occasional outing.", "Чередуйте тихие вечера и редкие выходы."],
      ["Plan something social or active together.", "Запланируйте что-то весёлое или активное вместе."],
    ],
  },
  a: {
    name: ["Warmth and empathy", "Теплота и сочувствие"],
    levels: [
      ["Direct and independent, says things plainly.", "Прямой и независимый, говорит всё как есть."],
      ["Balances kindness with honesty.", "Сочетает доброту и честность."],
      ["Warm, caring and tuned in to others’ feelings.", "Тёплый, заботливый, чутко чувствует других."],
    ],
    helps: [
      ["Be straightforward: honesty matters more than softening.", "Говорите прямо: честность важнее смягчения."],
      ["Be honest and kind in the same sentence.", "Будьте честны и добры одновременно."],
      ["Notice and name small kindnesses.", "Замечайте и называйте маленькие добрые поступки."],
    ],
  },
  c: {
    name: ["Order and follow-through", "Организованность и надёжность"],
    levels: [
      ["Flexible and spontaneous, goes with the flow.", "Гибкий и спонтанный, плывёт по течению."],
      ["Balances plans with flexibility.", "Сочетает планы и гибкость."],
      ["Organised and reliable, likes a plan.", "Организованный и надёжный, любит план."],
    ],
    helps: [
      ["Keep it light and leave room for surprises.", "Не усложняйте и оставьте место для сюрпризов."],
      ["Agree the big things, stay loose on the small ones.", "Договаривайтесь о важном, в мелочах будьте гибкими."],
      ["Be on time and do what you said you would.", "Приходите вовремя и делайте то, что обещали."],
    ],
  },
  s: {
    name: ["Emotional sensitivity", "Эмоциональная чувствительность"],
    levels: [
      ["Steady and calm under stress.", "Устойчивый и спокойный в стрессе."],
      ["Feelings rise and settle in a typical way.", "Чувства приходят и уходят обычным образом."],
      ["Feels things deeply and can worry.", "Глубоко переживает и может тревожиться."],
    ],
    helps: [
      ["Give room to stay calm and practical.", "Дайте возможность оставаться спокойным и практичным."],
      ["A kind check-in now and then goes a long way.", "Тёплый вопрос «как ты?» время от времени очень помогает."],
      ["Offer reassurance and predictable check-ins.", "Поддерживайте и договаривайтесь о понятных регулярных созвонах."],
    ],
  },
  o: {
    name: ["Curiosity", "Любознательность"],
    levels: [
      ["Prefers the familiar and the practical.", "Любит привычное и практичное."],
      ["Enjoys a mix of familiar and new.", "Любит сочетание привычного и нового."],
      ["Loves new ideas, places and experiences.", "Любит новые идеи, места и впечатления."],
    ],
    helps: [
      ["Keep plans clear and add new things gradually.", "Держите планы понятными и добавляйте новое постепенно."],
      ["Routine plus the odd small surprise works well.", "Подойдёт привычное с редкими небольшими сюрпризами."],
      ["Invite them to try something new together.", "Приглашайте попробовать что-то новое вместе."],
    ],
  },
};

export type Level = 0 | 1 | 2;
export const levelOf = (score: number): Level => (score < 40 ? 0 : score > 60 ? 2 : 1);

export type Item = { trait: TraitKey; reverse: boolean; text: Pair };
/** The 20 Mini-IPIP items (public domain), with natural Russian wording. Answered 1 (disagree) to 5 (agree). */
export const personalityItems: Item[] = [
  { trait: "e", reverse: false, text: ["I am the life of the party.", "Я душа компании."] },
  { trait: "a", reverse: false, text: ["I sympathise with others’ feelings.", "Я сочувствую чувствам других."] },
  { trait: "c", reverse: false, text: ["I get chores done right away.", "Я берусь за домашние дела сразу."] },
  { trait: "s", reverse: false, text: ["I have frequent mood swings.", "У меня часто меняется настроение."] },
  { trait: "o", reverse: false, text: ["I have a vivid imagination.", "У меня яркое воображение."] },
  { trait: "e", reverse: true, text: ["I don’t talk a lot.", "Я мало разговариваю."] },
  { trait: "a", reverse: true, text: ["I am not interested in other people’s problems.", "Чужие проблемы мне не интересны."] },
  { trait: "c", reverse: true, text: ["I often forget to put things back in their place.", "Я часто забываю класть вещи на место."] },
  { trait: "s", reverse: true, text: ["I am relaxed most of the time.", "Большую часть времени я спокоен."] },
  { trait: "o", reverse: true, text: ["I am not interested in abstract ideas.", "Абстрактные идеи мне неинтересны."] },
  { trait: "e", reverse: false, text: ["I talk to a lot of different people at parties.", "На вечеринках я разговариваю со многими разными людьми."] },
  { trait: "a", reverse: false, text: ["I feel others’ emotions.", "Я чувствую эмоции других людей."] },
  { trait: "c", reverse: false, text: ["I like order.", "Я люблю порядок."] },
  { trait: "s", reverse: false, text: ["I get upset easily.", "Я легко расстраиваюсь."] },
  { trait: "o", reverse: true, text: ["I have difficulty understanding abstract ideas.", "Мне трудно понимать абстрактные идеи."] },
  { trait: "e", reverse: true, text: ["I keep in the background.", "Я предпочитаю держаться в тени."] },
  { trait: "a", reverse: true, text: ["I am not really interested in others.", "Другие люди мне на самом деле не очень интересны."] },
  { trait: "c", reverse: true, text: ["I make a mess of things.", "Я часто устраиваю беспорядок в делах."] },
  { trait: "s", reverse: true, text: ["I seldom feel blue.", "Мне редко бывает грустно."] },
  { trait: "o", reverse: true, text: ["I do not have a good imagination.", "У меня не очень богатое воображение."] },
];

/** answers are 1..5 in item order. Each trait becomes 0..100. */
export function scorePersonality(answers: number[]): Record<TraitKey, number> {
  const sums: Record<TraitKey, number> = { e: 0, a: 0, c: 0, s: 0, o: 0 };
  personalityItems.forEach((item, i) => {
    const raw = Math.min(5, Math.max(1, Math.round(answers[i] || 3)));
    sums[item.trait] += item.reverse ? 6 - raw : raw;
  });
  const out = {} as Record<TraitKey, number>;
  for (const k of traitKeys) out[k] = Math.round(((sums[k] - 4) / 16) * 100);
  return out;
}

/** Tags that suggestions are matched against. */
export type Tag = "quiet" | "social" | "reliable" | "spontaneous" | "reassure" | "novel" | "gentle";
export function tagsFor(scores: Record<TraitKey, number> | null | undefined): Tag[] {
  if (!scores) return [];
  const tags: Tag[] = [];
  if (scores.e < 40) tags.push("quiet");
  if (scores.e > 60) tags.push("social");
  if (scores.c > 60) tags.push("reliable");
  if (scores.c < 40) tags.push("spontaneous");
  if (scores.s > 60) tags.push("reassure");
  if (scores.o > 60) tags.push("novel");
  if (scores.a > 60) tags.push("gentle");
  return tags;
}
