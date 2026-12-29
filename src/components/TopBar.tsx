import GlobalSearch from './GlobalSearch';
import ProfileMenu from './ProfileMenu';

/** The header above an administrator's pages: search on the left, the account menu on the right. */
export default function TopBar({ admin }: { admin: boolean }) {
  return (
    <header className="mb-4 flex items-center gap-3">
      <div className="min-w-0 flex-1"><GlobalSearch admin={admin} /></div>
      <ProfileMenu />
    </header>
  );
}
