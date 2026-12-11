# Frontend «Онлайн-блокнот»

React 19 · TypeScript · Vite · Tailwind CSS 4 · shadcn/ui (Radix) · TanStack Query · React Router · Tiptap.

```bash
npm install
npm run dev      # http://localhost:5173, запросы /api проксируются на http://localhost:8000
npm run build    # проверка типов + сборка в dist/
```

Адрес backend для dev-прокси задаётся в `.env` (`VITE_PROXY_TARGET`), см. `.env.example`.

```
src/
  api/          типы и типизированные функции запросов к REST API
  hooks/        queries.ts — хуки TanStack Query; useTheme.tsx — тема
  components/   ui/ (кнопки, поля, меню), shared/ (иконки, состояния, панель доступа), layout/
  features/     calendar/ (день · неделя · месяц), editor/ (Tiptap, экспорт)
  pages/        остальные экраны
```

Компоненты не обращаются к сети напрямую: страница → хук из `hooks/queries.ts` → функция из `api/` → HTTP.
Типы в `src/api/types.ts` соответствуют схемам Pydantic в `backend/app/schemas`.
