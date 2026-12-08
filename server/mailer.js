// Mailer: sends account emails through SMTP when SMTP_HOST is set. Without SMTP (local
// development) the message is printed to the API console instead.
const resetEmailText = {
  kk: {
    subject: 'Teacher Assistant: құпиясөзді қалпына келтіру',
    body: (name, link) => `Сәлеметсіз бе, ${name}!\n\nҚұпиясөзді жаңарту үшін мына сілтемені ашыңыз (30 минут жарамды):\n${link}\n\nЕгер сіз сұрамаған болсаңыз, бұл хатты елемеңіз.`
  },
  ru: {
    subject: 'Teacher Assistant: восстановление пароля',
    body: (name, link) => `Здравствуйте, ${name}!\n\nЧтобы задать новый пароль, откройте ссылку (действует 30 минут):\n${link}\n\nЕсли вы не запрашивали сброс, просто проигнорируйте это письмо.`
  },
  en: {
    subject: 'Teacher Assistant: reset your password',
    body: (name, link) => `Hello ${name},\n\nOpen this link to set a new password (valid for 30 minutes):\n${link}\n\nIf you did not ask for this, you can ignore this email.`
  }
};

let smtpTransport = null;

async function transport() {
  if (!smtpTransport) {
    const { default: nodemailer } = await import('nodemailer');
    smtpTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined
    });
  }
  return smtpTransport;
}

export async function sendPasswordResetEmail({ to, firstName, link, language }) {
  const { subject, body } = resetEmailText[language] ?? resetEmailText.en;
  const text = body(firstName, link);
  if (!process.env.SMTP_HOST) {
    console.log(`[mail] SMTP_HOST is not set, so the email is shown here instead.\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    return;
  }
  await (await transport()).sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text });
}
