export const staticStoryDuration = 5000;

export type StoryRoute = {
  originCode: string;
  destinationCode: string;
};

type StoryContent =
  | { kind: 'text' }
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'video'; src: string; poster: string };

export type HomeStory = {
  id: string;
  label: string;
  theme: 'blue' | 'coast' | 'mint' | 'sky';
  thumbnail: string;
  title: string;
  text: string;
  content: StoryContent;
  action?: { label: string; route: StoryRoute };
};

export const homeStories: readonly HomeStory[] = [
  {
    id: 'flexible-dates',
    label: 'Дешевле',
    theme: 'blue',
    thumbnail: '/stories/flexible-dates.webp',
    title: 'Есть гибкость по датам?',
    text: 'Сравни цены на соседние дни. Иногда сдвиг вылета на день меняет стоимость билета.',
    content: { kind: 'image', src: '/stories/flexible-dates.webp', alt: 'Крыло самолёта над облаками на рассвете' },
  },
  {
    id: 'sochi-route',
    label: 'В Сочи',
    theme: 'coast',
    thumbnail: '/stories/sochi-coast.webp',
    title: 'Москва → Сочи',
    text: 'Выбери даты и посмотри, сколько стоит слетать к морю.',
    content: { kind: 'image', src: '/stories/sochi-coast.webp', alt: 'Побережье Чёрного моря в Сочи' },
    action: { label: 'Посмотреть билеты', route: { originCode: 'MOW', destinationCode: 'AER' } },
  },
  {
    id: 'price-signals',
    label: 'Цены',
    theme: 'mint',
    thumbnail: '/stories/airport-terminal.webp',
    title: 'Купить сейчас или подождать?',
    text: 'Прогноз помогает решить, стоит ли покупать билет сейчас или ещё посмотреть за ценой.',
    content: { kind: 'image', src: '/stories/airport-terminal.webp', alt: 'Пассажир с чемоданом в аэропорту' },
  },
  {
    id: 'flight-plans',
    label: 'В полёт',
    theme: 'sky',
    thumbnail: '/stories/in-flight.webp',
    title: 'Пора выбрать маршрут',
    text: 'Начни с города, в котором давно хочется побывать.',
    content: { kind: 'video', src: '/stories/flight-preview.mp4', poster: '/stories/in-flight.webp' },
  },
];
