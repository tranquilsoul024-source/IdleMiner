# Idle Miner — Telegram Mini App

Полноценная Idle Miner игра для Telegram Mini Apps на **TypeScript**, **Phaser 3**, **Node.js (Fastify)** и **PostgreSQL** с оплатой через **Telegram Stars**.

## Возможности

- **Добыча и руды**: 11 видов руд (от угля до звёздного камня) с разной ценой, вероятностями и редкими находками.
- **7 подземных шахт**: Медная Жила, Железные Пещеры, Золотые Глубины, Кристальный Грот, Ледяной Разлом, Магматическое Ядро, Звёздная Бездна — у каждой своя палитра, атмосфера, частицы и состав руд.
- **5 видов оборудования**: Кирка, Бур, Автоматические шахтёры, Конвейер (пропускная способность) и Переработка (автопродажа с бонусом к цене), тиры и массовая покупка (`×1 / ×10 / MAX`).
- **Автоматизация и offline-прогресс**: аналитический серверный расчёт по сегментам времени с учётом окончания бустов, лимита offline-времени (4 ч базово, до 16 ч с Премиум/Ночной сменой) и отчётом при возвращении.
- **События и коллекции**: редкие жилы с таймером, ежедневные задания + бонус дня, календарные сезонные события, коллекция из 14+ редких минералов (сеты дают постоянный бонус к доходу), 23 достижения, скины оборудования и украшения шахты.
- **Рейтинги**: глобальный по добыче, глобальный по богатству и ежедневное соревнование с автоматической выдачей жетонов призёрам.
- **Telegram Stars**: подписка Premium (30 дней), временные ускорители, улучшения автоматизации, косметические скины и украшения. Весь основной контент доступен бесплатно.

## Архитектура

```
shared/   — конфиги руд, шахт, оборудования, минералов, предметов, достижений, товаров и чистые формулы экономики
server/   — Fastify API, PostgreSQL / PGlite, проверка Telegram initData, транзакции FOR UPDATE, Stars webhook, рейтинги
client/   — Vite + TypeScript + Phaser 3 (анимированная 2D-сцена шахты) + мобильный UI с векторными SVG-иконками
```

Добавление новой шахты, руды, минерала или скина не требует изменения кода сервера или миграций БД — достаточно добавить запись в `shared/src/config/`.

## Безопасность

- Все расчёты добычи, продаж, улучшений, наград и offline-прогресса выполняются **только на сервере**.
- Проверка подписи Telegram `initData` (HMAC-SHA256 с ключом `WebAppData` + контроль `auth_date`).
- Каждое изменение состояния идёт в SQL-транзакции с блокировкой строки (`SELECT ... FOR UPDATE`).
- Token-bucket и replay-защита (`batchId`) на тапы + глобальный rate-limit Fastify.
- Идемпотентная обработка платежей Telegram Stars (`UNIQUE telegram_charge_id`), проверка заказа в `pre_checkout_query`, поддержка возвратов (`refunded_payment` и `/api/admin/refund`).

## Локальный запуск (без Docker и внешнего PostgreSQL)

Для локальной разработки используется встроенный PostgreSQL (PGlite / WASM) с тем же SQL и транзакциями.

```bash
npm install
cp .env.example .env
```

Запустите сервер и клиент в двух терминалах:

```bash
npm run dev:server
npm run dev:client
```

Откройте `http://localhost:5173`. В режиме `DEV_AUTH=true` игра работает в обычном браузере, а покупки Stars эмулируются через `/api/payments/dev-pay`.

## Тестирование и сборка

```bash
npm run typecheck
npm test
npm run build
```

## Развёртывание в продакшене (Docker + PostgreSQL + Telegram)

1. Создайте бота в `@BotFather`, получите `BOT_TOKEN` и настройте Mini App URL.
2. Подготовьте `.env` на сервере:

```env
POSTGRES_PASSWORD=сильный_пароль
BOT_TOKEN=123456:ABC-...
PUBLIC_URL=https://miner.example.com
WEBHOOK_SECRET=случайная_длинная_строка
ADMIN_TOKEN=другая_случайная_строка
```

3. Соберите и запустите контейнеры (HTTPS-терминацию настройте через Nginx / Caddy / Cloudflare перед портом `8080`):

```bash
docker compose up -d --build
```

4. Зарегистрируйте webhook Telegram для обработки платежей Stars и `/start`:

```bash
curl -X POST "https://api.telegram.org/bot${BOT_TOKEN}/setWebhook" \
  -H "Content-Type: application/json" \
  -d "{\"url\":\"${PUBLIC_URL}/api/telegram/webhook\",\"secret_token\":\"${WEBHOOK_SECRET}\"}"
```

5. Для ручного возврата платежа Stars (если потребуется):

```bash
curl -X POST "${PUBLIC_URL}/api/admin/refund" \
  -H "Content-Type: application/json" \
  -H "X-Admin-Token: ${ADMIN_TOKEN}" \
  -d "{\"chargeId\":\"<telegram_payment_charge_id>\"}"
```
