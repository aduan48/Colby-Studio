import { motion, useReducedMotion } from 'framer-motion';
import '../styles/Loader.css'; // shares the .loader-bg colour field
import '../styles/PageTransition.css';

const ease = [0.77, 0, 0.18, 1];

/**
 * Page-to-page transition: two panels of the Loader's drifting orange field close
 * from the top and bottom, then part to reveal the next page.
 * A lighter echo of the opening Loader. Exit animations only play because App.jsx
 * wraps the routes in <AnimatePresence mode="wait">.
 * Respects the user's "reduce motion" setting (fade only).
 *
 * @param {React.ReactNode} children - The page to animate.
 */
export default function PageTransition({ children }) {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        {children}
      </motion.div>
    );
  }

  // clip-path (not scale) so the gradient inside isn't squashed while it moves
  const panel = (openClip) => ({
    initial: { clipPath: 'inset(0% 0% 0% 0%)' },
    animate: { clipPath: openClip, transition: { duration: 0.6, ease, delay: 0.15 } },
    exit: { clipPath: 'inset(0% 0% 0% 0%)', transition: { duration: 0.5, ease } },
  });

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.4, delay: 0.3 } }}
        exit={{ opacity: 0, transition: { duration: 0.3 } }}
      >
        {children}
      </motion.div>

      <motion.div className="pt-panel pt-panel--top" {...panel('inset(0% 0% 100% 0%)')} aria-hidden="true">
        <div className="loader-bg pt-bg" />
      </motion.div>
      <motion.div className="pt-panel pt-panel--bottom" {...panel('inset(100% 0% 0% 0%)')} aria-hidden="true">
        <div className="loader-bg pt-bg" />
      </motion.div>
    </>
  );
}
