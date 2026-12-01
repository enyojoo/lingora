export type Option = readonly [id: string, en: string, ru: string];

/** Stored values are the English labels (the personalised lessons use them in English text). */
export const foods: Option[] = [
  ["soup", "Soup", "Суп"],
  ["salad", "Salad", "Салат"],
  ["pasta", "Pasta", "Паста"],
  ["pizza", "Pizza", "Пицца"],
  ["rice", "Rice", "Рис"],
  ["jollof", "Jollof rice", "Джолоф (рис по-нигерийски)"],
  ["borscht", "Borscht", "Борщ"],
  ["dumplings", "Dumplings", "Пельмени"],
  ["pancakes", "Pancakes", "Блины"],
  ["fish", "Fish", "Рыба"],
  ["chicken", "Chicken", "Курица"],
  ["burger", "Burger", "Бургер"],
  ["sushi", "Sushi", "Суши"],
  ["potatoes", "Potatoes", "Картофель"],
  ["fruit", "Fruit", "Фрукты"],
  ["chocolate", "Chocolate", "Шоколад"],
];

export const goals: Option[] = [
  ["everyday", "Everyday conversation", "Повседневный разговор"],
  ["family", "Talk with my partner’s family", "Говорить с семьёй партнёра"],
  ["travel", "Travel with confidence", "Уверенно путешествовать"],
  ["work", "Work or study", "Работа или учёба"],
  ["culture", "Understand films, music and books", "Понимать фильмы, музыку и книги"],
  ["fun", "Enjoy learning together", "Приятно учиться вместе"],
];

export const schedules: Option[] = [
  ["daily", "Every day", "Каждый день"],
  ["weekdays", "Weekdays", "По будням"],
  ["three", "Three times a week", "Три раза в неделю"],
  ["weekends", "Weekends", "По выходным"],
  ["free", "Whenever we have time", "Когда есть время"],
];

export const interests: Option[] = [
  ["music", "Music", "Музыка"],
  ["movies", "Movies", "Фильмы"],
  ["books", "Books", "Книги"],
  ["cooking", "Cooking", "Готовка"],
  ["travel", "Travel", "Путешествия"],
  ["hiking", "Hiking", "Походы"],
  ["sport", "Sport", "Спорт"],
  ["art", "Art", "Искусство"],
  ["photography", "Photography", "Фотография"],
  ["games", "Games", "Игры"],
  ["dancing", "Dancing", "Танцы"],
  ["nature", "Nature", "Природа"],
  ["animals", "Animals", "Животные"],
  ["technology", "Technology", "Технологии"],
  ["fashion", "Fashion", "Мода"],
  ["languages", "Languages", "Языки"],
];

export const labelFor = (options: Option[], stored: string, ru: boolean) => {
  const hit = options.find((o) => o[1] === stored);
  return hit ? (ru ? hit[2] : hit[1]) : stored;
};
export const OTHER = "__other";
