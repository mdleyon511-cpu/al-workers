type TelegramCommunityProps = {
  variant?: 'full' | 'compact';
};

const COMMUNITY_LINKS = [
  {
    href: 'https://t.me/alworkers_official',
    title: 'Join Official Channel',
    subtitle: 'Daily task alerts & payment proofs'
  },
  {
    href: 'https://t.me/alworkers_support',
    title: 'Join Support & Chat Group',
    subtitle: 'Get help & chat with the community'
  }
] as const;

function TelegramMark() {
  return (
    <span className="al-telegram-community-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path d="M21.4 4.6 18.2 19c-.24 1.02-.86 1.28-1.75.8l-4.85-3.58-2.34 2.25c-.26.26-.48.48-.98.48l.35-4.94 8.98-8.1c.39-.35-.08-.55-.6-.2L5.9 12.7l-4.75-1.48c-1.03-.32-1.05-1.03.22-1.53L20.1 2.48c.85-.31 1.6.2 1.3 2.12Z" fill="currentColor"/>
      </svg>
    </span>
  );
}

export default function TelegramCommunity({ variant = 'compact' }: TelegramCommunityProps) {
  const isFull = variant === 'full';

  return (
    <section
      className={'al-telegram-community ' + (isFull ? 'al-telegram-community-full' : 'al-telegram-community-compact')}
      aria-label="AL Workers Telegram community"
    >
      {isFull ? (
        <div className="al-telegram-community-heading">
          <span className="al-telegram-community-eyebrow">STAY CONNECTED</span>
          <h2>Join the AL Workers Community</h2>
          <p>Get platform updates, discover new opportunities and connect with other members.</p>
        </div>
      ) : (
        <div className="al-telegram-community-compact-heading">
          <span className="al-telegram-community-eyebrow">AL WORKERS ON TELEGRAM</span>
          <strong>Stay connected with our community</strong>
        </div>
      )}

      <div className="al-telegram-community-actions">
        {COMMUNITY_LINKS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="al-telegram-community-link"
          >
            <TelegramMark />
            <span className="al-telegram-community-link-copy">
              <strong>{item.title}</strong>
              <small>{item.subtitle}</small>
            </span>
            <span className="al-telegram-community-arrow" aria-hidden="true">↗</span>
          </a>
        ))}
      </div>
    </section>
  );
}
