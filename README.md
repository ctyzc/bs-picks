# Анализатор пиков Brawl Stars

Статичная страница: текущие карты, карты рангового сезона и пики под них.

## Откуда данные

| Что | Откуда |
|---|---|
| Бойцы, пассивки, гаджеты, карты, иконки | [BrawlAPI](https://brawlapi.com/) (`api.brawlapi.com`), без ключа, напрямую со страницы |
| Текущая ротация карт | Официальный API Brawl Stars через прокси RoyaleAPI. Раз в час её скачивает GitHub и кладёт в `data/rotation.json` |
| Пики, ранговые карты | Таблицы `PICKS` и `RANKED_MAPS` в `index.html`, правятся вручную |

## Файлы

- `index.html` — сама страница.
- `scripts/update-rotation.sh` — скачивает ротацию.
- `.github/workflows/update-rotation.yml` — расписание: GitHub запускает скрипт каждый час.

## Разовая настройка (делаете вы)

### 1. Ключ API Brawl Stars
1. Зайти на https://developer.brawlstars.com и зарегистрироваться.
2. My Account → **Create New Key**.
3. Name: `bs-picks`, Description: любое.
4. В поле **Allowed IP Addresses** вписать: `45.79.218.79`
   (это адрес прокси RoyaleAPI; GitHub ходит через него, потому что у самого GitHub IP всё время меняется).
5. Создать и скопировать длинный ключ (токен).

Ключ никому не показывать и в чат не вставлять.

### 2. Секрет в GitHub
В репозитории `bs-picks`: **Settings → Secrets and variables → Actions → New repository secret**.
- Name: `BS_API_KEY`
- Secret: вставить ключ из шага 1.

### 3. Первый запуск
**Actions → «Обновить ротацию карт» → Run workflow**. Через минуту в репозитории появится `data/rotation.json`.
Дальше GitHub обновляет его сам каждый час.

Если запуск красный, откройте его и пришлите Claude текст ошибки (ключ в логах не показывается).
