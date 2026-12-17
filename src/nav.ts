import type { IconName } from './components/Icon';
import type { Role } from './types';

export interface NavItem { to: string; label: string; icon: IconName }

export function navFor(role: Role): NavItem[] {
  if (role === 'learner') {
    return [
      { to: '/', label: 'Home', icon: 'home' },
      { to: '/courses', label: 'My courses', icon: 'book' },
      { to: '/work', label: 'Coding space', icon: 'code' },
      { to: '/join', label: 'Join a class', icon: 'join' },
    ];
  }
  if (role === 'tutor') {
    return [
      { to: '/', label: 'My classes', icon: 'home' },
      { to: '/timetable', label: 'Timetable', icon: 'calendar' },
      { to: '/courses', label: 'Courses', icon: 'book' },
    ];
  }
  if (role === 'school' || role === 'admin') {
    return [
      { to: '/', label: 'Overview', icon: 'home' },
      ...(role === 'admin' ? [{ to: '/schools', label: 'Schools', icon: 'home' as const }, { to: '/timetable', label: 'Timetable', icon: 'calendar' as const }] : []),
      { to: '/accounts', label: 'Accounts', icon: 'join' },
      { to: '/classes', label: 'Classes', icon: 'book' },
      { to: '/reports', label: 'Reports', icon: 'code' },
    ];
  }
  return [{ to: '/', label: 'Home', icon: 'home' }];
}
