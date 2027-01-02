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
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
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
  ].join('\n');

  try {
    const response = await fetch('https://api.telegram.org/bot' + botToken + '/sendMessage', {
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

type PaymentAlert = {
  username: string;
  amount: number;
  paymentMethod: string;
  reference?: string | null;
};

const METHOD_LABELS: Record<string, string> = { usdt_bep20: 'USDT (BEP20)', bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket' };

/**
 * Public "payment sent" alert. Only a 2-character username prefix and a shortened
 * BEP20 hash are published; never emails, names, phones or wallet addresses.
 */
export async function sendPaymentSentTelegramAlert(payment: PaymentAlert): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const channelId = process.env.TELEGRAM_CHANNEL_ID?.trim();

  if (!botToken || !channelId) {
    console.warn('[telegram] Missing Telegram server environment variables; skipping payment alert.');
    return;
  }

  const masked = (Array.from(cleanText(payment.username).split('@')[0]).slice(0, 2).join('') || 'us') + '***';
  const amount = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(payment.amount);
  const hash = payment.paymentMethod === 'usdt_bep20' && /^0x[0-9a-f]{64}$/i.test(payment.reference || '')
    ? payment.reference!.slice(0, 10) + '…' + payment.reference!.slice(-6)
    : '';

  const message = [
    '✅ PAYMENT SENT — AL WORKERS',
    '',
    '👤 User: ' + masked,
    '💰 Amount: $' + amount + ' USDT',
    '🌐 Network: ' + (METHOD_LABELS[payment.paymentMethod] || cleanText(payment.paymentMethod)),
    ...(hash ? ['🧾 Tx: ' + hash] : []),
    '',
    '🔗 Earn USDT now: https://al-workers.online'
  ].join('\n');

  try {
    const response = await fetch('https://api.telegram.org/bot' + botToken + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: channelId, text: message, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      cache: 'no-store'
    });
    const result = await response.json().catch(() => null) as { ok?: boolean } | null;
    if (!response.ok || !result?.ok) {
      console.warn('[telegram] Payment alert was not accepted (HTTP ' + response.status + '); the withdrawal was unaffected.');
    }
  } catch {
    console.warn('[telegram] Payment alert failed or timed out; the withdrawal was unaffected.');
  }
}

/** Public "new deposit" alert with the same privacy rules as the payment alert. One attempt, no retry. */
export async function sendNewDepositTelegramAlert(deposit: PaymentAlert): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const channelId = process.env.TELEGRAM_CHANNEL_ID?.trim();

  if (!botToken || !channelId) {
    console.warn('[telegram] Missing Telegram server environment variables; skipping deposit alert.');
    return;
  }

  const masked = (Array.from(cleanText(deposit.username).split('@')[0]).slice(0, 2).join('') || 'us') + '***';
  const amount = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(deposit.amount);
  const hash = deposit.paymentMethod === 'usdt_bep20' && /^0x[0-9a-f]{64}$/i.test(deposit.reference || '')
    ? deposit.reference!.slice(0, 10) + '…' + deposit.reference!.slice(-6)
    : '';

  const message = [
    '💵 NEW DEPOSIT — AL WORKERS',
    '',
    '👤 Advertiser: ' + masked,
    '💰 Amount: $' + amount + ' USDT',
    '🌐 Network: ' + (METHOD_LABELS[deposit.paymentMethod] || cleanText(deposit.paymentMethod)),
    ...(hash ? ['🧾 Tx: ' + hash] : []),
    '',
    '🚀 Launch your campaign: https://al-workers.online'
  ].join('\n');

  try {
    const response = await fetch('https://api.telegram.org/bot' + botToken + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: channelId, text: message, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      cache: 'no-store'
    });
    const result = await response.json().catch(() => null) as { ok?: boolean } | null;
    if (!response.ok || !result?.ok) {
      console.warn('[telegram] Deposit alert was not accepted (HTTP ' + response.status + '); verification was unaffected.');
    }
  } catch {
    console.warn('[telegram] Deposit alert failed or timed out; verification was unaffected.');
  }
}

type ContestWinner = { rank: number; username: string; amount: number; label?: string };

/** Winners post. Usernames are masked to 2 characters. One attempt, never retried. */
export async function sendContestWinnersTelegramAlert(title: string, winners: ContestWinner[]): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const channelId = process.env.TELEGRAM_CHANNEL_ID?.trim();
  if (!botToken || !channelId) {
    console.warn('[telegram] Missing Telegram server environment variables; skipping winners post.');
    return;
  }

  const medals = ['🥇 1st', '🥈 2nd', '🥉 3rd'];
  const message = [
    '🏆 WEEKLY CONTEST WINNERS — AL WORKERS',
    '',
    cleanText(title),
    '',
    ...winners.map((winner) => {
      const prize = [Number(winner.amount) > 0 ? '$' + Number(winner.amount).toFixed(2) + ' USDT' : '', cleanText(winner.label || '')]
        .filter(Boolean).join(' + ');
      return medals[winner.rank - 1] + ': ' + Array.from(winner.username).slice(0, 2).join('') + '***' + (prize ? ' — ' + prize : '');
    }),
    '',
    '🔗 https://al-workers.online'
  ].join('\n');

  try {
    const response = await fetch('https://api.telegram.org/bot' + botToken + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: channelId, text: message, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      cache: 'no-store'
    });
    if (!response.ok) console.warn('[telegram] Winners post was not accepted (HTTP ' + response.status + ').');
  } catch {
    console.warn('[telegram] Winners post failed or timed out; prizes were unaffected.');
  }
}

type ContestStart = {
  title: string; pool_type: string; description: string; starts_at: string; ends_at: string;
  prizes: number[]; labels: string[];
};

/** "New contest" post, sent once per pool. Contains pool settings only, no user data. */
export async function sendContestStartTelegramAlert(pool: ContestStart): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const channelId = process.env.TELEGRAM_CHANNEL_ID?.trim();
  if (!botToken || !channelId) {
    console.warn('[telegram] Missing Telegram server environment variables; skipping contest post.');
    return;
  }

  const types: Record<string, string> = { workers: 'Top Workers', depositors: 'Top Depositors', referrers: 'Top Referrers' };
  const utc = (value: string) => new Date(value).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const description = Array.from(cleanText(pool.description || ''));

  const message = [
    '🏆 NEW CONTEST LIVE — AL WORKERS',
    '',
    '📌 ' + cleanText(pool.title),
    '🎯 Type: ' + (types[pool.pool_type] || pool.pool_type),
    ...(description.length ? ['📝 ' + description.slice(0, 200).join('') + (description.length > 200 ? '…' : '')] : []),
    '',
    ...['🥇 1st', '🥈 2nd', '🥉 3rd'].map((place, i) => {
      const prize = [Number(pool.prizes[i]) > 0 ? '$' + Number(pool.prizes[i]).toFixed(2) + ' USDT' : '', cleanText(pool.labels[i] || '')]
        .filter(Boolean).join(' + ');
      return place + ' Place: ' + (prize || '—');
    }),
    '',
    ...(new Date(pool.starts_at).getTime() > Date.now() ? ['🕒 Starts: ' + utc(pool.starts_at)] : []),
    '⏳ Ends: ' + utc(pool.ends_at),
    '📊 Join now: https://al-workers.online/leaderboard'
  ].join('\n');

  try {
    const response = await fetch('https://api.telegram.org/bot' + botToken + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: channelId, text: message, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      cache: 'no-store'
    });
    if (!response.ok) console.warn('[telegram] Contest post was not accepted (HTTP ' + response.status + ').');
  } catch {
    console.warn('[telegram] Contest post failed or timed out; the pool was saved.');
  }
}
