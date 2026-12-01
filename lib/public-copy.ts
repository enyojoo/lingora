import type { Mode } from "./demo";
import { translator } from "./demo";

export function landingCopy(mode: Mode) {
  const t = translator(mode);
  return {
    titleLine1: t("Speak each other’s language.", "Говорите на языке друг друга."),
    titleLine2: t("Understand each other’s heart.", "Понимайте друг друга по\u2011настоящему."),
    subtitle: t(
      "A private space for couples from different languages and cultures: guided lessons, playful games, and gentle tools to learn how you each give and feel love.",
      "Личное пространство для пар из разных языков и культур: уроки, игры и бережные инструменты, чтобы понять, как каждый из вас проявляет и чувствует любовь."
    ),
    tagline: t("Learn a language. Discover each other.", "Учите язык. Узнавайте друг друга."),
    open: t("Open your workspace", "Открыть пространство"),
    signIn: t("Sign in", "Войти"),
    create: t("Create your space", "Создать пространство"),
    featuresTitle: t("Everything two people need to learn together", "Всё, что нужно двоим, чтобы учиться вместе"),
    features: [
      {
        icon: "book",
        title: t("72 guided lessons each way", "72 урока в каждом направлении"),
        text: t(
          "Teach each other English and Russian with short, warm lessons, flashcards, listening and speaking practice you can do in 30 or 45 minutes.",
          "Учите друг друга английскому и русскому короткими тёплыми уроками, карточками, аудированием и разговорной практикой на 30 или 45 минут."
        ),
      },
      {
        icon: "heart",
        title: t("Discover each other", "Узнавайте друг друга"),
        text: t(
          "120 conversation cards, date missions, this-or-that and shared memories. Skip anything, answer in any language, never a score.",
          "120 карточек для разговора, свидания-задания, «то или это» и общие воспоминания. Можно пропускать всё, отвечать на любом языке, никаких баллов."
        ),
      },
      {
        icon: "play",
        title: t("Games that fit your day", "Игры на каждый день"),
        text: t(
          "Word Dash, Listen and Pick, Sentence Builder and more. Quick rounds on your phone, alone or passing the screen back and forth.",
          "Угадай перевод, Услышь и выбери, Собери фразу и другие. Быстрые раунды на телефоне, в одиночку или по очереди."
        ),
      },
      {
        icon: "together",
        title: t("Swap who teaches", "Меняйтесь ролями"),
        text: t(
          "One teaches, one learns, and you can swap whenever you like. Each direction keeps its own progress, and you see when your partner is online.",
          "Один преподаёт, другой учится, а меняться можно в любой момент. У каждого направления свой прогресс, и вы видите, когда партнёр в сети."
        ),
      },
      {
        icon: "sparkles",
        title: t("Know how you each feel loved", "Узнайте, как каждый чувствует любовь"),
        text: t(
          "Optional love languages and a short personality profile. Share only what you choose, and get small ideas each week for showing care.",
          "Необязательные языки любви и короткий профиль личности. Делитесь только тем, чем хотите, и получайте небольшие идеи на каждую неделю."
        ),
      },
      {
        icon: "mail",
        title: t("Say it in their language", "Скажите это на их языке"),
        text: t(
          "Each idea for showing care comes with a phrase in your partner’s language, with audio, so every gesture also teaches you something.",
          "К каждой идее заботы прилагается фраза на языке партнёра с озвучкой, так что каждый жест ещё и учит вас."
        ),
      },
    ] as const,
    stepsTitle: t("How it works", "Как это работает"),
    steps: [
      t("Create your space and say which language you speak first.", "Создайте пространство и выберите родной язык."),
      t("Invite your partner with a private link that only they can use.", "Пригласите партнёра по личной ссылке, которой сможет воспользоваться только он."),
      t("Choose who teaches first, then learn and play together.", "Выберите, кто преподаёт первым, и учитесь и играйте вместе."),
    ],
    privateTitle: t("Private by default", "Личное по умолчанию"),
    privateText: t(
      "Your notes and recordings stay yours until you share them. Nothing is graded and nobody measures your relationship.",
      "Ваши заметки и записи остаются вашими, пока вы ими не поделитесь. Никаких оценок, и никто не измеряет ваши отношения."
    ),
  };
}

export function accountCopy(mode: Mode) {
  const t = translator(mode);
  return {
    title: t("Sign in", "Войти"),
    email: "Email",
    password: t("Password", "Пароль"),
    submit: t("Sign in", "Войти"),
    forgot: t("Forgot password?", "Забыли пароль?"),
    sendLink: t("Send reset link", "Отправить ссылку"),
    configure: t(
      "Configure Supabase to enable private accounts.",
      "Для входа подключите Supabase."
    ),
    language: t("Interface language", "Язык интерфейса"),
    notices: {
      denied: t("Check your email address and password.", "Проверьте адрес и пароль."),
      sent: t(
        "If your account exists, check your email.",
        "Если аккаунт существует, проверьте почту."
      ),
      invalid: t("This link is invalid or expired.", "Ссылка недействительна или истекла."),
      reset: t(
        "Request a new password recovery link.",
        "Запросите новую ссылку для пароля."
      ),
    } as const,
  };
}

export function confirmCopy(mode: Mode, kind: "invite" | "recovery") {
  const t = translator(mode);
  if (kind === "invite") {
    return {
      title: t("Accept your invitation.", "Примите приглашение."),
      titleEm: t("Private Lingora space.", "Личное пространство Lingora."),
      password: t("New password", "Новый пароль"),
      hint: t("Use at least 10 characters.", "Не менее 10 символов."),
      submit: t("Set password", "Сохранить пароль"),
    };
  }
  return {
    title: t("Reset your password.", "Новый пароль."),
    titleEm: t("Choose a new password.", "Задайте новый пароль."),
    password: t("New password", "Новый пароль"),
    hint: t("Use at least 10 characters.", "Не менее 10 символов."),
    submit: t("Set password", "Сохранить пароль"),
  };
}