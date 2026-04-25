import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import "./App.css";

import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Groups from "./pages/Groups";
import GroupDetail from "./pages/GroupDetail";
import Meetups from "./pages/Meetups";
import MeetupDetail from "./pages/MeetupDetail";
import Events from "./pages/Events";
import Profile from "./pages/Profile";
import Calendar from "./pages/Calendar";
import PastMeetups from "./pages/PastMeetups";

const wrap = (el) => (
  <ProtectedRoute>
    <Layout>{el}</Layout>
  </ProtectedRoute>
);

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/" element={wrap(<Dashboard />)} />
          <Route path="/groups" element={wrap(<Groups />)} />
          <Route path="/groups/:id" element={wrap(<GroupDetail />)} />
          <Route path="/meetups" element={wrap(<Meetups />)} />
          <Route path="/meetups/:id" element={wrap(<MeetupDetail />)} />
          <Route path="/events" element={wrap(<Events />)} />
          <Route path="/calendar" element={wrap(<Calendar />)} />
          <Route path="/memories" element={wrap(<PastMeetups />)} />
          <Route path="/profile" element={wrap(<Profile />)} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
