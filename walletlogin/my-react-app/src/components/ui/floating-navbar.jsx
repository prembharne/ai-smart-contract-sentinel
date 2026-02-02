import React, { useState } from "react";
import {
  motion,
  AnimatePresence,
  useScroll,
  useMotionValueEvent,
} from "motion/react";
import { cn } from "@/lib/utils";

export const FloatingNav = ({ navItems, className }) => {
  const { scrollYProgress } = useScroll();
  const [visible, setVisible] = useState(false);

  useMotionValueEvent(scrollYProgress, "change", (current) => {
    if (typeof current === "number") {
      let direction = current - scrollYProgress.getPrevious();

      if (scrollYProgress.get() < 0.05) {
        setVisible(false);
      } else {
        if (direction < 0) {
          setVisible(true);
        } else {
          setVisible(false);
        }
      }
    }
  });

  return (
    <AnimatePresence mode="wait">
      <motion.div
        initial={{
          opacity: 1,
          y: -100,
        }}
        animate={{
          y: visible ? 0 : -100,
          opacity: visible ? 1 : 0,
        }}
        transition={{
          duration: 0.2,
        }}
        className={cn(
          "flex max-w-fit fixed top-10 left-1/2 -translate-x-1/2 border border-white/10 rounded-full bg-black/60 backdrop-blur-lg shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.2)] z-[5000] px-8 py-3 items-center justify-center gap-2 transition-shadow duration-300",
          className
        )}
      >
        {navItems.map((navItem, idx) => (
          <div
            key={`link=${idx}`}
            className="flex items-center"
          >
            <a
              href={navItem.link}
              className={cn(
                "relative text-white/80 hover:text-white items-center flex gap-2 px-4 py-2 rounded-full hover:bg-white/10 transition-all duration-200"
              )}
            >
              <span className="flex items-center">{navItem.icon}</span>
              <span className="text-sm font-medium">{navItem.name}</span>
            </a>
          </div>
        ))}
        <button className="border border-white/20 text-sm font-medium relative text-white px-6 py-2 rounded-full hover:bg-white/10 transition-all duration-200 ml-2">
          <span>Login</span>
          <span className="absolute inset-x-0 w-1/2 mx-auto -bottom-px bg-gradient-to-r from-transparent via-blue-500 to-transparent h-px" />
        </button>
      </motion.div>
    </AnimatePresence>
  );
};

export default FloatingNav;
