import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Chatbot from "./Chatbot";
import AdminLogin from "./admin/AdminLogin";
import AdminDashboard from "./admin/AdminDashboard";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public chatbot */}
        <Route path="/" element={<Chatbot />} />

        {/* Administrator login */}
        <Route path="/admin/login" element={<AdminLogin />} />

        {/* Administrator dashboard */}
        <Route path="/admin/dashboard" element={<AdminDashboard />} />

        {/* Redirect unknown routes to the homepage */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;