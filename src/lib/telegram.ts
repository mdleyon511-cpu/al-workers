import 'server-only';

const TELEGRAM_TIMEOUT_MS = 4_500;

type NewTaskAlert = {
  title: string;
  category?: string | null;
  rewardPerTask: number;
  workerSlots: number;
};

const CATEGORY_LABELS: Record<string, string> = {
  youtube: 'YouTube',
  facebook: 'Facebook',
  telegram: 'Telegram',
  website_visit: 'Website Visit',
  app_install: 'App Install',
  social_media: 'Social Media',
  other: 'Other'
};

function cleanText(value: string): string {
  return value.replace(/[\\u0000-\\u001F\\u007F]/g, ' ').replace(/\\s+/g, ' ').trim();
}

/**
 * Posts a newly-created task alert to the configured Telegram channel.
 * Intentionally swallows failures so notification delivery never affects task creation.
 */
export async function sendNewTaskTelegramAlert(task: NewTaskAlert): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const channelId = process.env.TELEGRAM_CHANNEL_ID?.trim();

  if (!botToken || !channelId) {
    console.warn('[telegram] Missing Telegram server environment variables; skipping task alert.');
    return;
  }

  const title = cleanText(task.title) || 'Untitled task';
  const categoryKey = cleanText(task.category || '').toLowerCase();
  const categoryLabel = categoryKey ? (CATEGORY_LABELS[categoryKey] || categoryKey.replace(/_/g, ' ')) : '';
  const reward = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8
  }).format(task.rewardPerTask);

  const message = [
    '🚀 NEW TASK ON AL WORKERS',
    '',
    '📌 ' + title,
    ...(categoryLabel ? ['🏷 Category: ' + categoryLabel] : []),
    '💰 Reward per task: $' + reward + ' USDT',
    '👥 Worker slots: ' + task.workerSlots.toLocaleString('en-US'),
    '',
    '🔗 Start earning: https://al-workers.online'
  ].join('\\n');

  try {
    const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: channelId,
        text: message,
        disable_web_page_preview: true
      }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      cache: 'no-store'
    });

    if (!response.ok) {
      console.warn('[telegram] Telegram sendMessage returned HTTP ' + response.status + '; task creation was unaffected.');
      return;
    }

    const result = await response.json().catch(() => null) as { ok?: boolean } | null;
    if (!result?.ok) {
      console.warn('[telegram] Telegram did not accept the task alert; task creation was unaffected.');
    }
  } catch {
    console.warn('[telegram] Task alert failed or timed out; task creation was unaffected.');
  }
}
