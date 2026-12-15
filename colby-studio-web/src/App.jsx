import { lazy, Suspense, useEffect, useState } from 'react';
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';
import './App.css'
import Home from './pages/Home' // landing page stays eager so it shows instantly
import { AnimatePresence } from 'framer-motion';
import ScrollToTop from './ScrollToTop';
import PageTransition from './components/PageTransition';
import SiteGate from './components/SiteGate';
import Loader from './components/Loader';

const About = lazy(() => import('./pages/About'));
const Request = lazy(() => import('./pages/Request'));
const BookingsPage = lazy(() => import('./pages/BookingsPage'));
const Booking = lazy(() => import('./pages/Booking'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const Archive = lazy(() => import('./pages/Archive'));
const Admin = lazy(() => import('./pages/Admin'));
const NotFound = lazy(() => import('./pages/NotFound'));

/** Wraps a page in the transition + a placeholder while its code downloads */
const page = (el) => (
  <PageTransition>
    <Suspense fallback={<div className="page-loading" />}>{el}</Suspense>
  </PageTransition>
);

function AnimatedRoutes() {
  const location = useLocation();

  // anonymous page count for the admin overview: just the page, and whether it's the first of this visit
  useEffect(() => {
    if (location.pathname.startsWith('/admin')) return;
    const first = !sessionStorage.getItem('visited');
    sessionStorage.setItem('visited', '1');
    fetch('/api/visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: location.pathname, first }),
      keepalive: true,
    }).catch(() => {});
  }, [location.pathname]);

  return (
    <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={page(<Home />)} />
        <Route path="/booking" element={page(<BookingsPage />)} />
        <Route path="/studio-booking" element={page(<Booking />)} />
        <Route path="/special-request" element={page(<Request />)} />
        <Route path="/privacy-policy" element={page(<PrivacyPolicy />)} />
        <Route path="/about" element={page(<About />)} />
        <Route path="/archive" element = {page(<Archive />)} />
        <Route path="/admin" element={page(<Admin />)} />
        <Route path="/admin/archive" element={page(<Admin section="archive" />)} />
        <Route path="*" element={page(<NotFound />)} />
      </Routes>
    </AnimatePresence>
  );
}

function App() {
  // splash on every fresh visit; 3700ms = when the split-open animation in Loader.css finishes
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 3700);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
    {loading && <Loader />}
    <SiteGate>
      <div className="App">
        <Router>
          <ScrollToTop />
          <Navbar />
          <div className='pages'>
            <AnimatedRoutes />
            <Footer />
          </div>
        </Router>
      </div>
    </SiteGate>
    </>
  )
}

export default App;