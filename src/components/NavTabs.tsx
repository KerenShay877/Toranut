export interface NavTab {
  id: string;
  labelHe: string;
  /** Who may open the tab. */
  roles: Array<'admin' | 'soldier' | 'guest'>;
  group: 'main' | 'manage' | 'account';
}

interface Props {
  tabs: NavTab[];
  active: string;
  onSelect: (id: string) => void;
  badgeFor: (id: string) => string | null;
}

/**
 * The navigation bar: one flat row of underlined tabs instead of buttons. The
 * everyday screens come first, then the admin screens, and the account tab is
 * pushed to the far edge. On a phone the row scrolls sideways.
 */
export default function NavTabs({ tabs, active, onSelect, badgeFor }: Props) {
  const renderTab = (item: NavTab) => {
    const isActive = item.id === active;
    const badge = badgeFor(item.id);
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelect(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-sm font-semibold transition sm:px-3.5 ${
          isActive
            ? 'text-indigo-700 dark:text-indigo-200'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
        }`}
      >
        {item.labelHe}
        {badge && (
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-4 ${
              isActive
                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-100'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {badge}
          </span>
        )}
        <span
          aria-hidden="true"
          className={`absolute inset-x-1.5 bottom-0 h-0.5 rounded-full transition ${
            isActive ? 'bg-indigo-600 dark:bg-indigo-400' : 'bg-transparent'
          }`}
        />
      </button>
    );
  };

  const main = tabs.filter((item) => item.group === 'main');
  const manage = tabs.filter((item) => item.group === 'manage');
  const account = tabs.filter((item) => item.group === 'account');

  return (
    <nav className="mx-auto max-w-7xl border-b border-slate-200/80 px-2 dark:border-slate-800 sm:px-4">
      <div className="flex items-stretch gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {main.map(renderTab)}
        {manage.length > 0 && (
          <span
            className="mx-1 my-2 w-px shrink-0 bg-slate-200 dark:bg-slate-700"
            aria-hidden="true"
          />
        )}
        {manage.map(renderTab)}
        <span className="hidden grow sm:block" />
        {account.map(renderTab)}
      </div>
    </nav>
  );
}
