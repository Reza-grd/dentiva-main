import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { uiHalus } from '../../utils/gerak';

const pageVariants = {
  initial: { opacity: 0, y: 15 },
  in: { opacity: 1, y: 0 },
  out: { opacity: 0, y: -15 },
};

const reducedPageVariants = {
  initial: { opacity: 0 },
  in: { opacity: 1 },
  out: { opacity: 0 },
};

const pageTransition = {
  type: 'tween',
  ease: 'anticipate',
  duration: 0.3,
};

// Tampilan halus: lebih pendek dan lebih cepat.
const halusVariants = {
  initial: { opacity: 0, y: 6 },
  in: { opacity: 1, y: 0 },
  out: { opacity: 0, y: -6 },
};

const halusTransition = { type: 'tween', ease: [0.2, 0.7, 0.2, 1], duration: 0.2 };

const PageTransition = ({ children, className = '' }) => {
  const shouldReduceMotion = useReducedMotion();
  const halus = uiHalus();

  return (
    <motion.div
      initial="initial"
      animate="in"
      exit="out"
      variants={shouldReduceMotion ? reducedPageVariants : halus ? halusVariants : pageVariants}
      transition={shouldReduceMotion ? { duration: 0.1 } : halus ? halusTransition : pageTransition}
      className={`min-h-full ${className}`}
    >
      {children}
    </motion.div>
  );
};

export default PageTransition;
