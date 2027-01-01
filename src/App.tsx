import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import Shell from './components/Shell';
import ComingSoon from './pages/ComingSoon';
import ForcePassword from './pages/ForcePassword';
import Landing from './pages/Landing';
import Login from './pages/Login';
import JoinClass from './pages/learner/JoinClass';
import AssignmentPage from './pages/learner/AssignmentPage';
import ClassPage from './pages/learner/ClassPage';
import CoursesPage from './pages/learner/CoursesPage';
import LearnerHome from './pages/learner/Home';
import QuizPage from './pages/learner/QuizPage';
import ToolPage from './pages/learner/ToolPage';
import Workspace from './pages/learner/Workspace';
import FamilyHome from './pages/family/Home';
import Learners from './pages/staff/Learners';
import LearnerProfile from './pages/staff/LearnerProfile';
import Register from './pages/staff/Register';
import Accounts from './pages/staff/Accounts';
import StaffClasses from './pages/staff/Classes';
import StaffOverview from './pages/staff/Overview';
import Reports from './pages/staff/Reports';
import Schools from './pages/staff/Schools';
import SchoolProfile from './pages/staff/SchoolProfile';
import TutorClasses from './pages/tutor/Classes';
import ClassManager from './pages/tutor/ClassManager';
import TutorCourses from './pages/tutor/Courses';

function Gate() {
  const { status, profile } = useAuth();
  if (status === 'loading') return <div className="p-10 text-center text-mute">Loading...</div>;
  if (!profile) {
    return (
      <Routes>
        <Route index element={<Landing />} />
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }
  if (profile.must_change_password) return <ForcePassword />;
  const learner = profile.role === 'learner';
  const tutor = profile.role === 'tutor';
  const staff = profile.role === 'school' || profile.role === 'admin';
  const family = profile.role === 'family';
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={learner ? <LearnerHome /> : tutor ? <TutorClasses /> : staff ? <StaffOverview /> : family ? <FamilyHome /> : <ComingSoon />} />
        {tutor && <Route path="class/:id" element={<ClassManager />} />}
        {tutor && <Route path="courses" element={<TutorCourses />} />}
        {staff && <Route path="accounts" element={<Accounts />} />}
        {staff && <Route path="learners" element={<Learners />} />}
        {staff && <Route path="learners/:id" element={<LearnerProfile />} />}
        {staff && <Route path="register" element={<Register />} />}
        {staff && <Route path="classes" element={<StaffClasses />} />}
        {staff && <Route path="reports" element={<Reports />} />}
        {profile.role === 'admin' && <Route path="schools" element={<Schools />} />}
        {profile.role === 'admin' && <Route path="schools/:id" element={<SchoolProfile />} />}
        {learner && <Route path="join" element={<JoinClass />} />}
        {learner && <Route path="work" element={<Workspace />} />}
        {learner && <Route path="courses" element={<CoursesPage />} />}
        {learner && <Route path="class/:id/assignment/:aid" element={<AssignmentPage />} />}
        {learner && <Route path="class/:id/quiz/:qid" element={<QuizPage />} />}
        {learner && <Route path="class/:id" element={<ClassPage />} />}
        {learner && <Route path="class/:id/work" element={<Workspace />} />}
        {learner && <Route path="class/:id/tool/:tool" element={<ToolPage />} />}
        <Route path="login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<ComingSoon />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </HashRouter>
  );
}
