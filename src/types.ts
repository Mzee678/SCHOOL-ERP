export type Role = 'learner' | 'tutor' | 'school' | 'family' | 'admin';

export interface Profile {
  id: string;
  username: string;
  role: Role;
  display_name: string;
  is_active: boolean;
  must_change_password: boolean;
}
