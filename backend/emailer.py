from __future__ import annotations

import smtplib
from email.message import EmailMessage

from backend.config import Config


def email_is_configured() -> bool:
    return bool(Config.GMAIL_SMTP_USER and Config.GMAIL_SMTP_APP_PASSWORD)


def send_email(to_addresses: list[str], subject: str, body: str) -> None:
    if not email_is_configured() or not to_addresses:
        return

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = f"{Config.EMAIL_FROM_NAME} <{Config.GMAIL_SMTP_USER}>"
    message["To"] = ", ".join(sorted(set(to_addresses)))
    message.set_content(body)

    with smtplib.SMTP(Config.GMAIL_SMTP_HOST, Config.GMAIL_SMTP_PORT) as smtp:
        smtp.starttls()
        smtp.login(Config.GMAIL_SMTP_USER, Config.GMAIL_SMTP_APP_PASSWORD)
        smtp.send_message(message)

