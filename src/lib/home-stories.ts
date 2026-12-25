export const staticStoryDuration = 5000;

export type StoryRoute = {
  originCode: string;
  destinationCode: string;
};

type StoryContent =
  | { kind: 'text' }
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'guide'; visual: 'forecast' | 'fare' | 'scales' | 'purchase' }
  | { kind: 'video'; src: string; poster: string };

export type HomeStory = {
  id: string;
  label: string;
  coverTitle: string;
  theme: 'blue' | 'coast' | 'mint' | 'sky';
  thumbnail: string;
  title: string;
  text: string;
  content: StoryContent;
  action?: { label: string; route: StoryRoute } | { label: string; target: 'next' | 'form' };
  guide?: boolean;
};

export const forecastStories: readonly HomeStory[] = [
  {
    id: 'forecast-guide',
    guide: true,
    theme: 'blue',
    label: 'Как это работает?',
    coverTitle: 'Как это работает?',
    thumbnail: '/stories/guide-covers.jpg',
    title: 'Когда лучше купить билет?',
    text: 'Укажи маршрут, даты, авиакомпанию и цену. Чекбилет подскажет, стоит ли покупать сейчас или подождать.\nПрогноз не гарантирует изменение цены.',
    content: { kind: 'guide', visual: 'forecast' },
    action: { label: 'Как проверить цену', target: 'next' },
  },
  {
    id: 'fare-guide',
    guide: true,
    theme: 'coast',
    label: 'Где взять цену?',
    coverTitle: 'Где взять цену?',
    thumbnail: '/stories/guide-covers.jpg',
    title: 'Где взять цену?',
    text: 'Найди билет на сайте авиакомпании или в сервисе поиска и укажи его цену в Чекбилете.\nДля перелёта туда и обратно укажи общую стоимость.',
    content: { kind: 'guide', visual: 'fare' },
    action: { label: 'Ввести данные билета', target: 'form' },
  },
  {
    id: 'scales-guide',
    guide: true,
    theme: 'mint',
    label: 'Что значит прогноз?',
    coverTitle: 'Что значит прогноз?',
    thumbnail: '/stories/guide-covers.jpg',
    title: 'Как читать прогноз?',
    text: '26% — вероятность снижения цены до вылета, а не размер скидки.\nЦветная шкала сравнивает цену с обычной стоимостью рейса.',
    content: { kind: 'guide', visual: 'scales' },
    action: { label: 'Как купить билет', target: 'next' },
  },
  {
    id: 'purchase-guide',
    guide: true,
    theme: 'sky',
    label: 'Как купить билет?',
    coverTitle: 'Как купить билет?',
    thumbnail: '/stories/guide-covers.jpg',
    title: 'Как купить билет?',
    text: 'На экране прогноза нажми «Купить билет». Откроется поиск на Авиасейлс по твоему маршруту и датам.',
    content: { kind: 'guide', visual: 'purchase' },
    action: { label: 'Проверить билет', target: 'form' },
  },
];

export const homeStories: readonly HomeStory[] = [
  {
    id: 'flexible-dates',
    label: 'Дешевле',
    coverTitle: 'Когда покупать?',
    theme: 'blue',
    thumbnail: '/stories/flexible-dates.webp',
    title: 'Есть гибкость по датам?',
    text: 'Сравни цены на соседние дни. Иногда сдвиг вылета на день меняет стоимость билета.',
    content: {
      kind: 'image',
      src: '/stories/flexible-dates.webp',
      alt: 'Крыло самолёта над облаками на рассвете',
    },
  },
  {
    id: 'sochi-route',
    label: 'В Сочи',
    coverTitle: 'Куда слетать?',
    theme: 'coast',
    thumbnail: '/stories/sochi-coast.webp',
    title: 'Москва → Сочи',
    text: 'Выбери даты и посмотри, сколько стоит слетать к морю.',
    content: {
      kind: 'image',
      src: '/stories/sochi-coast.webp',
      alt: 'Побережье Чёрного моря в Сочи',
    },
    action: { label: 'Посмотреть билеты', route: { originCode: 'MOW', destinationCode: 'AER' } },
  },
  {
    id: 'price-signals',
    label: 'Цены',
    coverTitle: 'Как сэкономить',
    theme: 'mint',
    thumbnail: '/stories/airport-terminal.webp',
    title: 'Купить сейчас или подождать?',
    text: 'Прогноз помогает решить, стоит ли покупать билет сейчас или ещё посмотреть за ценой.',
    content: {
      kind: 'image',
      src: '/stories/airport-terminal.webp',
      alt: 'Пассажир с чемоданом в аэропорту',
    },
  },
  {
    id: 'flight-plans',
    label: 'В полёт',
    coverTitle: 'Как это работает',
    theme: 'sky',
    thumbnail: '/stories/in-flight.webp',
    title: 'Пора выбрать маршрут',
    text: 'Начни с города, в котором давно хочется побывать.',
    content: {
      kind: 'video',
      src: '/stories/flight-preview.mp4',
      poster: '/stories/in-flight.webp',
    },
  },
];
