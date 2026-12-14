export const DEFAULT_TASK_CATEGORY_IDS = [
  'youtube', 'facebook', 'telegram', 'website_visit',
  'app_install', 'social_media', 'other'
] as const;

export const TASK_CATEGORY_LABEL_KEYS: Record<string, string> = {
  youtube: 'categoryYoutube',
  facebook: 'categoryFacebook',
  telegram: 'categoryTelegram',
  website_visit: 'categoryWebsiteVisit',
  app_install: 'categoryAppInstall',
  social_media: 'categorySocialMedia',
  other: 'categoryOther'
};

/** Read the configured category allow-list, falling back safely before Phase 09 is applied. */
export async function loadTaskCategoryIds(supabase: any): Promise<string[]> {
  try {
    const { data, error } = await supabase.from('settings').select('value')
      .eq('key', 'task_categories').maybeSingle();
    if (error || !data?.value) return [...DEFAULT_TASK_CATEGORY_IDS];
    const parsed: unknown = JSON.parse(data.value);
    if (!Array.isArray(parsed)) return [...DEFAULT_TASK_CATEGORY_IDS];
    const enabled = DEFAULT_TASK_CATEGORY_IDS.filter((id) => parsed.includes(id));
    if (!enabled.includes('other')) enabled.push('other');
    return enabled.length ? enabled : [...DEFAULT_TASK_CATEGORY_IDS];
  } catch {
    return [...DEFAULT_TASK_CATEGORY_IDS];
  }
}
