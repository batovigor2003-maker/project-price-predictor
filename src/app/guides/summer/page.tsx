import { guides } from '../metadata';
import '../guides.css';
export const metadata = guides['summer'];
export default function Guide() {
  return (
    <div className="guide-page">
      <header>
        <nav>
          <a href="/">Чекбилет</a>
          <a href="/guides/when-to-buy">Когда покупать билеты</a>
        </nav>
      </header>
      <main>
        <article>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'Article',
                headline: 'Когда покупать авиабилеты на лето?',
                description: metadata.description,
                mainEntityOfPage: metadata.alternates.canonical,
                inLanguage: 'ru-RU',
                publisher: { '@type': 'Organization', name: 'Чекбилет' },
              }).replaceAll('<', '\\u003c'),
            }}
          />
          <h1>Когда покупать авиабилеты на лето?</h1>
          <p>
            Билеты на летние рейсы по России лучше начать искать зимой. Но если вы уже нашли
            подходящий рейс, как понять, стоит ли покупать билет сразу? Чекбилет поможет оценить
            вероятность снижения цены до вылета.
          </p>
          <p className="cta">
            <a href="/?utm_source=checkbilet&amp;utm_medium=internal&amp;utm_campaign=guides&amp;utm_content=summer-intro">
              Проверить цену авиабилета
            </a>
          </p>
          <p>
            Если даты отпуска уже не изменить, а цена вас устраивает, разумно купить билет сейчас.
            Если же вы можете сдвинуть поездку на неделю, сначала сравните стоимость перелета и
            жилья.
          </p>
          <h2>За сколько месяцев покупать билеты на июнь, июль и август?</h2>
          <p>
            По возможности покупайте билеты за три месяца до вылета или раньше. Такой совет для
            поездок по России Авиасейлс дал в 2026 году. На него можно ориентироваться и при
            планировании отпуска на лето 2027 года. Если собираетесь на юг, Utair советует покупать
            билеты еще зимой.{' '}
            <a href="https://www.aviasales.ru/psgr/article/golden-rules">Авиасейлс</a> ·{' '}
            <a href="https://media.utair.ru/blog/kogda-pokupat-bilet-na-samolet">Utair</a>
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Когда вы летите</th>
                  <th>За три месяца до вылета</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>В июне</td>
                  <td>В марте</td>
                </tr>
                <tr>
                  <td>В июле</td>
                  <td>В апреле</td>
                </tr>
                <tr>
                  <td>В августе</td>
                  <td>В мае</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            В таблице указано, когда до вылета останется три месяца. Заранее узнать, в какой день
            билет будет стоить дешевле всего, нельзя. Если вы нашли подходящий вариант в январе,
            ждать весны не нужно.
          </p>
          <h2>Как выбрать между двумя неделями отпуска?</h2>
          <p>
            Сравните, сколько вы потратите на перелет и жилье за каждую неделю. На одной неделе
            билеты могут стоить дешевле, а жилье дороже.
          </p>
          <p>
            Чтобы сравнение было точным, возьмите поездки на одинаковое число дней. Проверьте,
            входит ли в цену обоих билетов багаж. В гостинице выберите номера одной категории с
            одинаковыми условиями отмены брони.
          </p>

          <p>
            <strong>Условный пример для одного взрослого на семь ночей.</strong>
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Расходы</th>
                  <th>Первая неделя</th>
                  <th>Вторая неделя</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Билеты туда и обратно</td>
                  <td>16&nbsp;000 ₽</td>
                  <td>13 000 ₽</td>
                </tr>
                <tr>
                  <td>Семь ночей в гостинице</td>
                  <td>28 000 ₽</td>
                  <td>32 000 ₽</td>
                </tr>
                <tr>
                  <td>Всего</td>
                  <td>44 000 ₽</td>
                  <td>45 000 ₽</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            На второй неделе вы сэкономите на билетах 3 000 ₽, но за гостиницу заплатите на 4 000 ₽
            больше. Если остальные расходы одинаковы, отпуск на первой неделе обойдется на 1 000 ₽
            дешевле.
          </p>
          <h3>Какую цену проверять в Чекбилете?</h3>
          <p>
            Если вы выбрали первую неделю,{' '}
            <a href="/?utm_source=checkbilet&amp;utm_medium=internal&amp;utm_campaign=guides&amp;utm_content=summer-example">
              проверьте в Чекбилете цену билета туда и обратно
            </a>
            . Введите <strong>16 000 ₽ за оба перелета</strong>. Стоимость гостиницы в эту сумму не
            входит.
          </p>
          <p>
            Чекбилет проверяет цену билета для одного взрослого в экономклассе, где обычно продают
            самые доступные билеты. Оба рейса должны быть прямыми, то есть без пересадок. Для
            поездки туда и обратно выберите рейсы одной авиакомпании между теми же аэропортами.
          </p>
          <p>
            Укажите аэропорты, даты вылета и возвращения, авиакомпанию и общую цену билета в рублях.
          </p>

          <p>
            Если Чекбилет советует подождать, учтите, что билет может так и не подешеветь. На
            некоторых рейсах прогноз недоступен.
          </p>
          <p>
            Если решите подождать, перед покупкой еще раз проверьте стоимость жилья. В нашем
            примере, если номер на первой неделе подорожает на 1 000 ₽, а остальные цены не
            изменятся, обе поездки будут стоить по 45 000 ₽.
          </p>
          <h2>Выгодно ли вернуться на день позже?</h2>
          <p>
            Да, если дополнительная ночь стоит меньше, чем вы сэкономите на билетах. Чтобы это
            проверить, оставьте дату вылета прежней и сравните цены на два дня возвращения.
          </p>
          <p>
            <strong>Условный пример.</strong> Если вернуться в воскресенье, билеты туда и обратно
            обойдутся в 16 000 ₽. С возвращением в понедельник те же перелеты будут стоить на 2 500
            ₽ меньше, то есть 13 500 ₽.
          </p>
          <ul>
            <li>Ночь в гостинице стоит 3 000 ₽. Тогда поездка обойдется на 500 ₽ дороже.</li>
            <li>
              Можно бесплатно переночевать у знакомых. Тогда вы сэкономите 2 500 ₽, если остальные
              расходы не изменятся.
            </li>
          </ul>
          <p>
            В Яндекс Путешествиях откройте раздел «Цены на соседние даты». Для билетов туда и
            обратно там указана общая стоимость обоих перелетов. При смене даты возвращения
            проверьте, не изменились ли условия провоза багажа и число пересадок.{' '}
            <a href="https://yandex.ru/support/travel/ru/avia/price">Справка Яндекс Путешествий</a>
          </p>
          <h2>Стоит ли ждать распродажи, если даты отпуска уже известны?</h2>
          <p>
            Если даты менять нельзя и цена вас устраивает, лучше не ждать распродажи. На нужные дни
            скидки может и не быть.
          </p>
          <p>
            Летом многие едут к морю, поэтому дешевые билеты могут быстро раскупить. Иногда цены
            снижаются, например когда авиакомпания добавляет рейсы на этом направлении.{' '}
            <a href="https://media.utair.ru/blog/kogda-pokupat-bilet-na-samolet">Utair</a> ·{' '}
            <a href="https://www.aviasales.ru/psgr/article/golden-rules">Авиасейлс</a>
          </p>
          <p>
            Перед покупкой посмотрите, сколько стоит перелет в обе стороны. Даже если вы нашли
            дешевый билет на море, обратный рейс может оказаться слишком дорогим.
          </p>
          <h2>Правда ли, что в январе летние билеты дешевле?</h2>
          <p>
            По числу поисковых запросов узнать это нельзя. Вордстат показывает, когда люди искали
            билеты, но ничего не говорит об их цене.
          </p>
          <p>
            За два года наблюдений в России чаще всего искали «авиабилеты на лето» в январе. В
            январе 2025 года Вордстат зафиксировал 1 045 таких запросов, а в январе 2026 года их
            было 1 629.
          </p>
          <figure>
            <figcaption>Количество запросов «авиабилеты на лето» в России</figcaption>
            <div className="key">
              Верхняя полоса — дек 2024 – ноя 2025. Нижняя — дек 2025 – ноя 2026.
            </div>
            <div className="pair">
              <b>Дек</b>
              <div>
                <div className="bar">
                  <span style={{ width: '37.833333333333336%' }}></span>
                  <small>681</small>
                </div>
                <div className="bar">
                  <span style={{ width: '47.333333333333336%' }}></span>
                  <small>852</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Янв</b>
              <div>
                <div className="bar">
                  <span style={{ width: '58.05555555555556%' }}></span>
                  <small>1 045</small>
                </div>
                <div className="bar">
                  <span style={{ width: '90.5%' }}></span>
                  <small>1 629</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Фев</b>
              <div>
                <div className="bar">
                  <span style={{ width: '39.666666666666664%' }}></span>
                  <small>714</small>
                </div>
                <div className="bar">
                  <span style={{ width: '42.44444444444444%' }}></span>
                  <small>764</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Мар</b>
              <div>
                <div className="bar">
                  <span style={{ width: '29.777777777777775%' }}></span>
                  <small>536</small>
                </div>
                <div className="bar">
                  <span style={{ width: '25.11111111111111%' }}></span>
                  <small>452</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Апр</b>
              <div>
                <div className="bar">
                  <span style={{ width: '35.5%' }}></span>
                  <small>639</small>
                </div>
                <div className="bar">
                  <span style={{ width: '19.055555555555557%' }}></span>
                  <small>343</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Май</b>
              <div>
                <div className="bar">
                  <span style={{ width: '24.88888888888889%' }}></span>
                  <small>448</small>
                </div>
                <div className="bar">
                  <span style={{ width: '14.38888888888889%' }}></span>
                  <small>259</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Июн</b>
              <div>
                <div className="bar">
                  <span style={{ width: '16.055555555555557%' }}></span>
                  <small>289</small>
                </div>
                <div className="bar">
                  <span style={{ width: '10.555555555555555%' }}></span>
                  <small>190</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Июл</b>
              <div>
                <div className="bar">
                  <span style={{ width: '11.833333333333334%' }}></span>
                  <small>213</small>
                </div>
                <div className="bar">
                  <span style={{ width: '6.277777777777778%' }}></span>
                  <small>113</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Авг</b>
              <div>
                <div className="bar">
                  <span style={{ width: '6.166666666666667%' }}></span>
                  <small>111</small>
                </div>
                <div className="bar">
                  <span style={{ width: '4.5%' }}></span>
                  <small>81</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Сен</b>
              <div>
                <div className="bar">
                  <span style={{ width: '12.555555555555555%' }}></span>
                  <small>226</small>
                </div>
                <div className="bar">
                  <span style={{ width: '9.055555555555555%' }}></span>
                  <small>163</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Окт</b>
              <div>
                <div className="bar">
                  <span style={{ width: '28.22222222222222%' }}></span>
                  <small>508</small>
                </div>
                <div className="bar">
                  <span style={{ width: '14.499999999999998%' }}></span>
                  <small>261</small>
                </div>
              </div>
            </div>
            <div className="pair">
              <b>Ноя</b>
              <div>
                <div className="bar">
                  <span style={{ width: '35.44444444444444%' }}></span>
                  <small>638</small>
                </div>
                <div className="bar">
                  <span style={{ width: '30.833333333333336%' }}></span>
                  <small>555</small>
                </div>
              </div>
            </div>
          </figure>
          <details>
            <summary>Показать все значения в таблице</summary>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Месяц</th>
                    <th>Дек</th>
                    <th>Янв</th>
                    <th>Фев</th>
                    <th>Мар</th>
                    <th>Апр</th>
                    <th>Май</th>
                    <th>Июн</th>
                    <th>Июл</th>
                    <th>Авг</th>
                    <th>Сен</th>
                    <th>Окт</th>
                    <th>Ноя</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Дек 2024 – ноя 2025</td>
                    <td>681</td>
                    <td>1 045</td>
                    <td>714</td>
                    <td>536</td>
                    <td>639</td>
                    <td>448</td>
                    <td>289</td>
                    <td>213</td>
                    <td>111</td>
                    <td>226</td>
                    <td>508</td>
                    <td>638</td>
                  </tr>
                  <tr>
                    <td>Дек 2025 – ноя 2026</td>
                    <td>852</td>
                    <td>1 629</td>
                    <td>764</td>
                    <td>452</td>
                    <td>343</td>
                    <td>259</td>
                    <td>190</td>
                    <td>113</td>
                    <td>81</td>
                    <td>163</td>
                    <td>261</td>
                    <td>555</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
          <p>
            Яндекс Вордстат, Россия, все устройства. Данные на 29 декабря 2026 года. В подсчет
            входят разные формы слов и более длинные запросы, например «авиабилеты на лето 2027».
            Один человек мог искать билеты несколько раз.{' '}
            <a href="https://wordstat.yandex.ru/?pageType=dynamics&amp;regions=225&amp;query=авиабилеты%20на%20лето">
              Динамика запроса
            </a>
          </p>
          <p className="cta">
            <a href="/?utm_source=checkbilet&amp;utm_medium=internal&amp;utm_campaign=guides&amp;utm_content=summer-footer">
              Проверить цену авиабилета
            </a>
          </p>
          <footer>
            <a href="/guides/when-to-buy">Когда лучше покупать авиабилеты?</a>
          </footer>
        </article>
      </main>
    </div>
  );
}
