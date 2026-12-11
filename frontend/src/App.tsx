import { lazy, Suspense } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { EmptyState } from '@/components/shared/States'
import { Toaster } from '@/components/shared/Toaster'
import { Page } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { CalendarPage } from '@/features/calendar/CalendarPage'
import { ThemeProvider } from '@/hooks/useTheme'
import { ArchivePage } from '@/pages/ArchivePage'
import { ConfirmEmailPage, ResetPasswordPage } from '@/pages/AuthLinkPages'
import { CategoryPage } from '@/pages/CategoryPage'
import { EventPage } from '@/pages/EventPage'
import { InboxPage } from '@/pages/InboxPage'
import { LoginPage } from '@/pages/LoginPage'
import { NotesPage } from '@/pages/NotesPage'
import { RegisterPage } from '@/pages/RegisterPage'
import { SearchPage } from '@/pages/SearchPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { SharedPage } from '@/pages/SharedPage'
import { TasksPage } from '@/pages/TasksPage'
import { TodayPage } from '@/pages/TodayPage'

// Редактор с Tiptap — самый тяжёлый экран, грузим его отдельным чанком.
const NoteEditorPage = lazy(() => import('@/features/editor/NoteEditorPage').then((m) => ({ default: m.NoteEditorPage })))

const PublicPage = lazy(() => import('@/pages/PublicPage').then((m) => ({ default: m.PublicPage })))

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
})

function NotFound() {
  return (
    <Page>
      <EmptyState icon="search" title="Страница не найдена" text="Проверьте адрес или вернитесь на главную">
        <Button asChild className="mt-2"><Link to="/today">На главную</Link></Button>
      </EmptyState>
    </Page>
  )
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/confirm-email" element={<ConfirmEmailPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/p/:id" element={<Suspense fallback={null}><PublicPage /></Suspense>} />
            <Route element={<AppLayout />}>
              <Route index element={<Navigate to="/today" replace />} />
              <Route path="today" element={<TodayPage />} />
              <Route path="calendar" element={<CalendarPage />} />
              <Route path="events/new" element={<EventPage mode="new" />} />
              <Route path="events/:id" element={<EventPage mode="view" />} />
              <Route path="events/:id/edit" element={<EventPage mode="edit" />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="tasks/:id" element={<TasksPage />} />
              <Route path="notes" element={<NotesPage />} />
              <Route path="notes/:id" element={<Suspense fallback={null}><NoteEditorPage /></Suspense>} />
              <Route path="inbox" element={<InboxPage />} />
              <Route path="shared" element={<SharedPage />} />
              <Route path="categories/:id" element={<CategoryPage />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="archive" element={<ArchivePage key="archive" mode="archive" />} />
              <Route path="trash" element={<ArchivePage key="trash" mode="trash" />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
          <Toaster />
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
