import { after, NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendNewTaskTelegramAlert } from '@/lib/telegram';

export const runtime = 'nodejs';
export const maxDuration = 10;

type JsonRecord = Record<string, unknown>;
type CampaignLink = { instruction: string; url: string };

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Authentication required. Please sign in again.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (!isRecord(body)) {
    return NextResponse.json({ error: 'Invalid campaign details.' }, { status: 400 });
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const details = typeof body.details === 'string' ? body.details.trim() : '';
  const price = Number(body.price);
  const workers = Number(body.workers);
  const proofScreenshot = body.proofScreenshot === true;
  const proofText = body.proofText === true;
  const proofScreenshotInstruction = typeof body.proofScreenshotInstruction === 'string'
    ? body.proofScreenshotInstruction.trim()
    : '';
  const proofTextInstruction = typeof body.proofTextInstruction === 'string'
    ? body.proofTextInstruction.trim()
    : '';

  if (title.length < 3 || title.length > 120 || details.length < 10 || details.length > 5000) {
    return NextResponse.json({ error: 'Please enter a valid task title and description.' }, { status: 400 });
  }

  if (!Number.isFinite(price) || price < 0.02 || !Number.isInteger(workers) || workers < 1 || workers > 2_147_483_647) {
    return NextResponse.json({ error: 'Enter a valid reward and worker count.' }, { status: 400 });
  }

  if (!proofScreenshot && !proofText) {
    return NextResponse.json({ error: 'Select at least one proof type.' }, { status: 400 });
  }

  if ((proofScreenshot && !proofScreenshotInstruction) || (proofText && !proofTextInstruction)) {
    return NextResponse.json({ error: 'Please complete the selected proof instructions.' }, { status: 400 });
  }

  if (!Array.isArray(body.links) || body.links.length === 0) {
    return NextResponse.json({ error: 'Add at least one valid campaign link.' }, { status: 400 });
  }

  const links: CampaignLink[] = [];
  for (const item of body.links) {
    if (!isRecord(item) || typeof item.url !== 'string') {
      return NextResponse.json({ error: 'One of the campaign links is invalid.' }, { status: 400 });
    }

    const url = item.url.trim();
    try {
      const parsedUrl = new URL(url);
      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') throw new Error('Invalid protocol');
    } catch {
      return NextResponse.json({ error: 'One of the campaign links is invalid.' }, { status: 400 });
    }

    links.push({
      instruction: typeof item.instruction === 'string' ? item.instruction.trim() : '',
      url
    });
  }

  const allowedCategories = ['youtube', 'facebook', 'telegram', 'website_visit', 'app_install', 'social_media', 'other'];
  const requestedCategory = typeof body.category === 'string' ? body.category : 'other';
  const category = allowedCategories.includes(requestedCategory) ? requestedCategory : 'other';

  const { data: campaignId, error: createError } = await supabase.rpc('post_task', {
    p_title: title,
    p_details: details,
    p_links: links,
    p_price: price,
    p_workers: workers,
    p_proof_screenshot: proofScreenshot,
    p_proof_text: proofText,
    p_proof_screenshot_instruction: proofScreenshot ? proofScreenshotInstruction : '',
    p_proof_text_instruction: proofText ? proofTextInstruction : '',
    p_category: category
  });

  if (createError) {
    return NextResponse.json({ error: createError.message }, { status: 400 });
  }

  const taskId = typeof campaignId === 'string' ? campaignId : '';

  // Run the external notification after the successful response. Telegram errors/timeouts
  // are swallowed by the helper and cannot roll back or delay the Supabase campaign save.
  after(async () => {
    try {
      await sendNewTaskTelegramAlert({
        title,
        category,
        rewardPerTask: price,
        workerSlots: workers
      });
    } catch {
      console.warn('[campaigns] Telegram notification could not be completed.');
    }
  });

  return NextResponse.json({ campaignId: taskId });
}
