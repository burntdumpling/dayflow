"""Отправка писем: SMTP, вывод в лог (разработка) или память (тесты)."""

import logging
import smtplib
from dataclasses import dataclass
from email.message import EmailMessage

from app.core.config import settings

logger = logging.getLogger("organizer.mail")


@dataclass
class Mail:
    to: str
    subject: str
    body: str


# Заполняется только при MAIL_BACKEND=memory.
outbox: list[Mail] = []


def send_mail(to: str, subject: str, body: str) -> None:
    """Вызывается из фоновых задач: сбой почты не должен ломать запрос пользователя."""
    mail = Mail(to, subject, body)
    if settings.mail_backend == "memory":
        outbox.append(mail)
        return
    if settings.mail_backend == "console":
        logger.info("Письмо для %s\nТема: %s\n\n%s", to, subject, body)
        return
    message = EmailMessage()
    message["From"] = settings.mail_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            if settings.smtp_tls:
                smtp.starttls()
            if settings.smtp_user:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(message)
    except OSError:
        logger.exception("Не удалось отправить письмо для %s", to)
